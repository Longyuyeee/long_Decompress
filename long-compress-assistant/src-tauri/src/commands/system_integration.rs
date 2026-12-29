use crate::system_integration::{
    IntegrationStatus, IntegrationType, NotificationHistory, NotificationRequest,
    PermissionManager, PermissionStatus, PermissionType, NOTIFIER,
};
use serde::{Deserialize, Serialize};
#[cfg(target_os = "windows")]
use std::ffi::OsString;
use std::sync::{
    atomic::{AtomicBool, AtomicU8, Ordering},
    Mutex,
};
use tauri::{command, AppHandle, State, Window};
use tauri::Manager;
use crate::system_integration::window_activity;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextAction {
    pub action: String,
    pub files: Vec<String>,
}

// WM_CLOSE can arrive while WebView2 is still loading. An event emitted
// before the JS listener is installed is lost. Queue at most one early close.
#[derive(Default)]
struct PortableClose(AtomicU8);

impl PortableClose {
    const STARTING: u8 = 0;
    const QUEUED: u8 = 1;
    const READY: u8 = 2;

    fn defer(&self) -> bool {
        self.0.compare_exchange(Self::STARTING, Self::QUEUED, Ordering::SeqCst, Ordering::SeqCst)
            != Err(Self::READY)
    }

    fn ready(&self) -> bool {
        self.0.swap(Self::READY, Ordering::SeqCst) == Self::QUEUED
    }
}

#[cfg(test)]
#[test]
fn portable_replays_only_early_close_once() {
    let close = PortableClose::default();
    assert!(close.defer());
    assert!(close.defer());
    assert!(close.ready());
    assert!(!close.ready());
    assert!(!close.defer());
    let normal = PortableClose::default();
    assert!(!normal.ready());
    assert!(!normal.defer());
}

pub struct DesktopBehaviorState {
    portable_close: PortableClose,
    pub close_to_tray: AtomicBool,
    pub has_active_tasks: AtomicBool,
    pub(crate) background_activity: AtomicBool,
    pub pending_context_actions: Mutex<Vec<ContextAction>>,
}

impl Default for DesktopBehaviorState {
    fn default() -> Self {
        Self {
            portable_close: PortableClose::default(),
            close_to_tray: AtomicBool::new(!cfg!(feature = "portable-preview")),
            has_active_tasks: AtomicBool::new(false),
            background_activity: AtomicBool::new(false),
            pending_context_actions: Mutex::new(Vec::new()),
        }
    }
}

#[command]
pub fn set_close_to_tray(state: State<'_, DesktopBehaviorState>, enabled: bool) {
    state.close_to_tray.store(enabled && !cfg!(feature = "portable-preview"), Ordering::SeqCst);
}

// Tauri v1 Window::close destroys the window without CloseRequested. Both the
// custom title bar and OS close requests must pass through this same policy.
pub fn handle_window_close(window: &Window, state: &DesktopBehaviorState) -> Result<(), String> {
    if cfg!(feature = "portable-preview") && state.portable_close.defer() {
        return Ok(());
    }
    crate::system_integration::window_memory::save_main(&window.app_handle());
    if state.close_to_tray.load(Ordering::SeqCst) {
        window_activity::hide(window).map_err(|error| error.to_string())
    } else if should_confirm_exit(state) {
        window_activity::restore(window).map_err(|error| error.to_string())?;
        window.emit("exit-confirmation-requested", ()).map_err(|error| error.to_string())
    } else {
        crate::system_integration::tray_idle::wake(window);
        window.emit("exit-drafts-requested", ()).map_err(|error| error.to_string())
    }
}

#[command]
pub fn portable_close_ready(window: Window, state: State<'_, DesktopBehaviorState>) -> Result<(), String> {
    if cfg!(feature = "portable-preview") && state.portable_close.ready() {
        handle_window_close(&window, &state)?;
    }
    Ok(())
}

#[command]
pub fn request_window_close(window: Window, state: State<'_, DesktopBehaviorState>) -> Result<(), String> {
    handle_window_close(&window, &state)
}

#[command]
pub fn hide_to_tray(window: Window) -> Result<(), String> {
    window_activity::hide(&window).map_err(|error| error.to_string())
}

#[command]
pub fn set_background_activity(window: Window, state: State<'_, DesktopBehaviorState>, active: bool) {
    state.background_activity.store(active, Ordering::SeqCst);
    if active { crate::system_integration::tray_idle::wake(&window); }
    window_activity::sync(&window);
}

#[command]
pub fn set_has_active_tasks(state: State<'_, DesktopBehaviorState>, active: bool) {
    state.has_active_tasks.store(active, Ordering::SeqCst);
}

pub fn should_confirm_exit(state: &DesktopBehaviorState) -> bool {
    !state.close_to_tray.load(Ordering::SeqCst)
        && state.has_active_tasks.load(Ordering::SeqCst)
}

#[derive(Debug, Clone, Serialize)]
pub struct DesktopE2EBehaviorState {
    pub close_to_tray: bool,
    pub has_active_tasks: bool,
}

#[command]
pub fn desktop_e2e_get_behavior_state(
    state: State<'_, DesktopBehaviorState>,
) -> Result<DesktopE2EBehaviorState, String> {
    #[cfg(not(feature = "desktop-e2e"))]
    {
        let _ = state;
        Err("desktop E2E support is not enabled".to_string())
    }

    #[cfg(feature = "desktop-e2e")]
    {
        Ok(DesktopE2EBehaviorState {
            close_to_tray: state.close_to_tray.load(Ordering::SeqCst),
            has_active_tasks: state.has_active_tasks.load(Ordering::SeqCst),
        })
    }
}

#[command]
pub fn desktop_e2e_request_exit_confirmation(
    app: AppHandle,
    state: State<'_, DesktopBehaviorState>,
) -> Result<bool, String> {
    #[cfg(not(feature = "desktop-e2e"))]
    {
        let _ = (app, state);
        Err("desktop E2E support is not enabled".to_string())
    }

    #[cfg(feature = "desktop-e2e")]
    {
        let should_confirm = should_confirm_exit(&state);
        if should_confirm {
            app.emit_all("exit-confirmation-requested", ())
                .map_err(|error| error.to_string())?;
        }
        Ok(should_confirm)
    }
}

#[command]
pub fn desktop_e2e_hide_window(
    window: Window,
    marker_path: String,
) -> Result<(), String> {
    #[cfg(not(feature = "desktop-e2e"))]
    {
        let _ = (window, marker_path);
        Err("desktop E2E support is not enabled".to_string())
    }

    #[cfg(feature = "desktop-e2e")]
    {
        window_activity::hide(&window).map_err(|error| error.to_string())?;
        let visibility = if window.is_visible().map_err(|error| error.to_string())? {
            "visible"
        } else {
            "hidden"
        };
        std::fs::write(marker_path, visibility).map_err(|error| error.to_string())
    }
}

#[command]
pub fn exit_app(app: AppHandle) -> Result<(), String> {
    crate::services::compression_service::CompressionService::stop_all_pending_extractions()?;
    crate::system_integration::window_memory::save_main(&app);
    app.exit(0);
    Ok(())
}

#[command]
pub fn take_pending_context_actions(
    state: State<'_, DesktopBehaviorState>,
) -> Result<Vec<ContextAction>, String> {
    let mut actions = state
        .pending_context_actions
        .lock()
        .map_err(|_| "右键操作队列不可用".to_string())?;
    Ok(actions.drain(..).collect())
}

#[command]
pub async fn send_notification(request: NotificationRequest) -> Result<(), String> {
    NOTIFIER
        .send_notification(request)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn get_notification_history() -> Result<Vec<NotificationHistory>, String> {
    Ok(NOTIFIER.get_history().await)
}

#[command]
pub async fn check_permission(permission_type: PermissionType) -> Result<PermissionStatus, String> {
    let manager = PermissionManager::new();
    manager
        .check_permission(&permission_type)
        .await
        .map(|res| res.status)
        .map_err(|e| e.to_string())
}

#[command]
pub async fn request_permission(
    permission_type: PermissionType,
) -> Result<PermissionStatus, String> {
    let manager = PermissionManager::new();
    manager
        .request_permission(&permission_type)
        .await
        .map_err(|e| e.to_string())
}

#[command]
pub async fn check_system_integration() -> Result<Vec<(IntegrationType, IntegrationStatus)>, String>
{
    // 简化实现
    Ok(vec![
        (IntegrationType::Notification, IntegrationStatus::Running),
        (IntegrationType::Permission, IntegrationStatus::Initialized),
    ])
}

/// 在系统文件管理器中打开指定路径
#[cfg(target_os = "windows")]
fn windows_explorer_input_path(path: &str) -> Result<std::path::PathBuf, String> {
    if path.trim().is_empty() {
        return Err("EXPLORER_PATH_MUST_NOT_BE_BLANK".to_string());
    }
    let path = std::path::PathBuf::from(path);
    if !path.is_absolute() {
        return Err("EXPLORER_PATH_MUST_BE_ABSOLUTE".to_string());
    }
    Ok(path)
}

#[cfg(target_os = "windows")]
fn windows_explorer_arguments(path: &str) -> Result<Vec<OsString>, String> {
    let path = windows_explorer_input_path(path)?;
    let metadata = std::fs::metadata(&path)
        .map_err(|error| {
            let kind = match error.kind() {
                std::io::ErrorKind::NotFound => "not-found",
                std::io::ErrorKind::PermissionDenied => "permission-denied",
                _ => "unavailable",
            };
            format!("EXPLORER_PATH_UNAVAILABLE:{kind}: {error}")
        })?;
    if metadata.is_file() {
        // Keep the selector and path as separate process arguments. Command handles
        // quoting for spaces/Unicode; embedding literal quotes makes Explorer fall
        // back to its default location on some Windows versions.
        Ok(vec![OsString::from("/select,"), path.into_os_string()])
    } else if metadata.is_dir() {
        Ok(vec![path.into_os_string()])
    } else {
        Err("EXPLORER_PATH_MUST_BE_FILE_OR_DIRECTORY".to_string())
    }
}

#[command]
pub fn open_in_explorer(_app: AppHandle, path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let arguments = windows_explorer_arguments(&path)?;
        crate::utils::process::command("explorer")
            .args(arguments)
            .spawn()
            .map_err(|e| format!("Failed to open explorer: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        let target = if std::path::Path::new(&path).is_file() {
            std::path::Path::new(&path)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or(path)
        } else {
            path
        };
        crate::utils::process::command("open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to open finder: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        let target = if std::path::Path::new(&path).is_file() {
            std::path::Path::new(&path)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or(path)
        } else {
            path
        };
        crate::utils::process::command("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to open file manager: {}", e))?;
    }
    Ok(())
}

fn validate_video_output_for_default_open(path: &str) -> Result<std::path::PathBuf, String> {
    let path = std::path::PathBuf::from(path);
    if !path.is_absolute() {
        return Err("VIDEO_DEFAULT_OPEN_PATH_MUST_BE_ABSOLUTE".to_string());
    }
    let metadata = std::fs::symlink_metadata(&path)
        .map_err(|error| format!("VIDEO_DEFAULT_OPEN_METADATA_FAILED: {error}"))?;
    if !metadata.file_type().is_file() || metadata.file_type().is_symlink() {
        return Err("VIDEO_DEFAULT_OPEN_REQUIRES_REGULAR_FILE".to_string());
    }
    if path
        .extension()
        .and_then(|value| value.to_str())
        .is_none_or(|value| !value.eq_ignore_ascii_case("mp4"))
    {
        return Err("VIDEO_DEFAULT_OPEN_REQUIRES_MP4".to_string());
    }
    Ok(path)
}

fn validate_pdf_output_for_default_open(path: &str) -> Result<std::path::PathBuf, String> {
    let path = std::path::PathBuf::from(path);
    if !path.is_absolute() {
        return Err("PDF_DEFAULT_OPEN_PATH_MUST_BE_ABSOLUTE".to_string());
    }
    let metadata = std::fs::symlink_metadata(&path)
        .map_err(|error| format!("PDF_DEFAULT_OPEN_METADATA_FAILED: {error}"))?;
    if !metadata.file_type().is_file() || metadata.file_type().is_symlink() {
        return Err("PDF_DEFAULT_OPEN_REQUIRES_REGULAR_FILE".to_string());
    }
    if path
        .extension()
        .and_then(|value| value.to_str())
        .is_none_or(|value| !value.eq_ignore_ascii_case("pdf"))
    {
        return Err("PDF_DEFAULT_OPEN_REQUIRES_PDF".to_string());
    }
    Ok(path)
}

#[command]
pub fn open_video_output_with_default_application(path: String) -> Result<(), String> {
    let path = validate_video_output_for_default_open(&path)?;
    crate::services::archive_entry_open::open_with_default_application(&path)
        .map_err(|error| format!("VIDEO_DEFAULT_OPEN_FAILED: {error}"))
}

#[command]
pub fn open_pdf_output_with_default_application(path: String) -> Result<(), String> {
    let path = validate_pdf_output_for_default_open(&path)?;
    crate::services::archive_entry_open::open_with_default_application(&path)
        .map_err(|error| format!("PDF_DEFAULT_OPEN_FAILED: {error}"))
}

/// 注册 Windows 右键上下文菜单
#[tauri::command]
pub fn archive_file_associations() -> Result<Vec<crate::system_integration::file_association::ArchiveAssociationStatus>, String> {
    crate::system_integration::file_association::association_status()
}

#[tauri::command]
pub fn configure_archive_file_associations(extensions: Vec<String>) -> Result<(), String> {
    if cfg!(feature = "portable-preview") { return Err("便携版不修改文件关联".into()); }
    #[cfg(feature = "desktop-e2e")]
    { let _ = extensions; Err("隔离测试程序不修改默认打开方式".into()) }
    #[cfg(not(feature = "desktop-e2e"))]
    { crate::system_integration::file_association::register_archive_opening(&std::env::current_exe().map_err(|error| error.to_string())?, &extensions) }
}

#[tauri::command]
pub fn open_default_archive_apps() -> Result<(), String> {
    if cfg!(feature = "portable-preview") { return Err("便携版不修改文件关联".into()); }
    #[cfg(all(target_os = "windows", not(feature = "desktop-e2e")))]
    { crate::system_integration::file_association::open_default_apps_settings() }
    #[cfg(any(not(target_os = "windows"), feature = "desktop-e2e"))]
    { Err("请在 Windows 设置中选择默认应用".into()) }
}

#[tauri::command]
#[cfg(not(feature = "desktop-e2e"))]
pub async fn register_context_menu() -> Result<bool, String> {
    if cfg!(feature = "portable-preview") { return Err("便携版不修改右键菜单".into()); }
    let exe_path = std::env::current_exe().map_err(|e| format!("无法获取应用路径: {}", e))?;
    let app_path = exe_path.to_string_lossy().to_string();
    crate::system_integration::context_menu::register_context_menu(&app_path)
        .map_err(|e| format!("注册右键菜单失败: {}", e))?;
    Ok(true)
}

/// 移除 Windows 右键上下文菜单
#[tauri::command]
#[cfg(not(feature = "desktop-e2e"))]
pub async fn unregister_context_menu() -> Result<bool, String> {
    if cfg!(feature = "portable-preview") { return Err("便携版不修改右键菜单".into()); }
    crate::system_integration::context_menu::unregister_context_menu()
        .map_err(|e| format!("移除右键菜单失败: {}", e))?;
    Ok(true)
}

/// 检查右键菜单是否已注册
#[tauri::command]
#[cfg(not(feature = "desktop-e2e"))]
pub async fn is_context_menu_registered() -> Result<bool, String> {
    if cfg!(feature = "portable-preview") { return Ok(false); }
    Ok(crate::system_integration::context_menu::is_context_menu_registered())
}

#[command]
pub async fn context_menu_location() -> Result<String, String> {
    if cfg!(feature = "portable-preview") { return Ok("none".into()); }
    Ok(crate::system_integration::context_menu::context_menu_location().into())
}

#[cfg(test)]
mod desktop_behavior_tests {
    use super::{
        should_confirm_exit, validate_pdf_output_for_default_open,
        validate_video_output_for_default_open, DesktopBehaviorState,
    };
    use std::sync::atomic::Ordering;

    #[cfg(target_os = "windows")]
    use super::{windows_explorer_arguments, windows_explorer_input_path};

    #[cfg(target_os = "windows")]
    #[test]
    fn explorer_input_preserves_extended_path_bytes_and_rejects_blank_values() {
        let extended = r"\\?\C:\fixture\trailing ";
        assert_eq!(
            windows_explorer_input_path(extended).unwrap(),
            std::path::PathBuf::from(extended)
        );
        assert_eq!(
            windows_explorer_input_path(" \t ").unwrap_err(),
            "EXPLORER_PATH_MUST_NOT_BE_BLANK"
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn explorer_arguments_preserve_unicode_and_spaces_without_embedded_quotes() {
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("中文 空格目录");
        let file = directory.join("定位 文件.txt");
        std::fs::create_dir(&directory).unwrap();
        std::fs::write(&file, b"real explorer target").unwrap();

        assert_eq!(
            windows_explorer_arguments(&directory.to_string_lossy()).unwrap(),
            vec![directory.clone().into_os_string()]
        );
        assert_eq!(
            windows_explorer_arguments(&file.to_string_lossy()).unwrap(),
            vec![std::ffi::OsString::from("/select,"), file.into_os_string()]
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn explorer_arguments_reject_relative_and_missing_paths() {
        assert_eq!(
            windows_explorer_arguments("relative.txt").unwrap_err(),
            "EXPLORER_PATH_MUST_BE_ABSOLUTE"
        );
        assert!(windows_explorer_arguments("C:\\definitely-missing-long-compress-target")
            .unwrap_err()
            .starts_with("EXPLORER_PATH_UNAVAILABLE:not-found:"));
    }

    #[test]
    fn only_active_tasks_without_close_to_tray_require_exit_confirmation() {
        let state = DesktopBehaviorState::default();
        assert!(!should_confirm_exit(&state));

        state.close_to_tray.store(false, Ordering::SeqCst);
        assert!(!should_confirm_exit(&state));

        state.has_active_tasks.store(true, Ordering::SeqCst);
        assert!(should_confirm_exit(&state));

        state.close_to_tray.store(true, Ordering::SeqCst);
        assert!(!should_confirm_exit(&state));
    }

    #[test]
    fn video_default_open_accepts_only_absolute_regular_mp4_files() {
        let temp = tempfile::tempdir().unwrap();
        let video = temp.path().join("published.MP4");
        let text = temp.path().join("not-video.txt");
        std::fs::write(&video, b"mp4-placeholder").unwrap();
        std::fs::write(&text, b"text").unwrap();

        assert_eq!(validate_video_output_for_default_open(&video.to_string_lossy()), Ok(video));
        assert_eq!(
            validate_video_output_for_default_open("relative.mp4").unwrap_err(),
            "VIDEO_DEFAULT_OPEN_PATH_MUST_BE_ABSOLUTE"
        );
        assert_eq!(
            validate_video_output_for_default_open(&text.to_string_lossy()).unwrap_err(),
            "VIDEO_DEFAULT_OPEN_REQUIRES_MP4"
        );
        assert!(validate_video_output_for_default_open(
            &temp.path().join("missing.mp4").to_string_lossy()
        )
        .unwrap_err()
        .starts_with("VIDEO_DEFAULT_OPEN_METADATA_FAILED:"));
    }

    #[test]
    fn pdf_default_open_accepts_only_absolute_regular_pdf_files() {
        let temp = tempfile::tempdir().unwrap();
        let pdf = temp.path().join("结果.PDF");
        let text = temp.path().join("not-pdf.txt");
        std::fs::write(&pdf, b"%PDF-1.7\n").unwrap();
        std::fs::write(&text, b"text").unwrap();

        assert_eq!(validate_pdf_output_for_default_open(&pdf.to_string_lossy()), Ok(pdf));
        assert_eq!(
            validate_pdf_output_for_default_open("relative.pdf").unwrap_err(),
            "PDF_DEFAULT_OPEN_PATH_MUST_BE_ABSOLUTE"
        );
        assert_eq!(
            validate_pdf_output_for_default_open(&text.to_string_lossy()).unwrap_err(),
            "PDF_DEFAULT_OPEN_REQUIRES_PDF"
        );
    }
}

// Isolated desktop builds must never replace a user's installed Explorer verbs.
#[cfg(feature = "desktop-e2e")]
#[tauri::command]
pub async fn register_context_menu() -> Result<bool, String> { Err("隔离测试程序不修改系统右键菜单".into()) }
#[cfg(feature = "desktop-e2e")]
#[tauri::command]
pub async fn unregister_context_menu() -> Result<bool, String> { Err("隔离测试程序不修改系统右键菜单".into()) }
#[cfg(feature = "desktop-e2e")]
#[tauri::command]
pub async fn is_context_menu_registered() -> Result<bool, String> { Ok(false) }
