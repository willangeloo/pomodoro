# Pomodoro

A small focus timer for your computer. Work in blocks of 25 minutes, take short breaks, and see where your time went.

- **Timer:** focus, short break, long break after every 4 focus blocks. You can change all the lengths.
- **Tasks:** plan your tasks, estimate them in focus blocks, and see the blocks add up.
- **History:** today, this week, and a chart of the last 7 days.
- **Private:** no account, no internet needed. Your data stays on your computer.

![The timer with a task list](docs/screenshots/tasks.png)

![History with a chart of the last 7 days](docs/screenshots/history.png)

## Install on Windows 10 or 11

1. Open the [Releases page](https://github.com/willangeloo/pomodoro/releases/latest).
2. Under **Assets**, click the file that ends in `-setup.exe`.
3. Open the downloaded file.
4. Windows may show a blue window that says **"Windows protected your PC"**. This appears because the app has no paid certificate, not because something is wrong. Click **More info**, then **Run anyway**.
5. Click through the installer. It does not need an administrator password.

Pomodoro is now in your Start menu.

On some older Windows 10 computers, the installer first downloads Microsoft WebView2, a free Windows component, so it needs internet that one time. The app itself never uses the internet.

### If Windows blocks the app and there is no "Run anyway"

Some Windows 11 computers show **"Smart App Control blocked an app that may be unsafe"**, with only the buttons **Okay** and **Get apps from the Store**. Smart App Control blocks apps that have no paid certificate, and Pomodoro has none. Downloading it again does not help, and [Windows has no exception for a single app](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003).

Pomodoro cannot be installed on that computer for now. Please use it on another one. We do not recommend turning Smart App Control off: it protects the whole computer, and on some versions of Windows it cannot be turned on again without reinstalling.

On a work or school computer, the organisation may also block new apps. Ask the IT department.

### Updating

**To update,** download and run the newest installer from the same page. Your data is kept.

<details>
<summary>macOS and Linux</summary>

These builds are made automatically but have not been tested by a person.

- **macOS (Apple silicon):** open the `.dmg` and drag Pomodoro to Applications. The first time, macOS blocks it: go to System Settings → Privacy & Security and choose **Open Anyway**.
- **Debian/Ubuntu:** `sudo apt install ./Pomodoro_*.deb`

</details>

## How to use it

1. Type a task and click **Add task**. The estimate is optional.
2. Click **Activate** on the task you want to work on.
3. Click **Start**, or press **Space**.
4. When the time is up you hear a sound and get a notification. Click **Start** for the next block.

Good to know:

- **Skip** ends the block and goes to the next one. **Reset** starts the block over. A focus block you cut short is kept in the history as "Interrupted" and is not counted in your totals. So is a block that was running when you closed the app.
- **Compact window** gives you a small timer that stays on top of other windows.
- **Space** starts and pauses, except while you type. To press a button with the keyboard, move to it with **Tab** and press **Enter**.
- **Settings** has the block lengths, automatic start, mute, and the light or dark theme.
- No notifications? Check Windows Settings → System → Notifications, and that Do not disturb is off. The sound and the message inside the app work anyway.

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

To release, set the same version in `package.json` and `src-tauri/Cargo.toml`, update `CHANGELOG.md`, and push a tag such as `v1.0.0`, or create the release with that tag on GitHub. GitHub Actions then builds the installers and adds them to the release, which takes about 15 to 20 minutes. Until then the release has no `-setup.exe`.

How the code is organised: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The app was built by an AI coding agent from [a brief](docs/BRIEF.md) and [a contract](docs/CONTRACT.md).

## Licence

MIT, see [LICENSE](LICENSE).
