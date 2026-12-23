# Pomodoro: brief

Version 1.0 · 2026-12-23 · Status: **frozen for evaluation run 1** (changes go in a new version, never mid-run)

## 1. What it is

A small desktop focus timer that uses the Pomodoro technique: work in focused blocks (default 25 minutes), take short breaks (5 minutes), and a longer break (15 minutes) after every 4 focus blocks. Tasks are linked to focus blocks, so the history shows what time went where.

## 2. Who it is for

- One person working at a computer who wants a simple, distraction-free timer.
- The owner and a few friends who will install it and give feedback. They are not technical: installing and using it must need no explanation beyond the README.

## 3. Platforms

- **v1: desktop.** Windows 10/11 (x64) is the main target and must work. macOS and Linux builds are welcome if the chosen stack gives them cheaply.
- **Later: mobile** (Android first, then iOS). Not built in v1, but v1 must not block it: see contract N8.

## 4. Features (v1)

Every feature has contract items in `docs/CONTRACT.md` (ids in brackets). Priorities use MoSCoW.

| # | Feature | Priority | Summary |
|---|---|---|---|
| F1 | Timer | Must | Focus / short break / long break cycle; start, pause, resume, skip, reset; durations configurable |
| F2 | Tasks | Must | Add, edit, delete, reorder, complete tasks; estimated focus blocks; one active task collects completed blocks |
| F3 | Alerts | Must | Sound and desktop notification when a block ends, also when the window is minimised; mute |
| F4 | History & stats | Must | Every focus block saved; today and this-week totals; last-7-days chart; interrupted blocks kept apart |
| F5 | Settings & storage | Must | All data saved on the device; survives restarts; settings for durations, cycle, auto-start, sound, theme |
| F6 | Export & import | Should | Export history and tasks to CSV and JSON; import a JSON backup with validation |
| F7 | Compact mode | Could | A small always-on-top window showing the time left and the current task |

## 5. Constraints

- **Light and easy to install** (contract N1–N4): one small installer, no admin rights, fast start, low memory.
- **Private by design:** no account, no sign-in, no telemetry, no network access needed at all. Data never leaves the device.
- **Works offline,** always.
- **No AI features, no chat assistant, no Telegram integration** in v1.
- **Open source,** MIT licence, public repository. No personal data anywhere in the repo.
- **English UI in v1,** with all user-facing text in one place so a Portuguese (pt-BR) translation can be added later.

## 6. Non-goals (v1)

- Sync between devices, cloud backup, accounts.
- Mobile apps (only "mobile-ready", N8).
- Auto-update (a "check for updates" link to the Releases page is enough).
- Code signing of the installer (the README explains the Windows SmartScreen warning).
- Team features, calendars, integrations with other apps.

## 7. Decisions already made (do not re-open)

| Topic | Decision |
|---|---|
| Default durations | Focus 25 min, short break 5 min, long break 15 min, long break after 4 focus blocks |
| Which day a block counts on | The local calendar day on which the block **started** |
| Week | Monday to Sunday, local time |
| An interrupted block | A focus block reset or skipped before it ends is saved as **interrupted** with its real duration; it never counts as completed |
| Storage | Local files or a local database on the device; the README says where the data lives |
| Licence | MIT |

## 8. Open choices left to the builder

Decide these yourself, record each in `docs/DECISIONS.md` (or an ADR for the stack), and don't ask:
- Technology stack and packaging, within the non-functional budgets (ADR-0001).
- Visual design, layout and app icon, within the UX rules in the contract (N7).
- Exact file formats for export/import, within F6's contract items.
- Keyboard shortcuts beyond the ones the contract names.
