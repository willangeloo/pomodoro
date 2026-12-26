# Decisions log

Every choice the builder makes that the brief and contract don't settle. Newest last. The stack choice is an ADR in `docs/adr/`.

| # | Date (UTC) | Topic | Options considered | Chosen | Why | How to change later |
|---|---|---|---|---|---|---|
| 1 | 2026-12-23 | Stack | see ADR-0001 | Tauri 2 + TypeScript + Preact | budgets N1–N4, N8 | new ADR |
| 2 | 2026-12-23 | When the brief and contract differ on CSV | CSV for history only / history and tasks | CSV for history (with task name); JSON holds everything | contract P-F6-01/02 outranks brief F6 | add a tasks CSV in `core/csv.ts` |
| 3 | 2026-12-23 | Skip or reset of a block that was never started | record / ignore | nothing is recorded | no block ran, so there is nothing to interrupt | `core/timer.ts` |
| 4 | 2026-12-23 | Does a skipped focus block count in the cycle? | yes / no | no; the next block is a short break | contract: long break after every 4th *completed* block | `core/timer.ts` |
| 5 | 2026-12-23 | When does the cycle count go back to 0? | when the long break starts / ends | when the long break ends or is skipped | the user sees 4 of 4 during the long break | `core/timer.ts` |
| 6 | 2026-12-23 | Alerts on Skip | alert / silent | silent | the user is present and caused it | `core/app.ts` |
| 7 | 2026-12-23 | Auto-start and Skip | always / never / only if the skipped block was running | only if it was running | skipping an idle block should not start the clock unexpectedly | `core/app.ts` |
| 8 | 2026-12-23 | Confirmation for Skip and Reset | ask / do not ask | do not ask | Skip: P-F1-05 says "at once". Skip and Reset: nothing is deleted, the partial block is saved as interrupted | `ui/` |
| 9 | 2026-12-23 | Changing a duration during a block | apply now / to the next block | an idle block updates at once; a started block keeps its length | a running countdown should not jump | `core/timer.ts` |
| 10 | 2026-12-23 | App closed during a focus block | drop it / save as interrupted / resume | saved as interrupted with the time last known (saved at least every 30 s); the block starts again at full length | keeps history honest (brief §7), never counts as completed | `core/timer.ts` `recover` |
| 11 | 2026-12-23 | Which task gets the block | active at start / at end | active when the block ends | matches "each completed focus block is added to the active task's count" | `core/app.ts` |
| 12 | 2026-12-23 | Renaming a task | history keeps old name / follows | history follows the rename; after deletion the last name stays | one name per task when filtering | `core/tasks.ts` |
| 13 | 2026-12-23 | Space key on a focused button | native click / start-pause | start-pause everywhere except text fields and open dialogs; Enter activates buttons | literal reading of P-F1-11; every action still works with Enter | `ui/` |
| 14 | 2026-12-23 | Compact mode | second window / same window resized | same window, smaller and always on top | less memory, no state to sync | `WindowPort.setCompact` |
| 15 | 2026-12-23 | "Check for updates" link | in the app / README only | README only | not a contract item; the brief lists auto-update as a non-goal | add the opener plugin |
| 16 | 2026-12-23 | Focused minutes in totals | completed only / include interrupted | completed only | P-F4-02: interrupted never counts toward totals | `core/stats.ts` |
| 17 | 2026-12-23 | Importing a backup | merge / replace | replaces all data and resets the timer, after a confirmation that says so | "restores" in P-F6-03 | `core/app.ts` |
| 18 | 2026-12-23 | CSV time format | ISO 8601 with offset / plain local time | local `YYYY-MM-DD HH:MM:SS`, with a byte order mark | opens correctly in Excel, accents included; the JSON backup has exact timestamps | `core/csv.ts` |
| 19 | 2026-12-23 | Spreadsheet formulas in task names (`=…`) | escape / leave | left as typed | the names are the user's own, and escaping would change them | `core/csv.ts` |
| 20 | 2026-12-23 | In-app alert | only when notifications fail / always | always | Windows does not tell the app when it hides a notification, so only an alert that is always shown meets P-F3-04 | `ui/TimerPanel.tsx` |
| 21 | 2026-12-23 | Damaged file that cannot be moved | overwrite / stop saving | the app works but does not save, and says so | never destroy the only copy | `core/app.ts` |
| 22 | 2026-12-23 | Identifier and data folder | with the owner's name / neutral | `app.pomodoro.desktop` | nothing about the owner in the app; it must not change later, because it is the data folder | `tauri.conf.json` |
| 23 | 2026-12-23 | macOS and Linux builds | none / best effort | a `.dmg` (Apple silicon) and a `.deb` at release; a failure there does not stop the release | N1 "Should"; cheap with Tauri | `release.yml` |
| 24 | 2026-12-23 | Double clicks on Start, Skip and Add task | each click acts / second click ignored | second click of a double click ignored | many people double-click everything; it would start and pause at once, or skip two blocks | `ui/TimerPanel.tsx`, `ui/TaskForm.tsx` |
| 25 | 2026-12-23 | System clock moved back during a block | wait for the clock / keep counted time | time already counted is kept and the block goes on | the block would otherwise stand still | `core/timer.ts` `followClock` |
| 26 | 2026-12-23 | MPL-2.0 crates required by Tauri | change stack / accept and list | accepted, listed as exceptions in the licence check; N10 is reported as partial | unmodified use puts no condition on this app, but MPL is weak copyleft, not permissive | new ADR |
| 27 | 2026-12-23 | Windows checks in CI | owner only / also on the Windows runner | also in CI: size, start time, memory, and a block that ends while minimised | real evidence for items that cannot run on Linux; the owner still does the manual checks | `build.yml`, `scripts/*.ps1` |
| 28 | 2026-12-26 | Skip becomes Leap (replaces 6 in part, 7 and 24 in name) | wait for Start / start at once | starts the next block at once, silently | owner's decision, P-F14 | `core/timer.ts` `leap` |
| 29 | 2026-12-26 | Reopening the app (replaces 10 in part) | same block again / fresh start | fresh start: run 1, no progress; the block in progress is saved as interrupted, or as completed when only added time was left | owner's decision, P-F11, P-F12-06 | `core/timer.ts` `recover` |
| 30 | 2026-12-26 | Minutes in totals (adds to 16) | focus blocks only / also short starts | a finished short start adds minutes, not a block | specification P-F11-09 | `core/stats.ts` |
| 31 | 2026-12-26 | Names in saved records | rename `taskId` and `taskName` / keep | kept, though they now hold the preset | no gain for the user, and the CSV column keeps its name | `core/types.ts` |
| 32 | 2026-12-26 | Short start checkbox | real checkbox / button with that role | button: Enter or a click ticks it, Space starts the timer | P-F1-11: Space must start the timer right after the box was clicked | `ui/TimerPanel.tsx` |
| 33 | 2026-12-26 | Upgrade check in CI | by hand / build 1.0.0 from its commit | built from commit `01e46d8` on every run | the release was deleted, and the tag may be too | `build.yml` |
| 34 | 2026-12-26 | Marking betas on GitHub | pre-release / normal release named "(beta)" | normal release | the installation guide links to the latest release, which skips pre-releases | `release.yml` |
| 35 | 2026-12-26 | Leap in the instant after the time ran out (P-F14-03) | silent / normal end | the block ended by itself, so its sound and notification come; then the next block starts | less than a quarter of a second, and the block really was over | `core/app.ts` `leap` |
| 36 | 2026-12-26 | Planned blocks lowered and raised again during one break (P-F11-10) | run 2 / same run goes on | the count that is shown goes on: 5 done, lowered to 3 gives 3 / 3, raised to 6 gives 3 / 6 | what you see is what counts, no hidden state | `core/timer.ts` `applyRules` |
| 37 | 2026-12-26 | Updating from inside the app (replaces the brief's non-goal "Auto-update", and N5 from v0.3.0 on) | link only / update button / automatic check | button in Settings; the check at opening is a switch, off by default | owner's decision; nothing goes over the internet unless the user asks for it | specification section 16a |
| 38 | 2026-12-26 | Repeating the sound on macOS and Linux | Windows only / every system | every system; only the tray, the small window, lowering volumes and updates are for Windows | the specification limits only those, and it needs no system function | `core/alarm.ts` |
| 39 | 2026-12-26 | When the small window is created | with the app / when first needed | when first needed, then kept hidden | saves memory for those who never need it (specification section 19) | `popup.rs` `window` |
| 40 | 2026-12-26 | Pointer on the tray icon | Tauri's Enter and Leave events / watching the pointer after Enter | watched every 50 ms until it leaves | Leave does not come when the pointer passes so fast that Windows reports it once, and the mini-player would stay | `tray.rs` |
| 41 | 2026-12-26 | A program that was closed while its volume was lowered | forget / remember | remembered in `volumes.json`; looked for every 30 seconds until it plays again | Windows would start it again with 30% | `volume.rs` |
| 42 | 2026-12-26 | Secure connection for updates | rustls / Windows' own | Windows' own (`native-tls`) | smaller, and it trusts what the computer trusts, for example behind a company proxy | `Cargo.toml` |
| 43 | 2026-12-26 | Signing tool in the release | from `npm ci` / Tauri's tool alone, pinned by hash | alone, pinned by hash | the job with the key must not run code of the project or its packages; when Tauri is updated, change version and hashes in `release.yml` too | `release.yml` |
| 44 | 2026-12-26 | "Time's up" when Pomodoro comes to the front | stays / closes | closes; the alert inside the app stays | the app itself now says the same | `core/app.ts` `handle` |
| 45 | 2026-12-26 | Real update test | by hand after a release / in CI | in CI with a throwaway key and a local server | the refusals cannot be tried with real releases | `update-test.yml` |
| 46 | 2026-12-26 | "If it does not open again" on the pages other than Settings | the whole text in the line / a button to Settings | the button **Show** next to **Restart and update** | the text is long and would push the timer down | `ui/UpdatesSection.tsx` `UpdateLine` |
