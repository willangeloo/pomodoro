//! The connection to the page of the main window, which decides everything.

use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::{ipc::Channel, AppHandle, Manager, State};

/// Set when the page is ready to listen.
#[derive(Default)]
pub struct Page(Mutex<Option<Channel<Value>>>);

/// `event` is a DeviceEvent of src/core/popup.ts. Lost when the page does not listen yet.
pub fn report(app: &AppHandle, event: &str) {
    let on_screen = app.get_webview_window("main").is_some_and(|window| {
        window.is_visible().unwrap_or(true) && !window.is_minimized().unwrap_or(false)
    });
    let page = app.state::<Page>();
    let channel = page.0.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(channel) = &*channel {
        let _ = channel.send(json!({ "event": event, "onScreen": on_screen }));
    }
}

/// Returns whether this system has the tray icon, the small window, volumes and updates.
#[tauri::command]
pub fn connect(page: State<'_, Page>, channel: Channel<Value>) -> bool {
    *page.0.lock().unwrap_or_else(|e| e.into_inner()) = Some(channel);
    cfg!(windows)
}

/// Opens the Releases page in the browser. Also in src/ui/UpdatesSection.tsx.
#[tauri::command]
pub fn open_releases() -> Result<(), String> {
    const URL: &str = "https://github.com/willangeloo/pomodoro/releases";
    #[cfg(windows)]
    let mut command = std::process::Command::new("rundll32.exe");
    #[cfg(windows)]
    command.arg("url.dll,FileProtocolHandler");
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(not(any(windows, target_os = "macos")))]
    let mut command = std::process::Command::new("xdg-open");
    command
        .arg(URL)
        .spawn()
        .map(drop)
        .map_err(|e| e.to_string())
}
