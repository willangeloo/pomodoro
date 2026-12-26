//! The desktop shell: a window, a data file, notifications and a save dialog.
//! All app logic is in the web code (`src/core`), see docs/ARCHITECTURE.md.

mod device;
#[cfg(windows)]
mod popup;
mod storage;
#[cfg(windows)]
mod tray;
#[cfg(windows)]
mod update;
#[cfg(any(windows, test))]
mod volume;
#[cfg(desktop)]
mod window;

use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

/// How long to wait for the page before showing the window anyway.
const SHOW_FALLBACK: Duration = Duration::from_secs(3);

/// True when the page has asked for the window.
static SHOWN: AtomicBool = AtomicBool::new(false);

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(text)
}

// Commands that are not async run one at a time on the main thread, so saves keep their order
// and finish before the window can close.

#[tauri::command]
fn load_data(app: AppHandle) -> Result<Option<String>, String> {
    storage::load(&data_dir(&app)?).map_err(text)
}

#[tauri::command]
fn save_data(app: AppHandle, contents: String) -> Result<(), String> {
    storage::save(&data_dir(&app)?, &contents).map_err(text)
}

#[tauri::command]
fn set_aside_data(app: AppHandle) -> Result<String, String> {
    storage::set_aside(&data_dir(&app)?)
        .map(|path| path.display().to_string())
        .map_err(text)
}

#[tauri::command]
fn keep_copy(app: AppHandle, label: String) -> Result<String, String> {
    storage::keep_copy(&data_dir(&app)?, &label)
        .map(|path| path.display().to_string())
        .map_err(text)
}

/// Asks where to save a text file; returns false when the user cancels.
#[tauri::command]
async fn save_text_file(
    app: AppHandle,
    window: WebviewWindow,
    name: String,
    contents: String,
) -> Result<bool, String> {
    let extension = name.rsplit('.').next().unwrap_or_default().to_owned();
    let dialog = app
        .dialog()
        .file()
        .set_file_name(&name)
        .add_filter(extension.to_uppercase(), &[&extension]);
    #[cfg(desktop)]
    let dialog = dialog.set_parent(&window);
    #[cfg(not(desktop))]
    let _ = window;
    let Some(path) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    std::fs::write(path.into_path().map_err(text)?, contents).map_err(text)?;
    Ok(true)
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(text)
}

#[tauri::command]
fn set_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(text)
}

/// Called when the page has drawn its first screen; until then the window is hidden.
#[tauri::command]
fn show_window(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    SHOWN.store(true, Ordering::SeqCst);
    window.show().map_err(text)?;
    device::report(&app, "windowChanged");
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    // Two copies of the app would overwrite each other's data. Must be the first plugin.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            window::bring_to_front(app);
        }))
        .manage(window::NormalSize::default());

    #[cfg(windows)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(popup::Popup::default())
        .manage(tray::IconPlace::default())
        .manage(update::Updates::default());

    builder
        .manage(device::Page::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            set_aside_data,
            keep_copy,
            save_text_file,
            notify,
            set_title,
            show_window,
            #[cfg(desktop)]
            window::set_compact,
            device::connect,
            device::open_releases,
            #[cfg(windows)]
            popup::popup_open,
            #[cfg(windows)]
            popup::popup_update,
            #[cfg(windows)]
            popup::popup_close,
            #[cfg(windows)]
            popup::popup_listen,
            #[cfg(windows)]
            popup::popup_drawn,
            #[cfg(windows)]
            popup::popup_report,
            #[cfg(windows)]
            volume::system::lower_others,
            #[cfg(windows)]
            volume::system::restore,
            #[cfg(windows)]
            update::update_check,
            #[cfg(windows)]
            update::update_download,
            #[cfg(windows)]
            update::update_cancel,
            #[cfg(windows)]
            update::update_install,
        ])
        .on_window_event(|window, event| {
            #[cfg(desktop)]
            window::on_event(window, event);
            #[cfg(not(desktop))]
            let _ = (window, event);
        })
        .setup(|app| {
            #[cfg(windows)]
            {
                // The timer matters more: without them the app works like on other systems.
                if let Err(error) = tray::create(app.handle()) {
                    eprintln!("no tray icon: {error}");
                }
                volume::start(app.handle())?;
            }
            if let Some(window) = app.get_webview_window("main") {
                std::thread::spawn(move || {
                    std::thread::sleep(SHOW_FALLBACK);
                    // Later it would undo minimising to the tray.
                    if !SHOWN.load(Ordering::SeqCst) {
                        let _ = window.show();
                    }
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the app could not start")
        .run(|_app, _event| {
            #[cfg(windows)]
            if let tauri::RunEvent::Exit = _event {
                volume::restore_and_wait(_app);
            }
        });
}
