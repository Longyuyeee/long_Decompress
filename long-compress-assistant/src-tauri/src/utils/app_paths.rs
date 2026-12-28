use std::path::PathBuf;

const APP_DATA_FOLDER: &str = "LongDecompress";

pub fn app_data_dir() -> PathBuf {
    #[cfg(feature = "desktop-e2e")]
    if let Some(path) = std::env::var_os("LONG_DECOMPRESS_E2E_DATA_DIR") {
        return PathBuf::from(path);
    }

    #[cfg(feature = "portable-preview")]
    if !cfg!(feature = "desktop-e2e") {
        return super::portable::layout().data.clone();
    }
    if cfg!(debug_assertions) {
        let mut path = std::env::current_dir().unwrap_or_default();
        if path.ends_with("src-tauri") {
            path.pop();
        }
        return path.join(".password_book_data");
    }

    dirs::data_dir()
        .or_else(dirs::data_local_dir)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
        .join(APP_DATA_FOLDER)
}

pub fn preview_cache_dir() -> PathBuf {
    #[cfg(feature = "desktop-e2e")]
    if let Some(path) = std::env::var_os("LONG_DECOMPRESS_E2E_DATA_DIR") {
        return PathBuf::from(path).join("preview-cache");
    }

    #[cfg(feature = "portable-preview")]
    if !cfg!(feature = "desktop-e2e") {
        return super::portable::layout().data.join("preview-cache");
    }
    dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
        .join(APP_DATA_FOLDER)
        .join("preview-cache")
}
