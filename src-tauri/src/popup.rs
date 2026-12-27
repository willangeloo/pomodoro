//! The small window: mini-player, balloon and "Time's up". Its page is popup.html.
//!
//! It never takes the keyboard from the program in use, so it is shown, moved and hidden with
//! Windows' own functions; the ones of Tauri would activate it.

use std::{
    sync::{Condvar, Mutex},
    time::Duration,
};

use serde_json::{json, Value};
use tauri::{
    ipc::Channel, AppHandle, Manager, Monitor, State, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};
use windows::Win32::UI::WindowsAndMessaging::{
    SetWindowPos, ShowWindow, HWND_TOPMOST, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE,
};

use crate::{device, tray::IconPlace};

const LABEL: &str = "popup";
const WIDTH: f64 = 340.0;
const HEIGHT: f64 = 210.0;
/// How long the page may take to draw, the start of the window included.
const DRAW_LIMIT: Duration = Duration::from_secs(8);

#[derive(Default)]
struct Link {
    channel: Option<Channel<Value>>,
    /// The latest message, for a page that starts to listen later.
    latest: Value,
    /// Number of the latest message, and of the latest one that is drawn.
    sent: u64,
    drawn: u64,
    /// Number of the latest `open`: an earlier one has nothing to show any more.
    opened: u64,
    /// True from `open` until the window has slid away.
    wanted: bool,
}

#[derive(Default)]
pub struct Popup {
    link: Mutex<Link>,
    drawn: Condvar,
    /// One window is created at a time.
    creating: Mutex<()>,
}

impl Popup {
    fn send(&self, content: Value, opens: bool) -> u64 {
        let mut link = self.link.lock().unwrap_or_else(|e| e.into_inner());
        link.sent += 1;
        link.latest = json!({ "number": link.sent, "content": content });
        if opens {
            link.wanted = true;
            link.opened = link.sent;
        }
        if let Some(channel) = &link.channel {
            let _ = channel.send(link.latest.clone());
        }
        link.sent
    }

    /// False when the page did not draw in time, although this message is still wanted.
    fn wait(&self, number: u64) -> bool {
        let link = self.link.lock().unwrap_or_else(|e| e.into_inner());
        let (link, _) = self
            .drawn
            .wait_timeout_while(link, DRAW_LIMIT, |link| {
                link.wanted && link.opened == number && link.drawn < number
            })
            .unwrap_or_else(|e| e.into_inner());
        link.drawn >= number || !link.wanted || link.opened != number
    }
}

/// Async, because Windows cannot create a window during a command on the main thread.
#[tauri::command]
pub async fn popup_open(app: AppHandle, content: Value) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || open(&app, content))
        .await
        .map_err(|e| e.to_string())?
}

fn open(app: &AppHandle, content: Value) -> Result<(), String> {
    let mini = content["view"] == "mini";
    let popup = app.state::<Popup>();
    let number = popup.send(content, true);
    popup.drawn.notify_all();
    let window = window(app, &popup).map_err(|e| e.to_string())?;
    if !popup.wait(number) {
        // The page is stuck: the next one gets a new window.
        popup.link.lock().unwrap_or_else(|e| e.into_inner()).channel = None;
        let _ = window.destroy();
        return Err("the small window did not draw".into());
    }
    let show_it = {
        let link = popup.link.lock().unwrap_or_else(|e| e.into_inner());
        link.wanted && link.opened == number
    };
    if show_it {
        show(app, &window, mini)?;
    }
    Ok(())
}

/// Created when it is needed for the first time, to save memory until then.
fn window(app: &AppHandle, popup: &Popup) -> tauri::Result<WebviewWindow> {
    let _one = popup.creating.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(window) = app.get_webview_window(LABEL) {
        return Ok(window);
    }
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("popup.html".into()))
        .title("Pomodoro small window")
        .inner_size(WIDTH, HEIGHT)
        .visible(false)
        .focused(false)
        .focusable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .browser_accelerator_keys(false)
        .build()
}

fn show(app: &AppHandle, window: &WebviewWindow, mini: bool) -> Result<(), String> {
    let icon = if mini {
        *app.state::<IconPlace>()
            .rect
            .lock()
            .unwrap_or_else(|e| e.into_inner())
    } else {
        None
    };
    let center = icon.map(|(at, size)| (at.x + size.width / 2.0, at.y));
    let monitor = center
        .and_then(|(x, y)| app.monitor_from_point(x, y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())
        .ok_or("no screen")?;
    let (x, y, width, height) = place(&monitor, center);
    let hwnd = window.hwnd().map_err(|e| e.to_string())?;
    // Twice: on another screen, Windows changes the size after the first move.
    for _ in 0..2 {
        unsafe {
            SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                x,
                y,
                width,
                height,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            )
        }
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Bottom right, or above the middle of the tray icon; always inside the screen without the taskbar.
fn place(monitor: &Monitor, icon: Option<(f64, f64)>) -> (i32, i32, i32, i32) {
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let width = (WIDTH * scale).round() as i32;
    let height = (HEIGHT * scale).round() as i32;
    let (left, top) = (area.position.x, area.position.y);
    let right = left + area.size.width as i32 - width;
    let bottom = top + area.size.height as i32 - height;
    let (x, y) = icon.map_or((right, bottom), |(x, y)| {
        (x as i32 - width / 2, y as i32 - height)
    });
    (
        x.min(right).max(left),
        y.min(bottom).max(top),
        width,
        height,
    )
}

#[tauri::command]
pub fn popup_update(popup: State<'_, Popup>, content: Value) {
    popup.send(content, false);
}

/// The page slides away first and then reports "gone".
#[tauri::command]
pub fn popup_close(popup: State<'_, Popup>) {
    popup.link.lock().unwrap_or_else(|e| e.into_inner()).wanted = false;
    popup.send(Value::Null, false);
    popup.drawn.notify_all();
}

// Called by the page of the small window

#[tauri::command]
pub fn popup_listen(popup: State<'_, Popup>, channel: Channel<Value>) {
    let mut link = popup.link.lock().unwrap_or_else(|e| e.into_inner());
    if link.sent > 0 {
        let _ = channel.send(link.latest.clone());
    }
    link.channel = Some(channel);
}

#[tauri::command]
pub fn popup_drawn(popup: State<'_, Popup>, number: u64) {
    let mut link = popup.link.lock().unwrap_or_else(|e| e.into_inner());
    link.drawn = link.drawn.max(number);
    popup.drawn.notify_all();
}

#[tauri::command]
pub fn popup_report(app: AppHandle, popup: State<'_, Popup>, event: String) -> Result<(), String> {
    if event != "gone" {
        device::report(&app, &event);
        return Ok(());
    }
    // It may have been opened again in the meantime.
    let wanted = popup.link.lock().unwrap_or_else(|e| e.into_inner()).wanted;
    if let (false, Some(window)) = (wanted, app.get_webview_window(LABEL)) {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        let _ = unsafe { ShowWindow(hwnd, SW_HIDE) };
    }
    Ok(())
}
