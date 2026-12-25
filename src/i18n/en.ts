const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Every text the user can see. To translate the app, copy this file (for example to pt-BR.ts),
 * translate the values, and select it in index.ts.
 */
export const en = {
  locale: 'en',
  appName: 'Pomodoro',

  block: { focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break' },
  title: (time: string, block: string) => `${time} · ${block}`,

  timer: {
    region: 'Timer',
    timeLeft: 'Time left',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    skip: 'Skip',
    reset: 'Reset',
    cycle: (done: number, total: number) => `${done} of ${total}`,
    cycleLabel: (done: number, total: number) => `${done} of ${total} focus blocks completed in this cycle`,
    workingOn: (task: string) => `Working on: ${task}`,
    noTask: 'No active task',
    compact: 'Compact window',
    exitCompact: 'Full window',
    spaceHint: 'Press Space to start or pause',
  },

  alert: {
    title: (ended: string) => `${ended} finished`,
    body: (next: string, time: string) => `Next: ${next} (${time})`,
    dismiss: 'Dismiss',
  },

  notice: {
    unreadable: (copy: string) =>
      `Your saved data could not be read, so the app started empty. The unreadable data was kept here: ${copy}`,
    unreadableNotMoved:
      'Your saved data could not be read or copied. The app started empty and will not save anything, so that the file is not overwritten.',
    saveFailed: 'Your latest changes could not be saved. Check that the disk is not full.',
    dismiss: 'Dismiss',
  },

  nav: { label: 'Sections', tasks: 'Tasks', history: 'History', settings: 'Settings' },

  tasks: {
    heading: 'Tasks',
    name: 'Task name',
    estimate: 'Estimated blocks',
    optional: 'optional',
    add: 'Add task',
    empty: 'No tasks yet. Add one to see where your focus time goes.',
    doneHeading: (tasks: number) => `Done (${tasks})`,
    progress: (done: number, estimate: number | null) => (estimate === null ? `${done}` : `${done} / ${estimate}`),
    progressLabel: (done: number, estimate: number | null) =>
      estimate === null ? `${count(done, 'focus block', 'focus blocks')} completed` : `${done} of ${estimate} estimated focus blocks completed`,
    activate: (name: string) => `Activate ${name}`,
    deactivate: (name: string) => `Deactivate ${name}`,
    activateShort: 'Activate',
    deactivateShort: 'Deactivate',
    active: 'Active',
    markDone: (name: string) => `Mark ${name} as done`,
    markNotDone: (name: string) => `Mark ${name} as not done`,
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    edit: (name: string) => `Edit ${name}`,
    remove: (name: string) => `Delete ${name}`,
    editHeading: 'Edit task',
    save: 'Save',
    cancel: 'Cancel',
    deleteHeading: 'Delete this task?',
    deleteBody: (name: string) => `“${name}” will be removed from your tasks. Its past focus blocks stay in the history.`,
    deleteConfirm: 'Delete task',
    errors: {
      nameEmpty: 'Enter a task name.',
      nameTooLong: 'Use 200 characters or fewer.',
      estimateOutOfRange: 'Enter a whole number from 1 to 20, or leave it empty.',
    },
  },

  history: {
    today: 'Today',
    week: 'This week',
    total: 'Total',
    day: 'Day',
    blocks: 'Focus blocks',
    minutes: 'Focused minutes',
    chart: 'Last 7 days',
    chartLabel: 'Focused minutes for each of the last 7 days',
    chartBar: (day: string, minutes: string) => `${day}: ${minutes} minutes`,
    list: 'Focus blocks',
    filter: 'Show',
    allTasks: 'All focus blocks',
    noTask: 'No task',
    empty: 'No focus blocks here yet.',
    completed: 'Completed',
    interrupted: 'Interrupted',
    duration: (actual: string, planned: string) => `${actual} of ${planned} min`,
    showMore: 'Show more',
  },

  settings: {
    timerHeading: 'Timer',
    focusMinutes: 'Focus (minutes)',
    shortBreakMinutes: 'Short break (minutes)',
    longBreakMinutes: 'Long break (minutes)',
    longBreakInterval: 'Long break after (focus blocks)',
    range: (min: number, max: number) => `Enter a whole number from ${min} to ${max}. The previous value was kept.`,
    autoStart: 'Start the next block automatically',
    alertsHeading: 'Alerts',
    muted: 'Mute sound',
    appearanceHeading: 'Appearance',
    theme: 'Theme',
    themes: { system: 'Follow system', light: 'Light', dark: 'Dark' },
    dataHeading: 'Your data',
    dataHint: 'Everything stays on this device.',
    exportCsv: 'Export history (CSV)',
    exportBackup: 'Export backup (JSON)',
    importBackup: 'Import backup',
    exported: 'File saved.',
    exportFailed: 'The file could not be saved.',
    importHeading: 'Replace your data?',
    importBody: (tasks: number, blocks: number) =>
      `The backup has ${count(tasks, 'task', 'tasks')} and ${count(blocks, 'focus block', 'focus blocks')}. Importing it replaces your current tasks, history and settings, and resets the timer.`,
    importConfirm: 'Replace my data',
    importDone: 'Backup imported.',
    importErrors: {
      unreadable: 'The file could not be opened. Your data was not changed.',
      notJson: 'This file is not valid JSON. Your data was not changed.',
      notBackup: 'This file is not a Pomodoro backup. Your data was not changed.',
      wrongVersion: 'This backup was made by a different version of Pomodoro and cannot be imported. Your data was not changed.',
      invalidData: 'This backup is damaged or incomplete. Your data was not changed.',
    },
    cancel: 'Cancel',
  },
};

export type Strings = typeof en;
