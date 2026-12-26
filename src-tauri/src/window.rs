//! Desktop-only window handling: the compact mode and the single window.

use std::sync::Mutex;

use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalSize, State, WebviewWindow, Window, WindowEvent,
};

use crate::device;

const COMPACT: LogicalSize<f64> = LogicalSize::new(340.0, 240.0);
// Keep in step with minWidth and minHeight in tauri.conf.json.
const NORMAL_MIN: LogicalSize<f64> = LogicalSize::new(360.0, 400.0);

/// The size to go back to when leaving compact mode, and whether the window was maximised.
#[derive(Default)]
pub struct NormalSize(Mutex<Option<(PhysicalSize<u32>, bool)>>);

#[tauri::command]
pub fn set_compact(
    window: WebviewWindow,
    normal: State<'_, NormalSize>,
    compact: bool,
) -> Result<(), String> {
    resize(&window, &normal, compact).map_err(|e| e.to_string())
}

fn resize(window: &WebviewWindow, normal: &NormalSize, compact: bool) -> tauri::Result<()> {
    let mut normal = normal.0.lock().unwrap_or_else(|e| e.into_inner());
    if compact {
        let maximized = window.is_maximized()?;
        window.unmaximize()?;
        if normal.is_none() {
            *normal = Some((window.inner_size()?, maximized));
        }
        window.set_min_size(Some(COMPACT))?;
        window.set_size(COMPACT)?;
    } else if let Some((size, maximized)) = normal.take() {
        window.set_size(size)?;
        window.set_min_size(Some(NORMAL_MIN))?;
        if maximized {
            window.maximize()?;
        }
    }
    window.set_always_on_top(compact)
}

pub fn on_event(window: &Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    let app = window.app_handle();
    match event {
        WindowEvent::Destroyed => app.exit(0), // The small window alone must not keep the app alive.
        WindowEvent::Resized(_) => {
            #[cfg(windows)]
            if window.is_minimized().unwrap_or(false) && crate::tray::exists(app) {
                hide_to_tray(window.clone());
            }
            device::report(app, "windowChanged");
        }
        _ => {}
    }
}

/// On a thread of its own, because Windows is still busy with minimising.
#[cfg(windows)]
fn hide_to_tray(window: Window) {
    std::thread::spawn(move || {
        if window.is_minimized().unwrap_or(false) && window.hide().is_ok() {
            device::report(window.app_handle(), "hiddenToTray");
        }
    });
}

pub fn bring_to_front(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}
