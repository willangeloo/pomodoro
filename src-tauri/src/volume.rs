//! Lowers the volume of the other programs while the sound plays, and puts it back.
//!
//! What was changed is written to a file first, so that a crash cannot leave a program quiet:
//! Windows remembers the volume of each program.

use serde::{Deserialize, Serialize};

const FACTOR: f32 = 0.3;

/// One program's sound session with a lowered volume.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Lowered {
    /// One sound session of a running program.
    session: String,
    /// The same for every session of the program, also after it was started again.
    program: String,
    before: f32,
    lowered: f32,
}

pub struct Session {
    pub session: String,
    pub program: String,
    pub volume: f32,
}

fn lower(session: &Session) -> Lowered {
    Lowered {
        session: session.session.clone(),
        program: session.program.clone(),
        before: session.volume,
        lowered: session.volume * FACTOR,
    }
}

/// Of this session, or of an earlier one of the same program, which was started again since.
fn entry_of<'a>(entries: &'a [Lowered], session: &Session) -> Option<&'a Lowered> {
    let same = entries.iter().find(|e| e.session == session.session);
    same.or_else(|| entries.iter().find(|e| e.program == session.program))
}

/// The volume to set for each session (None: leave it alone), and the entries of programs that do not
/// run now. A volume that is no longer the lowered one was changed by the user.
fn put_back(entries: &[Lowered], sessions: &[Session]) -> (Vec<Option<f32>>, Vec<Lowered>) {
    let volumes = sessions
        .iter()
        .map(|s| {
            entry_of(entries, s)
                .filter(|e| (e.lowered - s.volume).abs() < 0.001)
                .map(|e| e.before)
        })
        .collect();
    let missing = entries
        .iter()
        .filter(|e| !sessions.iter().any(|s| s.program == e.program))
        .cloned()
        .collect();
    (volumes, missing)
}

#[cfg(windows)]
pub use system::{restore_and_wait, start};

#[cfg(windows)]
pub mod system {
    use std::{
        collections::HashSet,
        fs,
        path::{Path, PathBuf},
        sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender},
        time::Duration,
    };

    use tauri::{AppHandle, Manager, State};
    use windows::{
        core::{Interface, Result, PWSTR},
        Win32::{
            Foundation::{CloseHandle, S_OK},
            Media::Audio::{
                eRender, IAudioSessionControl, IAudioSessionControl2, IAudioSessionManager2,
                IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
            },
            System::{
                Com::{
                    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL,
                    COINIT_MULTITHREADED,
                },
                Diagnostics::ToolHelp::{
                    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
                    TH32CS_SNAPPROCESS,
                },
            },
        },
    };

    use super::{entry_of, lower, put_back, Lowered, Session};

    enum Job {
        Lower,
        Restore(Option<Sender<()>>),
    }

    /// The thread that does the work: the audio functions can be slow.
    pub struct Volumes(Sender<Job>);

    /// Puts back at once what a crash has left behind.
    pub fn start(app: &AppHandle) -> tauri::Result<()> {
        let file = app.path().app_data_dir()?.join("volumes.json");
        let (sender, jobs) = channel();
        std::thread::spawn(move || {
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.ok();
            work(&file, &jobs);
        });
        let _ = sender.send(Job::Restore(None));
        app.manage(Volumes(sender));
        Ok(())
    }

    /// Without sound devices or rights there is nothing to lower: the sound still plays.
    fn work(file: &PathBuf, jobs: &Receiver<Job>) {
        let mut lowered = false;
        loop {
            // Programs that start to play are lowered too; volumes that could not be put back, because
            // their program was not playing, are tried again.
            let wait = Duration::from_secs(if lowered { 2 } else { 30 });
            let job = if lowered || file.exists() {
                jobs.recv_timeout(wait)
            } else {
                jobs.recv().map_err(|_| RecvTimeoutError::Disconnected)
            };
            let mut done = None;
            match job {
                Ok(Job::Lower) => {
                    if !lowered {
                        let _ = restore_all(file);
                    }
                    lowered = true;
                }
                Ok(Job::Restore(sender)) => {
                    lowered = false;
                    done = sender;
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            let _ = if lowered {
                lower_all(file)
            } else {
                restore_all(file)
            };
            if let Some(done) = done {
                let _ = done.send(());
            }
        }
    }

    #[tauri::command]
    pub fn lower_others(volumes: State<'_, Volumes>) {
        let _ = volumes.0.send(Job::Lower);
    }

    #[tauri::command]
    pub fn restore(volumes: State<'_, Volumes>) {
        let _ = volumes.0.send(Job::Restore(None));
    }

    /// For the end of the app.
    pub fn restore_and_wait(app: &AppHandle) {
        let (done, wait) = channel();
        if let Some(volumes) = app.try_state::<Volumes>() {
            let _ = volumes.0.send(Job::Restore(Some(done)));
            let _ = wait.recv_timeout(Duration::from_secs(2));
        }
    }

    fn read(file: &Path) -> Vec<Lowered> {
        fs::read(file)
            .ok()
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default()
    }

    fn write(file: &PathBuf, entries: &[Lowered]) -> std::io::Result<()> {
        if entries.is_empty() {
            return match fs::remove_file(file) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
                _ => Ok(()),
            };
        }
        if let Some(dir) = file.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(file, serde_json::to_vec(entries)?)
    }

    /// Lowers every program that has not been lowered yet.
    fn lower_all(file: &PathBuf) -> Result<()> {
        let sessions = sessions()?;
        let mut entries = read(file);
        let new = |s: &Session| s.volume > 0.0 && !entries.iter().any(|e| e.program == s.program);
        let targets: Vec<_> = sessions.iter().filter(|(s, _)| new(s)).collect();
        if targets.is_empty() {
            return Ok(());
        }
        entries.extend(targets.iter().map(|(s, _)| lower(s)));
        if write(file, &entries).is_err() {
            return Ok(()); // Could not be put back after a crash.
        }
        for (session, control) in targets {
            let _ = unsafe { control.SetMasterVolume(lower(session).lowered, std::ptr::null()) };
        }
        Ok(())
    }

    fn restore_all(file: &PathBuf) -> Result<()> {
        let entries = read(file);
        if entries.is_empty() {
            return Ok(());
        }
        let (sessions, controls): (Vec<_>, Vec<_>) = sessions()?.into_iter().unzip();
        let (volumes, mut missing) = put_back(&entries, &sessions);
        for ((volume, control), session) in volumes.into_iter().zip(controls).zip(&sessions) {
            let Some(volume) = volume else { continue };
            if unsafe { control.SetMasterVolume(volume, std::ptr::null()) }.is_err() {
                missing.extend(entry_of(&entries, session).cloned());
            }
        }
        let _ = write(file, &missing);
        Ok(())
    }

    /// The sound sessions of all other programs, on every sound device.
    fn sessions() -> Result<Vec<(Session, ISimpleAudioVolume)>> {
        let own = own_processes()?;
        let mut found = Vec::new();
        unsafe {
            let devices: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let devices = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
            // A device or a program can disappear at any moment: the others still count.
            for i in 0..devices.GetCount()? {
                let list = devices
                    .Item(i)
                    .and_then(|device| device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None))
                    .and_then(|manager| manager.GetSessionEnumerator());
                let Ok(list) = list else { continue };
                for j in 0..list.GetCount().unwrap_or(0) {
                    if let Ok(Some(session)) = list.GetSession(j).and_then(|s| describe(&s, &own)) {
                        found.push(session);
                    }
                }
            }
        }
        Ok(found)
    }

    /// None for Pomodoro itself and for the sounds of Windows.
    unsafe fn describe(
        control: &IAudioSessionControl,
        own: &HashSet<u32>,
    ) -> Result<Option<(Session, ISimpleAudioVolume)>> {
        let control: IAudioSessionControl2 = control.cast()?;
        let process = control.GetProcessId().unwrap_or(0);
        if control.IsSystemSoundsSession() == S_OK || own.contains(&process) {
            return Ok(None);
        }
        let volume: ISimpleAudioVolume = control.cast()?;
        let session = Session {
            session: text(control.GetSessionInstanceIdentifier()?),
            program: text(control.GetSessionIdentifier()?),
            volume: volume.GetMasterVolume()?,
        };
        Ok(Some((session, volume)))
    }

    unsafe fn text(value: PWSTR) -> String {
        let text = value.to_string().unwrap_or_default();
        CoTaskMemFree(Some(value.0 as _));
        text
    }

    /// This process and everything it started: WebView2 plays the sound in a process of its own.
    fn own_processes() -> Result<HashSet<u32>> {
        let mut parents = Vec::new();
        unsafe {
            let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)?;
            let mut entry = PROCESSENTRY32W {
                dwSize: size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut next = Process32FirstW(snapshot, &mut entry);
            while next.is_ok() {
                parents.push((entry.th32ProcessID, entry.th32ParentProcessID));
                next = Process32NextW(snapshot, &mut entry);
            }
            let _ = CloseHandle(snapshot);
        }
        let mut own = HashSet::from([std::process::id()]);
        loop {
            let before = own.len();
            own.extend(
                parents
                    .iter()
                    .filter(|(_, p)| own.contains(p))
                    .map(|(id, _)| *id)
                    .collect::<Vec<_>>(),
            );
            if own.len() == before {
                return Ok(own);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session(session: &str, program: &str, volume: f32) -> Session {
        Session {
            session: session.into(),
            program: program.into(),
            volume,
        }
    }

    // P-F20-03
    #[test]
    fn lowers_to_30_percent_and_puts_back_exactly() {
        for volume in [1.0, 0.37, 0.013_f32] {
            let entry = lower(&session("a1", "a", volume));
            assert!((entry.lowered - volume * 0.3).abs() < 1e-6);
            let text = serde_json::to_string(&vec![entry.clone()]).unwrap();
            let entries: Vec<Lowered> = serde_json::from_str(&text).unwrap();
            let now = [session("a1", "a", entry.lowered)];
            assert_eq!(put_back(&entries, &now), (vec![Some(volume)], vec![]));
        }
    }

    // P-F20-04
    #[test]
    fn leaves_a_program_alone_when_the_user_changed_it() {
        let entries = [
            lower(&session("a1", "a", 1.0)),
            lower(&session("b1", "b", 0.5)),
        ];
        let now = [
            session("a1", "a", 0.6),
            session("b1", "b", 0.15),
            session("c1", "c", 0.3),
        ];
        assert_eq!(
            put_back(&entries, &now),
            (vec![None, Some(0.5), None], vec![])
        );
    }

    // P-F20-05: Windows remembers the volume of a program that was closed meanwhile.
    #[test]
    fn puts_back_a_program_that_was_started_again_or_later() {
        let entries = [
            lower(&session("a1", "a", 1.0)),
            lower(&session("b1", "b", 0.5)),
        ];
        let (volumes, missing) = put_back(&entries, &[session("a2", "a", 0.3)]);
        assert_eq!(volumes, [Some(1.0)]);
        assert_eq!(missing, entries[1..]);
    }
}
