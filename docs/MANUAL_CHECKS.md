# Manual checks on Windows

These need a person at a Windows 10 or 11 computer. They take about 10 minutes.

**Before you start:** install the app, then in Settings edit the profile Standard: set Focus and Short break to 1 minute. For the checks without a release, download `installer-nsis` from the latest CI run on GitHub (Actions → CI → Artifacts).

| Id | Do this | Expect |
|---|---|---|
| N1 | Run the installer from a normal (not administrator) account | No administrator prompt; Pomodoro is in the Start menu |
| P-F3-02 | Start a block and minimise the window; wait | At 1 minute: a sound and a notification "Focus finished" with the next block |
| P-F3-02 | The same, with another window covering the app; and once with 6 minutes minimised (Focus set to 6) | The same, on time |
| P-F3-03 | Turn on Mute sound, run a block | Notification, no sound |
| P-F3-04 | Turn off notifications for Pomodoro in Windows Settings, run a block | Sound, and the message inside the app |
| P-F7-01 | Click Compact window, then click on another app | The small window stays on top; Full window brings back the old size |
| P-F15-06 | On a computer with version 1.0.0, run the new installer and choose "Do not uninstall" | Your old tasks are presets, the history is there |
| P-F12-04 | When the time is up, click Delay in the message | The same block goes on for 3 minutes |
| P-F5-01 | Close and open the app | Presets, history and settings are there; a new run begins |
| N7 | Set Windows display scaling to 125% and 150% | Nothing is cut off |
| N3, N4 | Close the app, then run the command below | Ready within 2 s; at most 150 MB |

In PowerShell, in a copy of this repository (**Code → Download ZIP** on GitHub):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\measure-windows.ps1
```

For memory you can also look at Task Manager → Processes → Pomodoro (the group, including its WebView2 processes).
