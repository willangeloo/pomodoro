import { strings } from '../i18n';
import { type BackupResult, readBackup, writeBackup } from './backup';
import { historyToCsv } from './csv';
import type { Deps } from './ports';
import { DEFAULT_SETTINGS, isAllowed, LIMITS, type NumberSetting } from './settings';
import { checkTask, type TaskError } from './tasks';
import * as timer from './timer';
import type { AppData, BlockKind, FocusRecord, Settings, Task, UserData } from './types';
import { isObject, parseAppData, parseJson } from './validate';

export type { TaskError };

/** Shown inside the app when a block ends by itself. */
export interface BlockAlert {
  ended: BlockKind;
  next: BlockKind;
  nextMs: number;
}

export type Notice =
  /** The data file could not be read; `copy` says where the copy is (null: it could not be moved, so saving is off). */
  | { type: 'dataUnreadable'; copy: string | null }
  | { type: 'saveFailed' };

export interface AppState {
  data: AppData;
  alert: BlockAlert | null;
  notice: Notice | null;
  compact: boolean;
}

const DATA_VERSION = 1;
/** While a block runs, the time is saved this often, in case the app is closed or crashes. */
const HEARTBEAT_MS = 30_000;

function emptyData(): AppData {
  return {
    settings: DEFAULT_SETTINGS,
    tasks: [],
    activeTaskId: null,
    history: [],
    timer: timer.initialTimer(DEFAULT_SETTINGS),
  };
}

function parseSaved(text: string): AppData | null {
  const file = parseJson(text)?.value;
  return isObject(file) && file.version === DATA_VERSION ? parseAppData(file) : null;
}

/** The whole application without its user interface. Call `tick()` about four times a second while running. */
export class App {
  private listeners = new Set<() => void>();
  private lastTitle = '';
  private lastDay = '';
  private saveNeeded = false;
  private saving = false;
  /** When a write last failed; null when everything is saved. */
  private failedAt: number | null = null;
  private reportFailure = true;
  /** The last clock reading, to notice a clock that was moved back. */
  private lastNow = 0;
  private saved: Promise<void> = Promise.resolve();
  /** False when the unreadable file is still in place and must not be overwritten. */
  private canSave = true;

  private constructor(
    private readonly deps: Deps,
    private current: AppState,
  ) {}

  /** Reads the saved data. Never rejects: unreadable data is set aside and reported in `notice`. */
  static async load(deps: Deps): Promise<App> {
    const app = new App(deps, { data: emptyData(), alert: null, notice: null, compact: false });
    const text = await deps.storage.load().catch(() => undefined);
    const data = typeof text === 'string' ? parseSaved(text) : null;
    if (data) {
      app.current.data = data;
      app.finishBlock(timer.recover(data.timer, data.settings));
    } else if (text !== null) {
      const copy = await deps.storage.setAside().catch(() => null);
      app.canSave = copy !== null;
      app.set({ notice: { type: 'dataUnreadable', copy } });
    }
    app.updateTitle();
    return app;
  }

  get state(): AppState {
    return this.current;
  }

  /** Calls back after every visible change. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Resolves when everything changed so far has been written (or has failed to). */
  whenSaved(): Promise<void> {
    return this.saved;
  }

  /** mm:ss left in the current block. */
  get timeLeft(): string {
    return timer.formatTime(timer.remainingMs(this.data.timer, this.deps.now()));
  }

  // Timer

  tick(): void {
    const now = this.deps.now();
    if (this.failedAt !== null && Math.abs(now - this.failedAt) >= HEARTBEAT_MS) this.save(false);
    if (this.endIfDue()) return;
    const { timer: t } = this.data;
    if (t.status === 'running' && Math.abs(now - (t.lastSeenAt ?? 0)) >= HEARTBEAT_MS) {
      this.set({ data: { ...this.data, timer: { ...t, lastSeenAt: now } } });
      this.save(this.failedAt === null);
    } else if (this.updateTitle() || this.dayChanged()) {
      this.emit();
    }
  }

  start(): void {
    if (this.endIfDue()) return;
    this.set({ alert: null });
    this.change({ timer: timer.start(this.data.timer, this.deps.now()) });
  }

  pause(): void {
    if (this.endIfDue()) return;
    this.change({ timer: timer.pause(this.data.timer, this.deps.now()) });
  }

  toggle(): void {
    if (this.data.timer.status === 'running') this.pause();
    else this.start();
  }

  skip(): void {
    if (this.endIfDue()) return;
    const wasRunning = this.data.timer.status === 'running';
    this.set({ alert: null });
    this.finishBlock(timer.skip(this.data.timer, this.data.settings, this.deps.now()));
    if (wasRunning && this.data.settings.autoStart) this.start();
  }

  reset(): void {
    if (this.endIfDue()) return;
    this.finishBlock(timer.reset(this.data.timer, this.data.settings, this.deps.now()));
  }

  dismissAlert(): void {
    this.set({ alert: null });
  }

  dismissNotice(): void {
    this.set({ notice: null });
  }

  setCompact(compact: boolean): void {
    this.deps.window.setCompact(compact);
    this.set({ compact });
  }

  /**
   * Ends the running block if its time is up. Every action that can affect a block calls this first, so
   * that a click between the end and the next tick changes neither the finished block nor the next one.
   */
  private endIfDue(): boolean {
    const now = this.deps.now();
    const followed = timer.followClock(this.data.timer, this.lastNow, now);
    this.lastNow = now;
    if (followed !== this.data.timer) this.change({ timer: followed });
    const { timer: t, settings } = this.data;
    const transition = timer.finishIfDue(t, settings, now);
    if (!transition) return false;
    const next = settings.autoStart ? timer.start(transition.timer, now) : transition.timer;
    this.set({ alert: { ended: t.kind, next: next.kind, nextMs: next.plannedMs } });
    this.finishBlock({ ...transition, timer: next });
    this.announce();
    return true;
  }

  private finishBlock({ timer: next, ended }: timer.Transition): void {
    const { history, tasks, activeTaskId } = this.data;
    if (!ended) return this.change({ timer: next });
    const task = tasks.find((t) => t.id === activeTaskId);
    const record: FocusRecord = {
      id: this.deps.newId(),
      ...ended,
      taskId: task?.id ?? null,
      taskName: task?.name ?? null,
    };
    this.change({ timer: next, history: [...history, record] });
  }

  /** Sound and notification are independent: if one fails, the other still happens. */
  private announce(): void {
    const { alert, data } = this.current;
    if (!alert) return;
    if (!data.settings.muted) {
      try {
        this.deps.sound.play();
      } catch {
        // No audio device: the notification and the alert in the app remain.
      }
    }
    const title = strings.alert.title(strings.block[alert.ended]);
    const body = strings.alert.body(strings.block[alert.next], timer.formatTime(alert.nextMs));
    try {
      this.deps.notifier.show(title, body).catch(() => undefined);
    } catch {
      // Notifications are blocked: the sound and the alert in the app remain.
    }
  }

  // Settings

  /** Returns false, changing nothing, when a number is outside its limits. */
  updateSettings(patch: Partial<Settings>): boolean {
    this.endIfDue();
    const settings = { ...this.data.settings, ...patch };
    const numbers = Object.keys(LIMITS) as NumberSetting[];
    if (!numbers.every((key) => isAllowed(key, settings[key]))) return false;
    this.change({ settings, timer: timer.applySettings(this.data.timer, settings) });
    return true;
  }

  // Tasks: a returned error means nothing changed.

  addTask(name: string, estimate: number | null): TaskError | null {
    const trimmed = name.trim();
    const error = checkTask(trimmed, estimate);
    if (error) return error;
    const task: Task = { id: this.deps.newId(), name: trimmed, estimate, done: false };
    this.change({ tasks: [...this.data.tasks, task] });
    return null;
  }

  editTask(id: string, name: string, estimate: number | null): TaskError | null {
    const trimmed = name.trim();
    const error = checkTask(trimmed, estimate);
    if (error) return error;
    this.patchTask(id, { name: trimmed, estimate });
    this.change({ history: this.data.history.map((r) => (r.taskId === id ? { ...r, taskName: trimmed } : r)) });
    return null;
  }

  deleteTask(id: string): void {
    this.endIfDue();
    const { tasks, activeTaskId } = this.data;
    this.change({
      tasks: tasks.filter((t) => t.id !== id),
      activeTaskId: activeTaskId === id ? null : activeTaskId,
    });
  }

  /** Swaps the task with the previous (-1) or next (1) task that has the same done state. */
  moveTask(id: string, by: -1 | 1): void {
    const tasks = [...this.data.tasks];
    const from = tasks.findIndex((t) => t.id === id);
    const task = tasks[from];
    if (!task) return;
    let to = from + by;
    while (tasks[to] && tasks[to]!.done !== task.done) to += by;
    const other = tasks[to];
    if (!other) return;
    tasks[from] = other;
    tasks[to] = task;
    this.change({ tasks });
  }

  /** Done tasks cannot be active. */
  setActiveTask(id: string | null): void {
    this.endIfDue();
    if (id !== null && !this.data.tasks.some((t) => t.id === id && !t.done)) return;
    this.change({ activeTaskId: id });
  }

  /** Marking the active task done leaves no task active. */
  setTaskDone(id: string, done: boolean): void {
    this.endIfDue();
    this.patchTask(id, { done });
    if (done && this.data.activeTaskId === id) this.change({ activeTaskId: null });
  }

  private patchTask(id: string, patch: Partial<Task>): void {
    this.change({ tasks: this.data.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  }

  // Export and import

  exportCsv(): string {
    return historyToCsv(this.data.history);
  }

  exportBackup(): string {
    return writeBackup(this.data, this.deps.now());
  }

  /** Checks a backup file without changing anything. */
  readBackup(text: string): BackupResult {
    return readBackup(text);
  }

  /** Replaces tasks, history and settings, and resets the timer to a fresh focus block. */
  restore(data: UserData): void {
    this.set({ alert: null });
    this.change({ ...data, timer: timer.initialTimer(data.settings) });
  }

  // State, saving and window title

  private get data(): AppData {
    return this.current.data;
  }

  private change(patch: Partial<AppData>): void {
    this.set({ data: { ...this.data, ...patch } });
    this.save();
  }

  private set(patch: Partial<AppState>): void {
    this.current = { ...this.current, ...patch };
    this.updateTitle();
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** Returns true when the title, and so the visible time, changed. */
  private updateTitle(): boolean {
    const { status, kind } = this.data.timer;
    const title = status === 'running' ? strings.title(this.timeLeft, strings.block[kind]) : strings.appName;
    if (title === this.lastTitle) return false;
    this.lastTitle = title;
    this.deps.window.setTitle(title);
    return true;
  }

  /** The totals for "today" must move on at midnight, also when nothing else happens. */
  private dayChanged(): boolean {
    const day = new Date(this.deps.now()).toDateString();
    const changed = day !== this.lastDay;
    this.lastDay = day;
    return changed;
  }

  /** A failure is reported unless this is only a retry; the user already knows then. */
  private save(report = true): void {
    if (!this.canSave) return;
    this.reportFailure = report;
    this.saveNeeded = true;
    if (!this.saving) this.saved = this.writeUntilSaved();
  }

  /** One write at a time; changes made during a write are saved by the next one. */
  private async writeUntilSaved(): Promise<void> {
    this.saving = true;
    while (this.saveNeeded) {
      this.saveNeeded = false;
      try {
        await this.deps.storage.save(JSON.stringify({ version: DATA_VERSION, ...this.data }));
        this.failedAt = null;
        if (this.current.notice?.type === 'saveFailed') this.set({ notice: null });
      } catch {
        this.failedAt = this.deps.now();
        if (this.reportFailure) this.set({ notice: { type: 'saveFailed' } });
      }
    }
    this.saving = false;
  }
}
