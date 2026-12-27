# Manual checks on Windows

These need a person at a Windows 10 or 11 computer. They take about 20 minutes.

**Before you start:** install the app. If you already use it, save your data with Settings → **Export backup (JSON)**. Then in Settings edit the profile Standard: set Focus and Short break to 1 minute. For the checks without a release, download `installer-nsis` from the latest CI run on GitHub (Actions → CI → Artifacts).

| Id | Do this | Expect |
|---|---|---|
| N1 | Run the installer from a normal (not administrator) account | No administrator prompt; Pomodoro is in the Start menu |
| P-F16-01, 02, 05 | Minimise the window | It leaves the taskbar; the icon is next to the clock, maybe behind **^**; the first time a notification says so |
| P-F16-04 | Minimise the window, then start Pomodoro from the Start menu | The hidden window comes back; there is only one icon |
| P-F16-02 | Click **X** | The app closes, its icon is gone |
| P-F16-03 | Left click the icon; minimise again and right click it | The window opens; the menu has Open, Start / Pause, Leap, Quit, and each works |
| P-F17-01, 02 | Drag the icon out of **^**. Point at it, move onto the small window, then away | It opens beside the icon with live time, stays while you are on it, closes after half a second |
| P-F17-03 | Type in another program and click a button in the small window; go on typing | The text still goes to your program |
| P-F17-03 | Do this at 100%, 125% and 150% display scaling, and on a second screen if you have one | The small window is whole and inside the screen |
| P-F18 | Minimise, run a 1-minute block | At 0:30 the balloon slides up for 5 seconds; Delay on it adds 3 minutes |
| P-F18-06 | Windows Settings → Accessibility → Visual effects → Animation effects off; run a block | The balloon appears without sliding |
| P-F3-02, P-F19 | Go on working in another program until the time is up | "Focus finished" slides up and stays; Start next starts the break |
| P-F20-01, 02 | Do not react at first | The sound repeats every 5 seconds and stops when you click |
| P-F20-03 | The same with music playing | The music gets quieter, then exactly as loud as before (compare in the volume mixer) |
| P-F20-04 | Change the music's volume in the volume mixer while the sound repeats | It stays as you set it |
| P-F20-05 | End Pomodoro in Task Manager while the sound repeats; open it again | The music gets its volume back |
| P-F3-03 | Turn on Mute sound, run a block; turn it off again | The small window, no sound |
| P-F18-07, P-F19-05, P-F20-06 | In Settings → Alerts, turn one switch off, run a block, turn it on again; repeat for each | Only that alert is missing |
| P-F21 | Settings → Check for updates | "You have the newest version", or the new one with Download. Before the first release with updates is approved (see RELEASING.md): "Could not check" |
| P-F21 | When a newer version exists: Download, then Restart and update | The app opens again in the new version with your data |
| P-F7-01 | Click Compact window, then click on another app | The compact window stays on top; Full window brings back the old size |
| P-F15-06 | On a computer with version 1.0.0, run the new installer and choose "Do not uninstall" | Your old tasks are presets, the history is there |
| P-F12-04 | When the time is up, click Delay in the message | The same block goes on for 3 minutes |
| P-F5-01 | Close and open the app | Presets, history and settings are there; a new run begins |
| N7 | Set Windows display scaling to 125% and 150% | Nothing is cut off |
| N3, N4 | Close the app, then run the command below | Ready within 2 s; at most 150 MB |

**When you are done:** set the profile Standard back to 25 and 5 minutes. If you exported a backup, **Import backup** brings your own data back.

For the last check, get a copy of this repository (**Code → Download ZIP** on GitHub) and extract it. Open the extracted folder in File Explorer, type `powershell` into the address bar and press Enter. Then run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\measure-windows.ps1
```

For memory you can also look at Task Manager → Processes → Pomodoro (the group, including its WebView2 processes).
