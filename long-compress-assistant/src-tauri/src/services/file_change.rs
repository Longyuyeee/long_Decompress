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
