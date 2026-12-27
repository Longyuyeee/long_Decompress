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

pub(super) fn observe(parts: Vec<PathBuf>) -> Result<QueuedArchive> {
    let mut digest = Sha256::new();
    for path in &parts {
        let file = File::open(path)?;
        let meta = file.metadata()?;
        ensure!(meta.is_file(), "请选择普通归档文件");
        // A round trip rename changes ChangeTime, even for an unchanged file.
        // Keep stable file identity, size and write time across such a move.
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
