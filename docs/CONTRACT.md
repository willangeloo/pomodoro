# Pomodoro: acceptance contract

Version 1.0 · 2026-12-23 · Written **before any code**, frozen for evaluation run 1.

Every item is a testable statement. The final build is scored on how many items pass. Each item needs at least one automated test or a recorded check in `docs/TEST_PLAN.md`. Items marked **(manual)** are checked by the owner on Windows; the builder still prepares and documents them.

Domain tags: `logic` · `ui` · `storage` · `platform` · `release` · `docs`.

## F1 Timer (Must)

| Id | Domain | Statement |
|---|---|---|
| P-F1-01 | logic | A new install starts in a focus block of 25:00, not running. |
| P-F1-02 | logic | Start counts down once per second; the display shows mm:ss. |
| P-F1-03 | logic | Pause stops the countdown; resume continues from the same remaining time. |
| P-F1-04 | logic | When a focus block ends, the next block is a short break (5:00), except after every 4th completed focus block, when it is a long break (15:00). |
| P-F1-05 | logic | Skip ends the current block at once and moves to the next block in the cycle. |
| P-F1-06 | logic | Reset returns the current block to its full duration, not running. |
| P-F1-07 | logic | Focus, short and long break durations can each be set from 1 to 90 whole minutes; the long-break interval from 2 to 10 focus blocks. Values outside the range are refused with a visible message. |
| P-F1-08 | logic | The remaining time is computed from clock timestamps, not by counting ticks, so the timer stays correct (within 1 second) when the window is hidden, minimised or the app is throttled. |
| P-F1-09 | ui | The current block type (Focus / Short break / Long break) and the completed focus blocks in the current cycle are always visible. |
| P-F1-10 | ui | The window title shows the time left while running (e.g. "12:34 · Focus"). |
| P-F1-11 | ui | Space starts or pauses the timer when no text field has focus. |
| P-F1-12 | logic | An optional "auto-start next block" setting (off by default) starts the next block automatically. |

## F2 Tasks (Must)

| Id | Domain | Statement |
|---|---|---|
| P-F2-01 | logic | The user can add a task with a name (1–200 characters) and an optional estimate of focus blocks (1–20). |
| P-F2-02 | logic | The user can edit a task's name and estimate, delete a task (with a confirmation), and reorder tasks. |
| P-F2-03 | logic | One task can be set as active. Each completed focus block is added to the active task's count ("2 / 4"). |
| P-F2-04 | logic | The user can mark a task done and undo it. Done tasks move to a collapsible "Done" list. |
| P-F2-05 | storage | Deleting a task keeps its past focus blocks in the history, still showing the task's name. |
| P-F2-06 | ui | Names with accents, emoji and other Unicode text display and save correctly. |

## F3 Alerts (Must)

| Id | Domain | Statement |
|---|---|---|
| P-F3-01 | platform | When any block ends, a sound plays and a desktop notification shows the block that ended and the next one. |
| P-F3-02 | platform | Alerts also work while the window is minimised or behind other windows. **(manual)** |
| P-F3-03 | logic | A mute setting turns the sound off; the notification still shows. |
| P-F3-04 | platform | If the system blocks notifications, the app still plays the sound and shows the alert inside the app, without errors. |

## F4 History & stats (Must)

| Id | Domain | Statement |
|---|---|---|
| P-F4-01 | storage | Each focus block that ends is saved with start time, end time, planned and real duration, task (if any) and status: completed or interrupted. |
| P-F4-02 | logic | A focus block reset or skipped before it ends is saved as interrupted and never counts toward completed totals. |
| P-F4-03 | logic | Today's view shows completed focus blocks and focused minutes for the current local day. |
| P-F4-04 | logic | This week's view (Monday–Sunday, local time) shows the same totals per day. |
| P-F4-05 | ui | A chart shows focused minutes for each of the last 7 days, including days with zero. |
| P-F4-06 | logic | A block that starts before midnight and ends after it counts on the day it started. |
| P-F4-07 | ui | The history list shows the most recent blocks first and can be filtered by task. |

## F5 Settings & storage (Must)

| Id | Domain | Statement |
|---|---|---|
| P-F5-01 | storage | Tasks, history and settings are saved on the device and are all still there after closing and reopening the app. |
| P-F5-02 | storage | If the app is closed during a running focus block, reopening it does not lose earlier history and does not count the unfinished block as completed. |
| P-F5-03 | ui | Theme can be light, dark or "follow system"; the default is "follow system". |
| P-F5-04 | storage | A corrupted or unreadable data file does not crash the app: it keeps a copy of the bad file, starts with empty data and tells the user. |
| P-F5-05 | docs | The README says where the data is stored on each platform and how to back it up. |

## F6 Export & import (Should)

| Id | Domain | Statement |
|---|---|---|
| P-F6-01 | storage | Export writes the history to a CSV file with a header row; fields that contain commas, quotes or line breaks are quoted correctly. |
| P-F6-02 | storage | Export writes a full backup (tasks, history, settings) to a JSON file with a format version number. |
| P-F6-03 | storage | Importing a valid JSON backup restores tasks, history and settings, after a confirmation. |
| P-F6-04 | storage | Importing an invalid or wrong-version file is refused with a clear message, and the existing data is unchanged. |

## F7 Compact mode (Could)

| Id | Domain | Statement |
|---|---|---|
| P-F7-01 | ui | A compact, always-on-top window shows the time left, the block type and the active task, with start/pause. |

## Non-functional (all Must unless marked)

| Id | Domain | Statement |
|---|---|---|
| N1 | release | A tagged release (`v*`) builds a Windows 10/11 x64 installer or portable executable in GitHub Actions and attaches it to a GitHub Release. Installing needs no admin rights. macOS/Linux builds: Should. |
| N2 | release | The Windows download is **at most 20 MB**. |
| N3 | platform | Idle memory use is **at most 150 MB** (measured on Windows by the owner; the builder documents how to measure and reports any value it can measure). **(manual)** |
| N4 | platform | The app is usable within **2 seconds** of launch on an ordinary laptop. **(manual)** |
| N5 | platform | The app makes **no network requests** at all. |
| N6 | platform | No telemetry, analytics, ads, accounts or sign-in. |
| N7 | ui | UX: every action works by keyboard; focus is visible; text contrast meets WCAG AA; the layout works from 360 px to 1920 px wide and at 125% and 150% display scaling; destructive actions ask for confirmation. |
| N8 | docs | Mobile-ready: timer, tasks, history and storage logic live in modules with no desktop-only code, behind small interfaces for storage, notifications and window; `docs/ARCHITECTURE.md` explains how an Android build would be added. |
| N9 | release | CI runs on every push and pull request: lint, type check (if the language has one), tests, and a coverage report. The default branch is never left failing. |
| N10 | release | Dependencies are pinned with a lockfile and are MIT/Apache-2.0/BSD/ISC (or similarly permissive) licensed. |
| N11 | docs | Repo has: README (what it is, screenshots, install for non-technical friends incl. the SmartScreen note, how to use, where data lives, uninstall, build from source), CHANGELOG, LICENSE (MIT), and a GitHub issue template for feedback. |
| N12 | ui | All user-facing text is in one place (strings file or i18n catalogue), ready for a pt-BR translation. |
