//! The icon next to the Windows clock.

use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Duration,
};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Rect,
};

use crate::{device, window};

const ID: &str = "tray";

/// Where the icon is: the mini-player opens next to it.
#[derive(Default)]
pub struct IconPlace {
    pub rect: Mutex<Option<(PhysicalPosition<f64>, PhysicalSize<f64>)>>,
    watched: AtomicBool,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let menu = Menu::with_items(
        app,
        &[
            &item("open", "Open")?,
            &item("toggle", "Start / Pause")?,
            &item("leap", "Leap")?,
            &item("quit", "Quit")?,
        ],
    )?;
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("icon".into()))?;
    TrayIconBuilder::with_id(ID)
        .icon(icon)
        .tooltip("Pomodoro")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => window::bring_to_front(app),
            "quit" => app.exit(0),
            timer_action => device::report(app, timer_action),
        })
        .on_tray_icon_event(|tray, event| {
            let app = tray.app_handle();
            match event {
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } => window::bring_to_front(app),
                TrayIconEvent::Enter { rect, .. } | TrayIconEvent::Move { rect, .. } => {
                    pointer_on_icon(app, rect);
                }
                _ => {}
            }
        })
        .build(app)?;
    Ok(())
}

pub fn exists(app: &AppHandle) -> bool {
    app.tray_by_id(ID).is_some()
}

/// Windows leaves the icon of a program that ends abruptly until the pointer touches it.
pub fn set_visible(app: &AppHandle, visible: bool) {
    if let Some(tray) = app.tray_by_id(ID) {
        let _ = tray.set_visible(visible);
    }
}

/// Watches the pointer until it has left the icon. The tray's own Leave event does not come when the
/// pointer passes the icon so fast that Windows reports it only once.
fn pointer_on_icon(app: &AppHandle, rect: Rect) {
    let at: PhysicalPosition<f64> = rect.position.to_physical(1.0);
    let size: PhysicalSize<f64> = rect.size.to_physical(1.0);
    let place = app.state::<IconPlace>();
    *place.rect.lock().unwrap_or_else(|e| e.into_inner()) = Some((at, size));
    if place.watched.swap(true, Ordering::SeqCst) {
        return;
    }
    device::report(app, "trayEnter");
    let app = app.clone();
    std::thread::spawn(move || {
        let inside = |p: PhysicalPosition<f64>| {
            (at.x..at.x + size.width).contains(&p.x) && (at.y..at.y + size.height).contains(&p.y)
        };
        while app.cursor_position().is_ok_and(inside) {
            std::thread::sleep(Duration::from_millis(50));
        }
        // In this order, so that the next Enter comes after this Leave.
        device::report(&app, "trayLeave");
        app.state::<IconPlace>()
            .watched
            .store(false, Ordering::SeqCst);
    });
}
