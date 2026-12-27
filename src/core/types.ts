export type BlockKind = 'focus' | 'shortStart' | 'shortBreak' | 'longBreak' | 'quickBreak';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type Theme = 'system' | 'light' | 'dark';
/** Minutes a Delay or a quick break can have. */
export type ExtraMinutes = 3 | 4 | 5;

/** Named timer lengths. */
export interface Profile {
  id: string;
  name: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** A long break follows this many completed focus blocks. */
  longBreakInterval: number;
}

/** What a run is made of: a number of focus blocks with a profile. */
export interface Preset {
  id: string;
  name: string;
  blocks: number;
  profileId: string;
}

export interface Settings {
  delayMinutes: ExtraMinutes;
  quickBreakMinutes: ExtraMinutes;
  /** Whether a fresh start begins with a short start. */
  shortStart: boolean;
  autoStart: boolean;
  muted: boolean;
  repeatSound: boolean;
  /** Of the other programs, while the sound plays. */
  lowerVolume: boolean;
  /** Shortly before a block ends. */
  balloon: boolean;
  /** The small window when a block has ended. */
  timeUp: boolean;
  theme: Theme;
}

/** All times are epoch milliseconds; all durations are milliseconds. */
export interface TimerState {
  kind: BlockKind;
  status: TimerStatus;
  /** The whole length, time added with Delay included. */
  plannedMs: number;
  addedMs: number;
  /** Active time before the last resume. */
  elapsedMs: number;
  /** When the clock was last started or resumed; null unless running. */
  resumedAt: number | null;
  /** When this block was first started; null if it never was. */
  startedAt: number | null;
  /** Last time the running block was saved, used if the app is closed mid-block. */
  lastSeenAt: number | null;
  /** Completed focus blocks since the last long break ended. */
  completedInCycle: number;
  /** Counts from 1; a run is one round of the planned blocks. */
  run: number;
  doneInRun: number;
  /** True from a fresh start until the first Start or Leap. */
  fresh: boolean;
  /** The stopped focus block during a quick break, otherwise null. Its own counters are not used. */
  waitingFocus: TimerState | null;
}

export interface FocusRecord {
  id: string;
  kind: 'focus' | 'shortStart';
  startedAt: number;
  endedAt: number;
  /** Time added with Delay included. */
  plannedMs: number;
  /** Time the clock was actually running (pauses excluded). */
  actualMs: number;
  /** The preset that was loaded. Called "task" since version 1 of the data. */
  taskId: string | null;
  taskName: string | null;
  status: 'completed' | 'interrupted';
}

/** What a backup restores. */
export interface UserData {
  settings: Settings;
  /** Always has the Standard profile, first. */
  profiles: Profile[];
  activeProfileId: string;
  presets: Preset[];
  loadedPresetId: string | null;
  /** Oldest first. */
  history: FocusRecord[];
}

/** Belongs to this computer: not in backups, and an import does not change it. */
export interface DeviceData {
  trayHintShown: boolean;
  checkUpdates: boolean;
  lastUpdateCheckAt: number | null;
}

export interface AppData extends UserData {
  device: DeviceData;
  timer: TimerState;
}
