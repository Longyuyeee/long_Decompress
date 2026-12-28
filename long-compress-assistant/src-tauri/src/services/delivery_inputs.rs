//! Only observe files when enqueuing or executing work. No background scanning.
use anyhow::{ensure, Result};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::File;
use std::path::{Path, PathBuf};

#[cfg(windows)]
pub(super) fn identity(file: &File) -> Result<(u64, u64)> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
    };
    let mut info = std::mem::MaybeUninit::<BY_HANDLE_FILE_INFORMATION>::uninit();
    // SAFETY: Windows writes one structure on success, the handle is borrowed.
    let info = unsafe {
        if GetFileInformationByHandle(file.as_raw_handle(), info.as_mut_ptr()) == 0 {
            return Err(std::io::Error::last_os_error().into());
        }
        info.assume_init()
    };
    Ok((
        info.dwVolumeSerialNumber as u64,
        ((info.nFileIndexHigh as u64) << 32) | info.nFileIndexLow as u64,
    ))
}

#[cfg(unix)]
pub(super) fn identity(file: &File) -> Result<(u64, u64)> {
    use std::os::unix::fs::MetadataExt;
    let m = file.metadata()?;
    Ok((m.dev(), m.ino()))
}

#[derive(Serialize)]
pub struct QueuedArchive {
    pub revision: String,
    pub parts: Vec<PathBuf>,
}

// Small archives can be compared byte-for-byte after a round-trip rename.
// Large inputs use the filesystem's independent change stamp. Fail closed on
// ambiguous changes instead of reading a multi-GiB volume on every enqueue.
const CONTENT_BUDGET: u64 = 8 * 1024 * 1024;

pub(super) fn observe(parts: Vec<PathBuf>) -> Result<QueuedArchive> {
    let mut digest = Sha256::new();
    let mut remaining = CONTENT_BUDGET;
    for path in &parts {
        let mut file = File::open(path)?;
        let meta = file.metadata()?;
        ensure!(meta.is_file(), "请选择普通归档文件");
        let stamp = super::file_change::stamp(&file);
        if meta.len() <= remaining || stamp.is_none() {
            use std::io::Read;
            let mut content = blake3::Hasher::new();
            let bytes = std::io::copy(&mut (&mut file).take(meta.len()), &mut content)?;
            ensure!(
                bytes == meta.len()
                    && file.metadata()?.len() == bytes
                    && file.metadata()?.modified()? == meta.modified()?
                    && super::file_change::stamp(&file) == stamp,
                "压缩包仍在写入，请等待写入完成后重新添加"
            );
            digest.update(content.finalize().as_bytes());
            remaining = remaining.saturating_sub(bytes);
        } else if let Some(change) = stamp {
            digest.update(change.to_le_bytes());
        }
        digest.update(format!(
            "{:?}:{:?}:{}:{:?}\n",
            path.canonicalize()?,
            identity(&file)?,
            meta.len(),
            meta.modified()?
        ));
    }
    Ok(QueuedArchive {
        revision: format!("{:x}", digest.finalize()),
        parts,
    })
}

#[derive(PartialEq, Debug)]
pub(super) struct CleanupInputs(Vec<(PathBuf, (u64, u64), u64, std::time::SystemTime, i64)>);

impl CleanupInputs {
    pub(super) fn capture(sources: &[String]) -> Result<Self> {
        let mut files = Vec::new();
        for source in sources {
            let path = Path::new(source);
            let metadata = path.symlink_metadata()?;
            ensure!(metadata.is_file(), "只允许清理明确选择的普通文件");
            let file = File::open(path)?;
            let meta = file.metadata()?;
            let stamp = super::file_change::stamp(&file)
                .ok_or_else(|| anyhow::anyhow!("无法核对文件变化"))?;
            files.push((
                path.canonicalize()?,
                identity(&file)?,
                meta.len(),
                meta.modified()?,
                stamp,
            ));
        }
        Ok(Self(files))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delivery_queue_detects_same_file_rewrites_with_preserved_write_time() {
        use std::io::{Seek, Write};
        let root = tempfile::tempdir().unwrap();
        for size in [128, CONTENT_BUDGET + 1] {
            let first = root.path().join("order.zip.001");
            let last = root.path().join("order.zip.002");
            std::fs::write(&first, "first").unwrap();
            File::create(&last).unwrap().set_len(size).unwrap();
            let read = || observe(vec![first.clone(), last.clone()]).unwrap().revision;
            let before = read();
            assert_eq!(before, read());
            let time = last.metadata().unwrap().modified().unwrap();
            std::thread::sleep(std::time::Duration::from_millis(25));
            let mut writer = File::options().write(true).open(&last).unwrap();
            writer.seek(std::io::SeekFrom::Start(size / 2)).unwrap();
            writer.write_all(b"new").unwrap();
            writer.set_modified(time).unwrap();
            drop(writer);
            assert_eq!(time, last.metadata().unwrap().modified().unwrap());
            assert_ne!(before, read(), "{size}");
        }
    }

    #[test]
    fn delivery_queue_and_cleanup_distinguish_same_length_replacement() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("发货.zip");
        let moved = root.path().join("原价.zip");
        std::fs::write(&file, "price-100").unwrap();
        let sources = [file.to_string_lossy().to_string()];
        let cleanup = CleanupInputs::capture(&sources).unwrap();
        let read = || observe(vec![file.clone()]).unwrap().revision;
        let revision = read();
        std::fs::rename(&file, &moved).unwrap();
        std::fs::rename(&moved, &file).unwrap();
        assert_eq!(revision, read());
        std::fs::rename(&file, &moved).unwrap();
        std::fs::write(&file, "price-950").unwrap();
        assert_ne!(revision, read());
        assert_ne!(cleanup, CleanupInputs::capture(&sources).unwrap());
    }
}
