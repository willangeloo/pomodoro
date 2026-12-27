const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Every text the user can see. To translate the app, copy this file (for example to pt-BR.ts),
 * translate the values, and select it in index.ts.
 */
export const en = {
  locale: 'en',
  appName: 'Pomodoro',

  block: {
    focus: 'Focus',
    shortStart: 'Short start',
    shortBreak: 'Short break',
    longBreak: 'Long break',
    quickBreak: 'Quick break',
  },
  title: (time: string, block: string) => `${time} · ${block}`,

  timer: {
    region: 'Timer',
    timeLeft: 'Time left',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    leap: 'Leap',
    leapHint: 'Jump to the next block',
    delay: (minutes: number) => `Delay +${minutes} min`,
    quickBreak: 'Quick break',
    reset: 'Reset',
    newRun: 'New run',
    shortStart: 'Short start',
    shortStartHint: (minutes: number) => `Begin with ${minutes} min to warm up, then go straight into focus`,
    profile: 'Profile',
    profileDetails: (focus: number, shortBreak: number, longBreak: number) =>
      `Focus ${focus} · Short break ${shortBreak} · Long break ${longBreak} min`,
    run: (run: number, done: number, planned: number) => `Run ${run} · ${done} / ${planned}`,
    runLabel: (run: number, done: number, planned: number) => `Run ${run}: ${done} of ${planned} focus blocks completed`,
    towardsLongBreak: (done: number, total: number) => `${done} of ${total} focus blocks towards the long break`,
    noPresetLoaded: 'No preset loaded',
    noPreset: 'No preset',
    compact: 'Compact window',
    exitCompact: 'Full window',
    spaceHint: 'Press Space to start or pause',
  },

  alert: {
    title: (ended: string) => `${ended} finished`,
    body: (next: string, time: string) => `Next: ${next} (${time})`,
    dismiss: 'Dismiss',
    startNext: 'Start next',
    close: 'Close',
  },

  tray: {
    hintTitle: 'Pomodoro is next to the clock',
    hintBody: 'The timer goes on. Click the icon to open the window again. If you do not see it, look behind the ^ arrow.',
  },

  endBlock: {
    heading: 'End the current block?',
    body: 'A fresh start ends the block in progress. A focus block that is not finished is saved as interrupted.',
    confirm: 'End block',
    cancel: 'Cancel',
  },

  notice: {
    unreadable: (copy: string) =>
      `Your saved data could not be read, so the app started empty. The unreadable data was kept here: ${copy}`,
    unreadableNotMoved:
      'Your saved data could not be read or copied. The app started empty and will not save anything, so that the file is not overwritten.',
    copyFailed:
      'Your data from the previous version could not be copied to a safe place. You can use the app, but it will not save anything, so that your data is not lost.',
    saveFailed: 'Your latest changes could not be saved. Check that the disk is not full.',
    dismiss: 'Dismiss',
  },

  nav: { label: 'Pages', timer: 'Timer', tasks: 'Tasks', history: 'History', settings: 'Settings' },

  presets: {
    heading: 'Tasks',
    name: 'Preset name',
    blocks: 'Focus blocks',
    profile: 'Profile',
    add: 'Add preset',
    empty: 'No presets yet. Add one for work you do often: a name, a number of focus blocks and a timer profile.',
    details: (blocks: number, profile: string) => `${count(blocks, 'block', 'blocks')} · ${profile}`,
    loaded: 'Loaded',
    load: (name: string) => `Load ${name}`,
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    edit: (name: string) => `Edit ${name}`,
    remove: (name: string) => `Delete ${name}`,
    editHeading: 'Edit preset',
    save: 'Save',
    cancel: 'Cancel',
    deleteHeading: 'Delete this preset?',
    deleteBody: (name: string) => `“${name}” will be removed from your presets. Its past focus blocks stay in the history.`,
    deleteConfirm: 'Delete preset',
    errors: {
      nameEmpty: 'Enter a name.',
      nameTooLong: 'Use 200 characters or fewer.',
      blocksOutOfRange: 'Enter a whole number from 1 to 20.',
    },
  },

  profiles: {
    heading: 'Timer profiles',
    hint: 'Choose a profile on the Timer page, or give each preset its own.',
    details: (focus: number, shortBreak: number, longBreak: number, interval: number) =>
      `Focus ${focus} · Short break ${shortBreak} · Long break ${longBreak} min, after ${interval} focus blocks`,
    add: 'Add profile',
    addHeading: 'Add profile',
    editHeading: 'Edit profile',
    edit: (name: string) => `Edit ${name}`,
    remove: (name: string) => `Delete ${name}`,
    name: 'Profile name',
    focusMinutes: 'Focus (minutes)',
    shortBreakMinutes: 'Short break (minutes)',
    longBreakMinutes: 'Long break (minutes)',
    longBreakInterval: 'Long break after (focus blocks)',
    range: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
    errors: {
      nameEmpty: 'Enter a name.',
      nameTooLong: 'Use 40 characters or fewer.',
      nameTaken: 'Another profile has this name.',
    },
    save: 'Save',
    cancel: 'Cancel',
    deleteHeading: 'Delete this profile?',
    deleteBody: (name: string, presets: number) =>
      `“${name}” will be removed. ${
        presets === 0 ? 'No preset uses it.' : `${count(presets, 'preset uses', 'presets use')} it and will change to Standard.`
      }`,
    deleteConfirm: 'Delete profile',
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
    allPresets: 'All focus blocks',
    noPreset: 'No preset',
    empty: 'No focus blocks here yet.',
    completed: 'Completed',
    interrupted: 'Interrupted',
    duration: (actual: string, planned: string) => `${actual} of ${planned} min`,
    showMore: 'Show more',
  },

  settings: {
    blocksHeading: 'During a block',
    delayMinutes: 'Delay',
    quickBreakMinutes: 'Quick break',
    minutes: (minutes: number) => `${minutes} minutes`,
    autoStart: 'Start the next block automatically',
    alertsHeading: 'Alerts',
    muted: 'Mute sound',
    repeatSound: 'Repeat the sound until I react',
    lowerVolume: 'Lower the volume of other apps during the sound',
    balloon: 'Show a balloon shortly before a block ends',
    timeUp: 'Show a window when the time is up',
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
    importBody: (presets: number, blocks: number) =>
      `The backup has ${count(presets, 'preset', 'presets')} and ${count(blocks, 'history entry', 'history entries')}. Importing it replaces your current presets, profiles, history and settings. A block in progress is discarded.`,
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

  updates: {
    heading: 'Updates',
    version: (version: string) => `Version ${version}`,
    privacy:
      'The app contacts GitHub only for updates. GitHub sees your internet address and that an updater is asking. No data about you or your timer is sent.',
    check: 'Check for updates',
    automatic: 'Check when the app opens',
    releases: 'All releases',
    checking: 'Checking…',
    latest: 'You have the newest version.',
    checkFailed: 'Could not check. Try again later.',
    available: (version: string) => `Version ${version} is available.`,
    show: 'Show',
    download: 'Download',
    downloading: (percent: number | null) => (percent === null ? 'Downloading…' : `Downloading… ${percent}%`),
    cancel: 'Cancel',
    downloadFailed: 'The download failed. Try again.',
    unverified: 'The update could not be verified, so it was not installed. You can look at all releases below.',
    ready: (version: string) => `Version ${version} is ready.`,
    install: 'Restart and update',
    ifNotReopened:
      'The app closes, installs the update and opens again. If it does not open, start Pomodoro from the Start menu, or install it by hand from the page with all releases. Your data stays.',
    installing: 'Installing…',
    saveFailed: 'Your data could not be saved, so the update was not installed.',
    installFailed: 'Windows did not start the installer. Try again, or install it by hand from the page with all releases.',
    endBlock: 'The update closes the app and ends the block in progress. A focus block that is not finished is saved as interrupted.',
  },
};

export type Strings = typeof en;
