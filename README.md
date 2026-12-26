# Pomodoro

A small focus timer for your computer. Work in blocks of 25 minutes, take short breaks, and see where your time went. It is a beta: it works, but it is still changing.

- **Timer:** focus, short break, long break after every 4 focus blocks. Add a few minutes to a block, or take a quick break in the middle of one.
- **Profiles and presets:** save the block lengths you like, and set up your usual work with one click.
- **History:** today, this week, and a chart of the last 7 days.
- **Out of the way:** on Windows it waits next to the clock and shows a small window shortly before a block ends and when the time is up.
- **Private:** no account. Your data stays on your computer. The app uses the internet only to look for updates, and only if you want it to.

![The timer](docs/screenshots/timer.png)

![Presets](docs/screenshots/tasks.png)

![History with a chart of the last 7 days](docs/screenshots/history.png)

## Install on Windows 10 or 11

1. Open the [Releases page](https://github.com/willangeloo/pomodoro/releases/latest).
2. Under **Assets**, click the file that ends in `-setup.exe`.
3. Open the downloaded file.
4. Windows may show a blue window that says **"Windows protected your PC"**. This appears because the app has no paid certificate, not because something is wrong. Click **More info**, then **Run anyway**.
5. Click through the installer. It does not need an administrator password.
6. Open **Pomodoro** from the Start menu. It shows 25:00 and a **Start** button.

If your browser warns about the file in step 2, choose to keep it. Only do this with a file from the page above.

On some older Windows 10 computers, the installer first downloads Microsoft WebView2, a free Windows component, so it needs internet that one time.

### If Windows blocks the app and there is no "Run anyway"

Some Windows 11 computers show **"Smart App Control blocked an app that may be unsafe"**, with only the buttons **Okay** and **Get apps from the Store**. Smart App Control blocks apps that have no paid certificate, and Pomodoro has none. Downloading it again does not help, and [Windows has no exception for a single app](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003).

Pomodoro cannot be installed on that computer for now. Please use it on another one. We do not recommend turning Smart App Control off: it protects the whole computer, and on some versions of Windows it cannot be turned on again without reinstalling.

On a work or school computer, the organisation may also block new apps. Ask the IT department.

### Updating

**From version 0.3.0 on Windows:** open **Settings → Updates** and click **Check for updates**, then **Download**. The timer goes on meanwhile. When the new version is ready, click **Restart and update**: the app closes, installs it and opens again with your data. If you close the app before that, download it again next time. With **Check when the app opens**, the app looks once a day by itself; this is off until you turn it on.

GitHub sees your internet address when the app looks for updates, as with any download. No data about you or your timer is sent.

- If Pomodoro does not open again after an update, open it from the Start menu.
- If something goes wrong, install the newest version by hand as below. Your data stays.
- "Could not check" right after a new release means that its files are not ready yet. Try again later.

**By hand (always from version 0.2.0 or older, and on macOS and Linux):** close Pomodoro with **X**, or **Quit** in the menu of its icon next to the clock. Then download and run the newest installer from the [Releases page](https://github.com/willangeloo/pomodoro/releases/latest). Your data is kept.

**From version 1.0.0:** the installer says that a newer version is already installed, because the numbers now start below 1.0.0. Choose **Do not uninstall**, click **Next**, and finish the installer as usual. Your tasks become presets; the [changelog](CHANGELOG.md) says what else changes.

<details>
<summary>macOS and Linux</summary>

These builds are made automatically but have not been tested by a person.

- **macOS (Apple silicon):** open the `.dmg` and drag Pomodoro to Applications. The first time, macOS blocks it: go to System Settings → Privacy & Security and choose **Open Anyway**.
- **Debian/Ubuntu:** in the folder with the downloaded file, run `sudo apt install ./Pomodoro_*.deb`

</details>

## How to use it

1. Click **Start**, or press **Space**. That is all you need for a normal 25-minute focus block.
2. When the time is up, a sound repeats until you react, for at most 2 minutes, and a small window (Windows) or a notification (macOS, Linux) tells you. Click **Start next**, or **Start** in the app.

**On the Timer page:**

- **Short start:** tick it before you begin. The run starts with a block as short as your short break, to warm up, and goes straight on into focus.
- **Delay** adds 3 minutes to the block you are in. You can press it again; a block can last 3 hours at most. When the time is already up, use **Delay** in the message that says the block has finished. With automatic start, it works there for one minute.
- **Quick break** stops a focus block for 3 minutes. Then click **Resume**, and the block goes on where it was.
- **Leap** ends the block and starts the next one at once. **Reset** sets the block back to its full length and waits for **Start**. If you had added time and the normal length was already over, the block counts and the break is next.
- **Run 1 · 2 / 4** means that 2 of the 4 focus blocks of the first run are done. After the last one, run 2 begins by itself. **New run** goes back to the beginning.
- **Compact window** gives you a small timer that stays on top of other windows. **Full window** brings the rest back.

**On the Tasks page,** make presets for work you do often: a name, a number of focus blocks and a timer profile. Click a preset to load it on the timer. **No preset** on the Timer page removes it again.

**In Settings,** add timer profiles with other lengths, and choose how long Delay and Quick break are (3, 4 or 5 minutes), automatic start, the alerts, and the light or dark theme.

**Next to the clock (Windows):**

<img src="docs/screenshots/small-window.png" width="340" alt="The small window with the time left and the buttons Pause, Delay, Quick break and Leap">

- **Minimise** hides Pomodoro behind its icon next to the clock, and the timer goes on. Click the icon to open the window again. **X** closes the app.
- Windows often puts new icons behind the **^** arrow. Drag the Pomodoro icon from there to the taskbar to see it all the time.
- **Point at the icon** to see the time left and to pause, delay, take a quick break or leap. A right click shows a menu.
- **Shortly before a block ends** (at 5% of its length) a small window slides up at the bottom right for some seconds, if you are not in the app. Move the pointer onto it to keep it.
- **When the time is up,** the small window stays until you choose. It never takes the keyboard away from your program. It may not show over full-screen games, and it is not kept in Windows' list of notifications.
- **Other apps get quieter** while the sound plays and then return to their own volume.

You can turn each of these alerts off in Settings. **Mute sound** turns off the sound completely.

Good to know:

- A focus block you cut short is kept in the history as "Interrupted" and is not counted in your totals. So is a block that was running when you closed the app. Once a block has reached its normal length it counts, even if you cut the added time short.
- Opening the app always begins a new run.
- **Space** starts and pauses, except while you type. To press a button with the keyboard, move to it with **Tab** and press **Enter**.
- No notifications on macOS or Linux? Check your system's settings. On Windows, the app uses a notification only to say where it hides, and if its small window cannot be shown: check Windows Settings → System → Notifications, and that Do not disturb is off. The sound and the message inside the app work anyway.

## Where your data is

Everything is in one file, `data.json`:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\app.pomodoro.desktop` |
| macOS | `~/Library/Application Support/app.pomodoro.desktop` |
| Linux | `~/.local/share/app.pomodoro.desktop` |

On Windows, paste the folder into the address bar of File Explorer to open it.

**To back up,** go to Settings → **Export backup (JSON)** and keep the file somewhere safe. **Import backup** brings it back, also on another computer; it replaces what is in the app. You can also close the app and copy `data.json`.

If the data file is ever damaged, the app keeps it as `data.unreadable-….json` in the same folder, starts empty and tells you.

When you update from version 1.0.0, the app keeps a copy of your old data as `data.v1-….json`, with the date and time (UTC) in the name.

**Export history (CSV)** makes a file for Excel or another spreadsheet.

## Uninstall

Windows Settings → Apps → Installed apps → Pomodoro → **Uninstall**. To remove your data too, tick **Delete the application data** in the uninstaller, or delete the folder above.

## Feedback

Tell us what works and what doesn't: [open a feedback issue](https://github.com/willangeloo/pomodoro/issues/new?template=feedback.md).

## Build from source

You need [Node.js](https://nodejs.org) 22.12 or later, [Rust](https://rustup.rs) 1.94 or later, and the [Tauri system packages](https://v2.tauri.app/start/prerequisites/).

```bash
npm ci
npm run tauri build     # installer in src-tauri/target/release/bundle
npm run tauri dev       # desktop app, reloads while you edit
```

The interface also runs in a browser without Rust. There it keeps its data in the browser's local storage.

```bash
npm run dev             # http://localhost:5173
```

Checks:

```bash
npm run lint && npm run typecheck && npm test
npm run test:e2e        # needs Google Chrome; set CHROME_PATH if it is not found
cargo test --manifest-path src-tauri/Cargo.toml
```

To release, set the same version in `package.json` and `src-tauri/Cargo.toml`, update `CHANGELOG.md` and create the release on GitHub. The steps, and how updates are signed, are in [docs/RELEASING.md](docs/RELEASING.md).

How the code is organised: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The app was built by an AI coding agent from [a brief](docs/BRIEF.md) and [a contract](docs/CONTRACT-2.md).

## Licence

MIT, see [LICENSE](LICENSE).
