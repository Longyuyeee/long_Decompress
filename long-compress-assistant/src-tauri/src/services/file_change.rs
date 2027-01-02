//! A metadata change stamp, independent of the last-write time restored by copy tools.
//! Reuse the observer's existing handle. Do not read file contents on idle scans.
use std::fs::File;

#[cfg(windows)]
pub(super) fn stamp(file: &File) -> Option<i64> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        FileBasicInfo, GetFileInformationByHandleEx, FILE_BASIC_INFO,
    };
    let mut info = std::mem::MaybeUninit::<FILE_BASIC_INFO>::uninit();
    // SAFETY: the borrowed file outlives the call. Windows fills exactly this
    // structure for FileBasicInfo. The buffer is read only on success.
    unsafe {
        if GetFileInformationByHandleEx(
            file.as_raw_handle(),
            FileBasicInfo,
            info.as_mut_ptr().cast(),
            std::mem::size_of::<FILE_BASIC_INFO>() as u32,
        ) == 0 { return None; }
        let time = info.assume_init().ChangeTime;
        (time > 0).then_some(time)
    }
}

#[cfg(unix)]
pub(super) fn stamp(file: &File) -> Option<i64> {
    use std::os::unix::fs::MetadataExt;
    let meta = file.metadata().ok()?;
    Some(meta.ctime().wrapping_mul(1_000_000_000).wrapping_add(meta.ctime_nsec()))
}

#[cfg(not(any(windows, unix)))]
pub(super) fn stamp(_: &File) -> Option<i64> { None }


/// Observe regular inputs only when a user starts, resumes or exports a task.
/// File identity catches replacement, ChangeTime catches edits with a restored mtime.
pub(crate) fn revision(path: &std::path::Path) -> anyhow::Result<String> {
    let file = File::open(path)?;
    let meta = file.metadata()?;
    anyhow::ensure!(meta.is_file(), "来源不是普通文件");
    let id = super::delivery_inputs::identity(&file)?;
    let key = (id, meta.len(), meta.modified()?, stamp(&file));
    Ok(blake3::hash(format!("{key:?}").as_bytes()).to_hex().to_string())
}

pub(crate) fn matches(path: &std::path::Path, expected: &str) -> bool {
    revision(path).is_ok_and(|current| current == expected)
}
