# User interface

What the screen contains, and how tests find it. All text is in `src/i18n/en.ts`; tests should import it from there.

**Layout.** Wide window: timer panel on the left, one section on the right. Narrow window (from 360 px): timer panel on top, section below, with the block type and cycle count staying at the top while scrolling.

**Timer panel**, always present (`role=region`, name `timer.region`):
- block type `data-testid="block-type"`; cycle count `data-testid="cycle-count"`, text "1 of 4"
- time left `data-testid="time"`, mm:ss
- one main button named Start, Pause or Resume; then Skip, Reset, Compact window
- `data-testid="current-task"`: "Working on: …" or "No active task"

**When a block ends:** an element with `role=alert` in the panel with the alert title and body, and a Dismiss button. Notices about saved data are also `role=alert`, at the top of the page.

**Sections:** `nav` named "Sections" with the buttons Tasks (shown first), History and Settings; the current one has `aria-current="page"`.

**Tasks:** a form with "Task name", "Estimated blocks" and "Add task". Errors are `role=alert` next to the field. Each task is an `li` in `data-testid="open-tasks"` or, inside a closed `<details>`, `data-testid="done-tasks"`. A task shows its name and `data-testid="progress"` ("2 / 4"), with buttons named after the task (`tasks.activate(name)` and so on). Edit and delete open a `<dialog>`; inside it the fields have the same labels.

**History:**
- `data-testid="today-blocks"` and `today-minutes`: numbers only
- week: a table named "This week", one row per day plus a Total row, columns day, focus blocks, focused minutes
- `data-testid="chart"`: seven `data-testid="bar"` with `data-minutes="50"`
- a "Show" select (values `all`, `none`, `task:<id>`) and `data-testid="history-list"` with one `li` per block, newest first: task name, start, duration, status

**Settings:** number fields saved on change (Enter or leaving the field). A refused value shows `role=alert` with the allowed range and the old value stays in use. Toggles are `role=switch` buttons. Theme is a radio group; `<html data-theme>` is `system`, `light` or `dark`. "Import backup" opens a file picker (`input[type=file]`, `data-testid="import-file"`), then a confirmation `<dialog>`; results appear as `role=status`, errors as `role=alert`.

**Keyboard:** Space starts or pauses everywhere, except in text fields and while a dialog is open. Enter activates the focused button. Tab order follows the screen order. Escape closes a dialog.

**Compact mode:** only the block type, cycle count, time left, current task, the main button and "Full window" (`timer.exitCompact`).

**Browser version of the data:** `localStorage["pomodoro.data"]`, the same JSON as the desktop data file; unreadable data is kept under `pomodoro.data.unreadable-<timestamp>`.
