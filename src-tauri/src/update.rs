//! Looks for a new version on GitHub, downloads and checks it, and starts its installer.

use std::{
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::Duration,
};

use reqwest::{redirect::Policy, Url};
use serde_json::{json, Value};
use tauri::{async_runtime, ipc::Channel, AppHandle, Manager, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

use crate::{tray, volume, window};

/// For an answer, and between two pieces of a download.
const PATIENCE: Duration = Duration::from_secs(30);

#[derive(Default)]
pub struct Updates {
    found: Mutex<Option<Update>>,
    installer: Mutex<Option<Vec<u8>>>,
    download: Mutex<Option<tokio::task::AbortHandle>>,
    /// Changes with every download and every cancel: only the latest download counts.
    number: AtomicU64,
}

fn locked<T>(value: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    value.lock().unwrap_or_else(|e| e.into_inner())
}

/// Only GitHub and its download servers, or the place in tauri.conf.json (another one in tests).
fn allowed(url: &Url, configured: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    let github = host == "github.com" || host.ends_with(".githubusercontent.com");
    (url.scheme() == "https" && github) || url.origin() == configured.origin()
}

fn endpoint(app: &AppHandle) -> Option<Url> {
    app.config().plugins.0.get("updater")?["endpoints"][0]
        .as_str()?
        .parse()
        .ok()
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

#[tauri::command]
pub async fn update_check(
    app: AppHandle,
    updates: State<'_, Updates>,
) -> Result<Option<Value>, String> {
    let configured = endpoint(&app).ok_or("no address for updates")?;
    let origin = configured.clone();
    let updater = app
        .updater_builder()
        .timeout(PATIENCE)
        // Without this, the plugin removes the windows and the tray icon before it knows whether
        // Windows starts the installer.
        .on_before_exit(|| ())
        .configure_client(move |client| {
            let origin = origin.clone();
            client
                .connect_timeout(PATIENCE)
                .read_timeout(PATIENCE)
                .redirect(Policy::custom(move |attempt| {
                    if attempt.previous().len() < 5 && allowed(attempt.url(), &origin) {
                        attempt.follow()
                    } else {
                        attempt.error("not a GitHub address")
                    }
                }))
        })
        .build()
        .map_err(text)?;
    let Some(mut update) = updater.check().await.map_err(text)? else {
        return Ok(None);
    };
    if !allowed(&update.download_url, &configured) {
        return Err("not a GitHub address".into());
    }
    // The limit is for the answer. A download may take longer, as long as it goes on.
    update.timeout = None;
    let answer = json!({ "version": update.version, "notes": update.body });
    *locked(&updates.found) = Some(update);
    Ok(Some(answer))
}

/// `progress` gets 0 to 1, or null when the size is not known.
#[tauri::command]
pub async fn update_download(
    updates: State<'_, Updates>,
    progress: Channel<Option<f64>>,
) -> Result<(), String> {
    let update = locked(&updates.found)
        .clone()
        .ok_or("nothing to download")?;
    let number = updates.number.fetch_add(1, Ordering::SeqCst) + 1;
    *locked(&updates.installer) = None;
    let task = async_runtime::spawn(async move {
        let (mut done, mut last) = (0, -1);
        let on_piece = |size: usize, total: Option<u64>| {
            done += size;
            let fraction = total
                .filter(|t| *t > 0)
                .map(|t| (done as f64 / t as f64).min(1.0));
            let percent = fraction.map_or(0, |f| (f * 100.0) as i32);
            if percent != last {
                last = percent;
                let _ = progress.send(fraction);
            }
        };
        update.download(on_piece, || ()).await
    });
    *locked(&updates.download) = Some(task.inner().abort_handle());
    let bytes = task.await.map_err(text)?.map_err(|error| match error {
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::MissingSignedVersion
        | Error::SignedVersionMismatch { .. } => "unverified".into(),
        other => text(other),
    })?;
    if updates.number.load(Ordering::SeqCst) != number {
        return Err("cancelled".into());
    }
    *locked(&updates.installer) = Some(bytes);
    Ok(())
}

#[tauri::command]
pub fn update_cancel(updates: State<'_, Updates>) {
    updates.number.fetch_add(1, Ordering::SeqCst);
    if let Some(download) = locked(&updates.download).take() {
        download.abort();
    }
}

/// Ends the app when the installer has started; comes back only with an error.
#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    async_runtime::spawn_blocking(move || {
        let updates = app.state::<Updates>();
        let update = locked(&updates.found).clone().ok_or("nothing to install")?;
        let installer = locked(&updates.installer);
        let installer = installer.as_ref().ok_or("nothing to install")?;
        volume::restore_and_wait(&app);
        tray::set_visible(&app, false);
        let result = update.install(installer).map_err(text);
        tray::set_visible(&app, true);
        window::bring_to_front(&app);
        result
    })
    .await
    .map_err(text)?
}

#[cfg(test)]
mod tests {
    use super::allowed;

    // P-F21-10
    #[test]
    fn only_github_over_https_is_allowed() {
        let configured = "https://github.com/a/b/latest.json".parse().unwrap();
        let ok = |url: &str| allowed(&url.parse().unwrap(), &configured);
        assert!(ok("https://github.com/a/b/x.exe"));
        assert!(ok("https://release-assets.githubusercontent.com/x"));
        for url in [
            "http://github.com/x",
            "https://example.com/x",
            "https://github.com.example.com/x",
            "https://evilgithubusercontent.com/x",
            "https://github.com:444/x",
        ] {
            assert!(!ok(url), "{url}");
        }
    }
}
