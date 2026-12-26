# Architecture

```
src/core/       all app logic: timer, profiles, presets, statistics, saving, backup. No browser, no desktop, no packages.
src/i18n/       every text the user sees
src/ui/         Preact components; read the state, call methods of App
src/platform/   the device: tauri.ts (desktop), web.ts (browser), sound, ticker
src/main.tsx    puts them together
src-tauri/      Rust shell: window, data file, notifications, save dialog
```

## How it works

`App` (`src/core/app.ts`) holds one immutable state object. Each action replaces the state, tells the listeners and saves. The UI draws the state again after each change.

**Time.** The timer stores when it was started and how much had run before; the time left is always calculated from the clock (`src/core/timer.ts`). A tick only means "look at the clock", so late or missed ticks do no harm. Ticks come from a Web Worker, because browsers slow down timers in hidden pages.

**Saving.** All data is one JSON document with a `version`. The shell writes it to a temporary file and renames it. While a block runs, the time is saved every 30 seconds, so that a block cut off by closing the app can be recorded as interrupted. Data read from any file goes through `src/core/validate.ts`; data of version 1.0.0 goes through `src/core/version1.ts`, which converts it, after a copy of the file was made.

**Rules.** `src/core/timer.ts` is a set of pure functions: they take a block and the rules (profile, planned blocks, quick break length) and return the next block. `App` decides when to call them. During a quick break the stopped focus block is kept inside the timer (`waitingFocus`). To delay a block that has just ended, `App` remembers the block as it was, in memory only.

**Boundaries.** The core reaches the device only through the interfaces in `src/core/ports.ts`:

| Interface | Desktop | Browser |
|---|---|---|
| `StoragePort` | `data.json` through Rust | `localStorage` |
| `NotifierPort` | Tauri notification plugin | Web Notifications |
| `SoundPort` | Web Audio | Web Audio |
| `WindowPort` (title, compact) | Tauri window | page title |
| `FilePort` (save a file) | Tauri save dialog | download |

Two checks in CI protect this: `tsconfig.core.json` compiles `src/core` without browser types, and ESLint refuses imports from outside `src/core` and `src/i18n`.

**Network.** The app has none: no HTTP client in the code, and the content security policy in `src-tauri/tauri.conf.json` blocks all other hosts. The page can call only the commands listed in `src-tauri/src/lib.rs`.

## Adding Android

Tauri builds the same project for Android, so the core, the UI and the Rust shell are reused. The layout already works from 360 px.

1. Install Android Studio and the Rust Android targets, then run `npm run tauri android init`.
2. The Rust code is written to compile for mobile, but this has not been tried yet: `run()` is the mobile entry point, and the window handling (`src-tauri/src/window.rs`) and the single-instance plugin are desktop-only. `StoragePort` needs no change, because `app_data_dir` is the app's private folder there.
3. Write `src/platform/android.ts`:
   - **Notifications.** Android stops apps in the background, so a notification must be *scheduled* when a block starts and cancelled on pause, Leap or reset. The Tauri notification plugin supports scheduling. This needs one addition to `NotifierPort` (`schedule(at, title, body)` and `cancel()`), called where `App` starts and stops the timer. Ask for the notification permission at the first start.
   - **Window.** `setCompact` does nothing; hide the button.
   - **Files.** The save dialog returns a `content://` address there, so `save_text_file` must write through `tauri-plugin-fs`.
4. When the app comes back to the front, `visibilitychange` already triggers a tick, which ends a block whose time has passed.
5. Add an Android job to `.github/workflows/build.yml`.

iOS follows the same steps with `tauri ios init`.

## Adding a language

Copy `src/i18n/en.ts` to, for example, `pt-BR.ts`, translate the values, set `locale`, and choose it in `src/i18n/index.ts`. TypeScript reports missing texts. Dates and numbers follow `locale`.
