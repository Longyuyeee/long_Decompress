//! Isolated Windows WebView2 experiment. Never loaded in a release package.
use std::{sync::mpsc, time::Duration};
use tauri::{Manager, Window};
use webview2_com_sys::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2TrySuspendCompletedHandler, ICoreWebView2TrySuspendCompletedHandler_Impl,
    ICoreWebView2_3,
};
use windows_core::{implement, IUnknown, Interface, BOOL, HRESULT};

#[implement(ICoreWebView2TrySuspendCompletedHandler)]
struct Completion(mpsc::Sender<bool>);
impl ICoreWebView2TrySuspendCompletedHandler_Impl for Completion_Impl {
    fn Invoke(&self, error: HRESULT, success: BOOL) -> windows_core::Result<()> {
        let _ = self.0.send(error.is_ok() && success.as_bool());
        Ok(())
    }
}

fn with_view(window: &Window, apply: impl FnOnce(&ICoreWebView2_3) + Send + 'static) {
    use windows_wry::core::Interface as Legacy;
    let _ = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        let Ok(view) = controller.CoreWebView2() else {
            return;
        };
        let raw = view.as_raw();
        let Some(unknown) = IUnknown::from_raw_borrowed(&raw) else {
            return;
        };
        if let Ok(view) = unknown.cast::<ICoreWebView2_3>() {
            apply(&view)
        }
    });
}

pub fn install(window: &Window) {
    let target = window.clone();
    window
        .app_handle()
        .listen_global("idle-probe-start", move |_| {
            let window = target.clone();
            std::thread::spawn(move || {
                let (tx, rx) = mpsc::channel();
                with_view(&window, move |view| {
                    let handler: ICoreWebView2TrySuspendCompletedHandler = Completion(tx).into();
                    let _ = unsafe { view.TrySuspend(&handler) };
                });
                let accepted = rx.recv_timeout(Duration::from_secs(5)).unwrap_or(false);
                if accepted {
                    std::thread::sleep(Duration::from_secs(65));
                }
                let (tx, rx) = mpsc::channel();
                with_view(&window, move |view| unsafe {
                    let mut suspended = BOOL::default();
                    let active = view.IsSuspended(&mut suspended).is_ok() && suspended.as_bool();
                    let resumed = view.Resume().is_ok();
                    let _ = tx.send((active, resumed));
                });
                let (suspended, resumed) =
                    rx.recv_timeout(Duration::from_secs(5)).unwrap_or_default();
                let _ = window.emit("idle-probe-result", (accepted, suspended, resumed));
            });
        });
}
