//! Undo only a file this transaction actually moved, never a path on its own.
use std::fs::File;
use std::io;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Debug, PartialEq)]
struct Version {
    id: (u64, u64),
    len: u64,
    modified: SystemTime,
    changed: i64,
}

fn version(file: &File) -> io::Result<Version> {
    let meta = file.metadata()?;
    if !meta.is_file() || meta.is_symlink() {
        return Err(io::Error::other("文件类型已改变"));
    }
    Ok(Version {
        id: super::delivery_inputs::identity(file).map_err(io::Error::other)?,
        len: meta.len(),
        modified: meta.modified()?,
        changed: super::file_change::stamp(file)
            .ok_or_else(|| io::Error::other("无法核对文件版本"))?,
    })
}

#[derive(Debug)]
pub(super) struct Published {
    pub path: PathBuf,
    version: Option<Version>,
}

impl Published {
    pub fn move_from(source: &Path, target: &Path) -> io::Result<Self> {
        let file = platform::open(source)?;
        if !file.metadata()?.is_file() {
            return Err(io::Error::other("仅支持移动普通文件"));
        }
        platform::rename(&file, source, target)?;
        // After a successful move never lose the undo record, even if a
        // removable device stops responding immediately afterwards.
        Ok(Self {
            path: target.to_owned(),
            version: version(&file).ok(),
        })
    }

    fn verified(&self) -> io::Result<File> {
        let file = platform::open(&self.path)?;
        if Some(&version(&file)?) != self.version.as_ref() {
            return Err(io::Error::other("文件已被修改或替换，已保留"));
        }
        Ok(file)
    }

    pub fn restore(&self, target: &Path) -> io::Result<()> {
        platform::rename(&self.verified()?, &self.path, target)
    }

    pub fn discard(&self) -> io::Result<()> {
        platform::delete(&self.verified()?, &self.path)
    }

    #[cfg(test)]
    pub(super) fn observed(path: &Path) -> Self {
        Self {
            path: path.to_owned(),
            version: platform::open(path).and_then(|f| version(&f)).ok(),
        }
    }
}

/// Reserve delete access to each target before marking any file for removal.
/// Windows keeps the files in place until these handles are released.
#[cfg(windows)]
pub(super) struct PendingRemoval(File);

#[cfg(windows)]
impl PendingRemoval {
    pub fn reserve(path: &Path) -> io::Result<Self> {
        let file = platform::open(path)?;
        let meta = file.metadata()?;
        if !meta.is_file() || meta.is_symlink() || meta.permissions().readonly() {
            return Err(io::Error::other("文件无法删除"));
        }
        Ok(Self(file))
    }

    pub fn commit(files: Vec<Self>) -> io::Result<()> {
        for (i, current) in files.iter().enumerate() {
            if let Err(err) = platform::set_delete(&current.0, true) {
                // Keep all handles alive while reverting prior delete-on-close flags.
                let mut restored = true;
                for previous in &files[..i] {
                    restored &= platform::set_delete(&previous.0, false).is_ok();
                }
                return Err(if restored { err } else { io::Error::other("部分文件未能恢复") });
            }
        }
        Ok(())
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::mem::{offset_of, size_of};
    use std::os::windows::{ffi::OsStrExt, fs::OpenOptionsExt, io::AsRawHandle};
    use windows_sys::Win32::Storage::FileSystem::*;

    pub(super) fn open(path: &Path) -> io::Result<File> {
        // Do not allow another writer or rename between the check and the
        // operation. No handles stay open while the user is deciding.
        File::options()
            .access_mode(DELETE | FILE_READ_ATTRIBUTES)
            .share_mode(FILE_SHARE_READ)
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path)
    }

    pub(super) fn rename(file: &File, _source: &Path, target: &Path) -> io::Result<()> {
        let parent = target
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or(Path::new("."));
        let name = target
            .file_name()
            .ok_or_else(|| io::Error::other("目标名称无效"))?;
        let absolute = parent.canonicalize()?.join(name);
        let wide: Vec<u16> = absolute.as_os_str().encode_wide().collect();
        let bytes = wide.len() * size_of::<u16>();
        let size = size_of::<FILE_RENAME_INFO>() + bytes;
        let mut buf = vec![0usize; size.div_ceil(size_of::<usize>())];
        let ptr = buf.as_mut_ptr().cast::<FILE_RENAME_INFO>();
        // SAFETY: pointer-aligned buffer, sized for the header and full UTF-16
        // name. Zeroed flags mean ReplaceIfExists=false. No pre-delete.
        let ok = unsafe {
            (*ptr).FileNameLength = bytes as u32;
            let dest = ptr.cast::<u8>().add(offset_of!(FILE_RENAME_INFO, FileName));
            std::ptr::copy_nonoverlapping(wide.as_ptr().cast::<u8>(), dest, bytes);
            SetFileInformationByHandle(
                file.as_raw_handle(),
                FileRenameInfo,
                ptr.cast(),
                size as u32,
            )
        };
        if ok == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    pub(super) fn delete(file: &File, _path: &Path) -> io::Result<()> {
        set_delete(file, true)
    }

    pub(super) fn set_delete(file: &File, delete: bool) -> io::Result<()> {
        let info = FILE_DISPOSITION_INFO { DeleteFile: u8::from(delete) };
        // SAFETY: the handle is still locked and info lives through the call.
        let ok = unsafe {
            SetFileInformationByHandle(
                file.as_raw_handle(),
                FileDispositionInfo,
                std::ptr::from_ref(&info).cast(),
                size_of::<FILE_DISPOSITION_INFO>() as u32,
            )
        };
        if ok == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub(super) fn open(path: &Path) -> io::Result<File> {
        if !path.symlink_metadata()?.is_file() {
            return Err(io::Error::other("仅支持普通文件"));
        }
        File::open(path)
    }

    pub(super) fn rename(_file: &File, source: &Path, target: &Path) -> io::Result<()> {
        std::fs::hard_link(source, target)?;
        std::fs::remove_file(source)
    }

    pub(super) fn delete(_file: &File, path: &Path) -> io::Result<()> {
        std::fs::remove_file(path)
    }
}

pub(super) fn undo_files(files: &[Published]) -> io::Result<()> {
    let mut failures = Vec::new();
    for file in files.iter().rev() {
        if let Err(e) = file.discard() {
            if e.kind() != io::ErrorKind::NotFound {
                failures.push(format!("{}（{}）", file.path.display(), e));
            }
        }
    }
    if failures.is_empty() {
        Ok(())
    } else {
        Err(io::Error::other(format!(
            "部分文件已更改或被占用，未删除，请核对：{}",
            failures.join("、")
        )))
    }
}
