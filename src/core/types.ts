export type BlockKind = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** A long break follows this many completed focus blocks. */
  longBreakInterval: number;
  autoStart: boolean;
  muted: boolean;
  theme: Theme;
}

/** All times are epoch milliseconds; all durations are milliseconds. */
export interface TimerState {
  kind: BlockKind;
  status: TimerStatus;
  plannedMs: number;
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
}

export interface Task {
  id: string;
  name: string;
  estimate: number | null;
  done: boolean;
}

export interface FocusRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  plannedMs: number;
  /** Time the clock was actually running (pauses excluded). */
  actualMs: number;
  taskId: string | null;
  taskName: string | null;
  status: 'completed' | 'interrupted';
}

/** What a backup restores. */
export interface UserData {
  settings: Settings;
  tasks: Task[];
  activeTaskId: string | null;
  /** Oldest first. */
  history: FocusRecord[];
}

export interface AppData extends UserData {
  timer: TimerState;
}
