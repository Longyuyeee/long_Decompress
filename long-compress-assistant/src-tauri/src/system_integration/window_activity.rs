//! Wry 0.24 resizes the WebView2 child but doesn't update its visibility
//! when the host is minimized or sent to the tray.
use tauri::Window;

pub fn hide(window: &Window) -> tauri::Result<()> {
    // Portable builds have no tray icon. "Continue in background" must
    // leave a taskbar entry so the user can return to the running task.
    if cfg!(feature = "portable-preview") {
        window.minimize()?;
    } else {
        window.hide()?;
    }
    sync(window);
    Ok(())
}

pub fn restore(window: &Window) -> tauri::Result<()> {
    super::tray_idle::wake(window);
    window.show()?;
    window.unminimize()?;
    sync(window);
    window.set_focus()
}

#[cfg(not(windows))]
pub fn sync(_: &Window) {}

#[cfg(windows)]
pub fn sync(window: &Window) {
    use crate::commands::system_integration::DesktopBehaviorState;
    use std::sync::atomic::Ordering;
    use tauri::Manager;
    use windows_sys::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindowVisible};

    if window.label() != "main" {
        return;
    }
    let Ok(hwnd) = window.hwnd() else { return };
    let hwnd = hwnd.0;
    let app = window.app_handle();
    // Read current state on the UI thread, even if an IPC restore raced a
    // minimize. Do not throttle timers needed by automation or active work.
    if let Err(error) = window.with_webview(move |webview| {
        let busy = app.state::<DesktopBehaviorState>().background_activity.load(Ordering::Relaxed);
        let controller = webview.controller();
        // SAFETY: this callback runs on the controller's owning thread with
        // the live Tauri window. No native handle escapes the callback.
        unsafe {
            let visible = busy || (IsWindowVisible(hwnd as _) != 0 && IsIconic(hwnd as _) == 0);
            let mut current = Default::default();
            if controller.IsVisible(&mut current).is_ok() && current.as_bool() == visible {
                return;
            }
            if let Err(error) = controller.SetIsVisible(visible) {
                log::warn!("更新 WebView 可见性失败: {error}");
                return;
            }
            if let Ok(view) = controller.CoreWebView2() {
                set_memory_target(&view, visible);
            }
        }
    }) {
        log::warn!("无法访问主窗口 WebView: {error}");
    }
}

#[cfg(windows)]
fn set_memory_target(view: &impl windows_wry::core::Interface, visible: bool) {
    use webview2_com_sys::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW as LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL as NORMAL,
    };
    use windows_core::{Interface, IUnknown};

    // SAFETY: Wry owns this COM reference for the entire call. Only borrow
    // IUnknown and let QueryInterface negotiate support with the runtime.
    // Memory preference also applies when deep sleep is unavailable.
    let raw = view.as_raw();
    let Some(unknown) = (unsafe { IUnknown::from_raw_borrowed(&raw) }) else { return };
    if let Ok(view) = unknown.cast::<ICoreWebView2_19>() {
        let target = if visible { NORMAL } else { LOW };
        if let Err(error) = unsafe { view.SetMemoryUsageTargetLevel(target) } {
            log::debug!("WebView 内存目标不可用: {error}");
        }
    }
}
