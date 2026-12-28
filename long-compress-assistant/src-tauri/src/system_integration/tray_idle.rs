//! One delayed attempt per idle period. Only the main window may sleep.
//! Never rely on a suspended JS timer to handle a native wakeup.
use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering::SeqCst},
    Mutex,
};
use tauri::{Manager, Window};

#[derive(Default)]
pub struct TrayIdle {
    epoch: AtomicU64,
    attempting: AtomicBool,
    delay: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl TrayIdle {
    fn cancel(&self) -> u64 {
        let epoch = self.epoch.fetch_add(1, SeqCst).wrapping_add(1);
        if let Some(timer) = self.delay.lock().unwrap().take() {
            timer.abort();
        }
        epoch
    }

    fn current(&self, epoch: u64) -> bool {
        self.epoch.load(SeqCst) == epoch
    }
}

pub fn wake(window: &Window) {
    if window.label() != "main" {
        return;
    }
    let Some(idle) = window.try_state::<TrayIdle>() else {
        return;
    };
    idle.cancel();
    #[cfg(windows)]
    if idle.attempting.swap(false, SeqCst) {
        win::resume(window);
    }
}

#[tauri::command]
pub fn set_tray_idle(window: Window, idle: bool) {
    if window.label() != "main" {
        return;
    }
    if !idle {
        wake(&window);
        return;
    }
    #[cfg(windows)]
    {
        let state = window.state::<TrayIdle>();
        if state.attempting.load(SeqCst) {
            return;
        }
        let epoch = state.cancel();
        let target = window.clone();
        let seconds = 90;
        #[cfg(feature = "desktop-e2e")]
        let seconds = if std::env::var_os("LONG_E2E_TRAY_LOG").is_some() {
            2
        } else {
            seconds
        };
        let mut delay = state.delay.lock().unwrap();
        if state.current(epoch) {
            *delay = Some(tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(seconds)).await;
                win::suspend(target, epoch);
            }));
        }
    }
}

#[cfg(windows)]
mod win {
    use super::*;
    use crate::commands::{system_integration::DesktopBehaviorState, updater::UpdaterState};
    use webview2_com_sys::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2TrySuspendCompletedHandler, ICoreWebView2TrySuspendCompletedHandler_Impl,
        ICoreWebView2_3,
    };
    use windows_core::{implement, IUnknown, Interface, BOOL, HRESULT};
    use windows_sys::Win32::UI::WindowsAndMessaging::IsWindowVisible;

    #[implement(ICoreWebView2TrySuspendCompletedHandler)]
    struct Completion(Window, u64);
    impl ICoreWebView2TrySuspendCompletedHandler_Impl for Completion_Impl {
        fn Invoke(&self, error: HRESULT, success: BOOL) -> windows_core::Result<()> {
            let state = self.0.state::<TrayIdle>();
            if !state.current(self.1) {
                // The restore/quit request may have overtaken TrySuspend.
                if error.is_ok() && success.as_bool() {
                    resume(&self.0);
                }
            } else if error.is_err() || !success.as_bool() {
                state.attempting.store(false, SeqCst);
            } else {
                #[cfg(feature = "desktop-e2e")]
                observe(&self.0, "asleep");
            }
            Ok(())
        }
    }

    fn view3(view: &impl windows_wry::core::Interface) -> Option<ICoreWebView2_3> {
        let raw = view.as_raw();
        // Borrow Wry's live COM reference for QueryInterface on the UI thread.
        unsafe { IUnknown::from_raw_borrowed(&raw)? }.cast().ok()
    }

    pub(super) fn suspend(window: Window, epoch: u64) {
        let Ok(hwnd) = window.hwnd() else { return };
        let hwnd = hwnd.0;
        let target = window.clone();
        let _ = window.with_webview(move |webview| {
            let state = target.state::<TrayIdle>();
            let tasks = target.state::<DesktopBehaviorState>();
            if !state.current(epoch)
                || tasks.background_activity.load(SeqCst)
                || tasks.has_active_tasks.load(SeqCst)
                || target.state::<UpdaterState>().busy.load(SeqCst)
                || !tasks
                    .pending_context_actions
                    .lock()
                    .is_ok_and(|queue| queue.is_empty())
            {
                return;
            }
            // A minimized or covered window isn't a tray window. Both the
            // Win32 host and the WebView2 controller must already be hidden.
            let controller = webview.controller();
            unsafe {
                if IsWindowVisible(hwnd as _) != 0 {
                    return;
                }
                let mut visible = Default::default();
                if controller.IsVisible(&mut visible).is_err() || visible.as_bool() {
                    return;
                }
                let Ok(core) = controller.CoreWebView2() else {
                    return;
                };
                let Some(view) = view3(&core) else { return };
                state.attempting.store(true, SeqCst);
                let handler: ICoreWebView2TrySuspendCompletedHandler =
                    Completion(target.clone(), epoch).into();
                if !state.current(epoch) || view.TrySuspend(&handler).is_err() {
                    state.attempting.store(false, SeqCst);
                }
            }
        });
    }

    pub(super) fn resume(window: &Window) {
        let _ = window.with_webview(move |webview| unsafe {
            let controller = webview.controller();
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };
            if let Some(view) = view3(&core) {
                if view.Resume().is_err() {
                    // WebView2 auto-resumes on visibility. This only changes
                    // the child controller, never shows the tray window.
                    let _ = controller.SetIsVisible(true);
                }
            }
        });
    }

    #[cfg(feature = "desktop-e2e")]
    fn observe(window: &Window, label: &'static str) {
        let Some(path) = std::env::var_os("LONG_E2E_TRAY_LOG") else {
            return;
        };
        let _ = window.with_webview(move |webview| unsafe {
            use std::io::Write;
            let Ok(core) = webview.controller().CoreWebView2() else {
                return;
            };
            let Some(view) = view3(&core) else { return };
            let mut suspended = BOOL::default();
            if view.IsSuspended(&mut suspended).is_ok() && suspended.as_bool() {
                if let Ok(mut log) = std::fs::OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(path)
                {
                    let _ = writeln!(log, "{label}");
                }
            }
        });
    }
}
