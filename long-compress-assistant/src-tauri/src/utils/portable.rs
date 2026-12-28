//! Portable builds must resolve all persistent files relative to their own
//! executable, including when launched by a shortcut with another working dir.
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug)]
pub struct PortableLayout {
    pub data: PathBuf,
    pub webview: PathBuf,
}

static LAYOUT: OnceLock<PortableLayout> = OnceLock::new();

fn redirected(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        meta.file_attributes() & 0x400 != 0 // FILE_ATTRIBUTE_REPARSE_POINT
    }
    #[cfg(not(windows))]
    {
        meta.is_symlink()
    }
}

// The directory probe cannot detect a read-only database copied from another
// disk. Never truncate, create or follow a redirected database during startup.
fn check_database(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
        Ok(meta) if !meta.is_file() || redirected(&meta) => Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("便携版数据库必须是本地普通文件：{}", path.display()),
        )),
        Ok(_) => fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(path)
            .map(drop)
            .map_err(|error| {
                io::Error::new(
                    error.kind(),
                    format!(
                        "无法读写 {}，请检查文件是否只读或被占用。{error}",
                        path.display()
                    ),
                )
            }),
    }
}

fn prepare_directory(path: &Path) -> io::Result<()> {
    if let Err(error) = fs::create_dir(path) {
        if error.kind() != io::ErrorKind::AlreadyExists {
            return Err(error);
        }
    }
    let meta = fs::symlink_metadata(path)?;
    if !meta.is_dir() || redirected(&meta) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("请选择独立的便携版资料目录：{}", path.display()),
        ));
    }
    let mut probe = tempfile::NamedTempFile::new_in(path)?;
    probe.write_all(b"portable")?;
    probe.close()
}

impl PortableLayout {
    pub fn prepare(executable: &Path) -> io::Result<Self> {
        let folder = executable
            .parent()
            .filter(|path| path.is_absolute())
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "无法确定便携版目录"))?;
        let data = folder.join("Data");
        prepare_directory(&data)?;
        check_database(&data.join("data.db"))?;
        let webview = data.join("WebView2");
        for path in [
            &webview,
            &data.join("app-settings"),
            &data.join("preview-cache"),
            &data.join("tasks"),
            &data.join("task-events"),
            &data.join("passwords"),
        ] {
            prepare_directory(path)?;
        }
        Ok(Self { data, webview })
    }

    pub fn instance_id(&self) -> String {
        use sha2::{Digest, Sha256};
        let path = self
            .data
            .canonicalize()
            .unwrap_or_else(|_| self.data.clone());
        let id = Sha256::digest(path.to_string_lossy().to_lowercase().as_bytes());
        format!("com.longcompress.portable.{id:x}")
    }
}

// Called on the main thread before the first WebView or runtime is created.
pub fn initialize() -> io::Result<()> {
    let layout = PortableLayout::prepare(&std::env::current_exe()?)?;
    std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &layout.webview);
    LAYOUT
        .set(layout)
        .map_err(|_| io::Error::new(io::ErrorKind::AlreadyExists, "便携版资料目录已初始化"))
}

pub fn layout() -> &'static PortableLayout {
    LAYOUT
        .get()
        .expect("portable paths must be initialized before startup")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portable_data_follows_the_binary_and_survives_reopening() {
        let root = tempfile::tempdir().unwrap();
        let a = root.path().join("甲 一");
        let b = root.path().join("乙");
        fs::create_dir(&a).unwrap();
        fs::create_dir(&b).unwrap();
        let exe = a.join("Long解压.exe");
        let one = PortableLayout::prepare(&exe).unwrap();
        fs::write(one.data.join("data.db"), b"old").unwrap();
        let two = PortableLayout::prepare(&b.join("Long解压.exe")).unwrap();
        let again = PortableLayout::prepare(&exe).unwrap();
        assert_ne!(one.instance_id(), two.instance_id());
        assert_eq!(one.instance_id(), again.instance_id());
        assert_eq!(fs::read(again.data.join("data.db")).unwrap(), b"old");
        assert!(!two.data.join("data.db").exists());
        assert_eq!(one.webview, a.join("Data").join("WebView2"));
    }

    #[test]
    fn portable_rejects_unavailable_paths_without_overwriting_files() {
        assert!(PortableLayout::prepare(Path::new("app.exe")).is_err());
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("Data");
        fs::create_dir(&data).unwrap();
        let occupied = data.join("WebView2");
        fs::write(&occupied, b"keep").unwrap();
        assert!(PortableLayout::prepare(&root.path().join("app.exe")).is_err());
        assert_eq!(fs::read(occupied).unwrap(), b"keep");
    }

    #[test]
    fn portable_close_offers_to_finish_active_tasks_and_exits_when_idle() {
        use crate::commands::system_integration::{should_confirm_exit, DesktopBehaviorState};
        use std::sync::atomic::Ordering;
        let state = DesktopBehaviorState::default();
        assert!(!state.close_to_tray.load(Ordering::SeqCst));
        assert!(!should_confirm_exit(&state));
        state.has_active_tasks.store(true, Ordering::SeqCst);
        assert!(should_confirm_exit(&state));
    }

    #[cfg(windows)]
    #[test]
    fn portable_rejects_read_only_database_even_with_writable_parent() {
        let parent = tempfile::tempdir().unwrap();
        let exe = parent.path().join("app.exe");
        let layout = PortableLayout::prepare(&exe).unwrap();
        let db = layout.data.join("data.db");
        fs::write(&db, b"existing data").unwrap();
        let original = fs::metadata(&db).unwrap().permissions();
        let mut read_only = original.clone();
        read_only.set_readonly(true);
        fs::set_permissions(&db, read_only).unwrap();
        let result = PortableLayout::prepare(&exe);
        fs::set_permissions(&db, original).unwrap();
        assert!(result.is_err());
        assert_eq!(fs::read(&db).unwrap(), b"existing data");
        assert!(PortableLayout::prepare(&exe).is_ok());
    }

    #[test]
    fn portable_rejects_a_file_in_place_of_its_data_root() {
        let parent = tempfile::tempdir().unwrap();
        let data = parent.path().join("Data");
        fs::write(&data, b"keep").unwrap();
        assert!(PortableLayout::prepare(&parent.path().join("app.exe")).is_err());
        assert_eq!(fs::read(data).unwrap(), b"keep");
    }
}
