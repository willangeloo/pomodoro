import { strings } from '../i18n';
import { Alarm } from './alarm';
import { type BackupResult, readBackup, writeBackup } from './backup';
import { historyToCsv } from './csv';
import { type DeviceEvent, type PopupContent, type PopupView, SmallWindow } from './popup';
import type { Deps } from './ports';
import { checkPreset, type PresetError, type PresetFields } from './presets';
import { checkProfile, type ProfileError, type ProfileFields, STANDARD, STANDARD_ID } from './profiles';
import { DEFAULT_DEVICE, DEFAULT_SETTINGS, EXTRA_MINUTES } from './settings';
import * as timer from './timer';
import type { AppData, BlockKind, DeviceData, FocusRecord, Preset, Profile, Settings, TimerState, UserData } from './types';
import { type UpdateState, Updates } from './updates';
import { isObject, parseAppData, parseJson } from './validate';
import { convertAppData } from './version1';

export type { PresetError, PresetFields, ProfileError, ProfileFields };

/** Shown inside the app when a block ends by itself. */
export interface BlockAlert {
  ended: BlockKind;
  next: BlockKind;
  /** What is left of the next block. */
  nextMs: number;
}

/** What Delay needs to go on with the block that just ended. Never saved. */
interface EndedBlock {
  before: TimerState;
  recordId: string | null;
  /** Null: until another action. */
  availableUntil: number | null;
}

export type Notice =
  /** The data file could not be read; `copy` says where the copy is (null: it could not be moved, so saving is off). */
  | { type: 'dataUnreadable'; copy: string | null }
  /** Older data could not be copied before converting it, so saving is off. */
  | { type: 'copyFailed' }
  | { type: 'saveFailed' };

export interface AppState {
  data: AppData;
  alert: BlockAlert | null;
  notice: Notice | null;
  compact: boolean;
  update: UpdateState;
}

const DATA_VERSION = 2;
/** While a block runs, the time is saved this often, in case the app is closed or crashes. */
const HEARTBEAT_MS = 30_000;
/** How long a block can still be delayed when the next one started by itself. */
const DELAY_AFTER_AUTO_START_MS = 60_000;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

function rulesOf({ settings, profiles, activeProfileId, presets, loadedPresetId }: UserData): timer.Rules {
  const profile = profiles.find((p) => p.id === activeProfileId) ?? STANDARD;
  return {
    profile,
    plannedBlocks: presets.find((p) => p.id === loadedPresetId)?.blocks ?? profile.longBreakInterval,
    quickBreakMinutes: settings.quickBreakMinutes,
    shortStart: settings.shortStart,
  };
}

const withFreshTimer = (data: UserData, device: DeviceData): AppData => ({
  ...data,
  device,
  timer: timer.freshTimer(rulesOf(data)),
});

const emptyData = (): AppData =>
  withFreshTimer(
    {
      settings: DEFAULT_SETTINGS,
      profiles: [STANDARD],
      activeProfileId: STANDARD_ID,
      presets: [],
      loadedPresetId: null,
      history: [],
    },
    DEFAULT_DEVICE,
  );

/** `converted` is true for data of version 1. */
function parseSaved(text: string): { data: AppData; converted: boolean } | null {
  const file = parseJson(text)?.value;
  if (!isObject(file)) return null;
  const converted = file.version === 1;
  if (!converted && file.version !== DATA_VERSION) return null;
  const data = converted ? convertAppData(file) : parseAppData(file);
  return data && { data, converted };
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
  private endedBlock: EndedBlock | null = null;
  /** False when the file in place must not be overwritten, because there is no copy of it. */
  private canSave = true;
  private readonly alarm: Alarm;
  private readonly smallWindow: SmallWindow | null;
  private readonly updates: Updates | null;

  private constructor(
    private readonly deps: Deps,
    private current: AppState,
  ) {
    this.alarm = new Alarm(deps.sound, deps.volume);
    this.smallWindow =
      deps.popup && new SmallWindow(deps.popup, (view) => this.popupContent(view), () => this.notifyAlert());
    this.updates =
      deps.updates && new Updates(deps.updates, () => this.current.update, (update) => this.set({ update }));
  }

  /** Reads the saved data. Never rejects: unreadable data is set aside and reported in `notice`. */
  static async load(deps: Deps): Promise<App> {
    const app = new App(deps, {
      data: emptyData(),
      alert: null,
      notice: null,
      compact: false,
      update: { phase: 'idle' },
    });
    const text = await deps.storage.load().catch(() => undefined);
    const saved = typeof text === 'string' ? parseSaved(text) : null;
    if (saved) {
      if (saved.converted) {
        app.canSave = await deps.storage.keepCopy('v1').then(
          () => true,
          () => false,
        );
        if (!app.canSave) app.set({ notice: { type: 'copyFailed' } });
      }
      app.current = { ...app.current, data: saved.data };
      app.finishBlock(timer.recover(saved.data.timer, app.rules));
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

  get profile(): Profile {
    return this.rules.profile;
  }

  /** The loaded preset. */
  get preset(): Preset | null {
    return this.data.presets.find((p) => p.id === this.data.loadedPresetId) ?? null;
  }

  /** Focus blocks in one run. */
  get plannedBlocks(): number {
    return this.rules.plannedBlocks;
  }

  /** True when a fresh start would end something: ask first. */
  get blockInProgress(): boolean {
    const { status, waitingFocus } = this.data.timer;
    return status !== 'idle' || waitingFocus !== null;
  }

  get canDelay(): boolean {
    return timer.canDelay(this.data.timer, this.delayMs);
  }

  get canDelayEnded(): boolean {
    const ended = this.endedBlock;
    if (!ended || !timer.canDelay(ended.before, this.delayMs)) return false;
    return ended.availableUntil === null || this.deps.now() < ended.availableUntil;
  }

  get canQuickBreak(): boolean {
    return this.data.timer.kind === 'focus' && this.data.timer.status !== 'idle';
  }

  private get rules(): timer.Rules {
    return rulesOf(this.data);
  }

  private get delayMs(): number {
    return this.data.settings.delayMinutes * MINUTE_MS;
  }

  // Timer

  // What this system can do

  get hasSmallWindow(): boolean {
    return this.smallWindow !== null;
  }

  get canLowerVolume(): boolean {
    return this.deps.volume !== null;
  }

  get canUpdate(): boolean {
    return this.updates !== null;
  }

  /** How often `tick` has to be called at the moment; 0: it can wait. */
  get tickMs(): 0 | 50 | 250 {
    const window = this.smallWindow?.tickMs ?? 0;
    return window === 0 && (this.data.timer.status === 'running' || this.alarm.active) ? 250 : window;
  }

  tick(): void {
    this.tickTimer();
    const now = this.deps.now();
    this.alarm.tick(now);
    this.smallWindow?.tick(now);
  }

  private tickTimer(): void {
    const now = this.deps.now();
    if (this.failedAt !== null && Math.abs(now - this.failedAt) >= HEARTBEAT_MS) this.save(false);
    if (this.endIfDue()) return;
    const { timer: t } = this.data;
    const due = Math.abs(now - (t.lastSeenAt ?? 0)) >= HEARTBEAT_MS || timer.passedOriginalLength(t, now);
    if (t.status === 'running' && due) {
      this.set({ data: { ...this.data, timer: { ...t, lastSeenAt: now } } });
      this.save(this.failedAt === null);
    } else if (this.updateTitle() || this.dayChanged()) {
      this.emit();
    }
  }

  start(): void {
    if (this.endIfDue()) return;
    this.act({ timer: timer.start(this.data.timer, this.deps.now()) });
  }

  pause(): void {
    if (this.endIfDue()) return;
    this.act({ timer: timer.pause(this.data.timer, this.deps.now()) });
  }

  toggle(): void {
    if (this.data.timer.status === 'running') this.pause();
    else this.start();
  }

  /** Ends the block and starts the next one. When the time was already up, starts what follows. */
  leap(): void {
    if (this.endIfDue()) return this.start();
    this.act(timer.leap(this.data.timer, this.rules, this.deps.now()));
  }

  reset(): void {
    if (this.endIfDue()) return;
    this.act(timer.reset(this.data.timer, this.rules, this.deps.now()));
  }

  /** Makes the current block longer. */
  delay(): void {
    if (this.endIfDue() || !this.canDelay) return;
    this.act({ timer: timer.delay(this.data.timer, this.delayMs) });
  }

  /** Goes on with the block that just ended, as if it had been longer. */
  delayEnded(): void {
    if (this.endIfDue() || !this.canDelayEnded) return;
    const { before, recordId } = this.endedBlock!;
    const history = this.data.history.filter((r) => r.id !== recordId);
    const goOn = timer.goOn(before, this.data.timer, this.delayMs, this.deps.now());
    this.set({ data: { ...this.data, history } });
    this.act({ timer: goOn });
  }

  quickBreak(): void {
    if (this.endIfDue() || !this.canQuickBreak) return;
    this.act({ timer: timer.quickBreak(this.data.timer, this.rules, this.deps.now()) });
  }

  newRun(): void {
    this.freshStart({});
  }

  /** Has an effect only before the first block has started. */
  setShortStart(shortStart: boolean): void {
    if (this.data.timer.fresh) this.changeRules({ settings: { ...this.data.settings, shortStart } });
  }

  /** The block in progress still belongs to the preset and profile it was started with. */
  private freshStart(patch: Partial<UserData>): void {
    this.endIfDue();
    this.act(timer.abandon(this.data.timer, this.rules, this.deps.now()));
    const data = { ...this.data, ...patch };
    this.change(withFreshTimer(data, data.device));
  }

  /** The user did something with the timer: the alert has done its work. */
  private act({ timer: next, ended = null }: { timer: TimerState; ended?: timer.Ended | null }): void {
    this.alarm.stop();
    this.smallWindow?.dropTimeUp();
    this.endedBlock = null;
    this.current = { ...this.current, alert: null };
    this.finishBlock({ timer: next, ended });
  }

  dismissAlert(): void {
    this.alarm.stop();
    this.smallWindow?.dropTimeUp();
    this.endedBlock = null;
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
    if (now < this.lastNow) {
      this.alarm.shift(now - this.lastNow);
      this.smallWindow?.shift(now - this.lastNow);
    }
    this.lastNow = now;
    if (followed !== this.data.timer) this.change({ timer: followed });
    const { timer: t, settings } = this.data;
    const transition = timer.finishIfDue(t, this.rules, now);
    if (!transition) return false;
    if (t.kind === 'shortStart') {
      this.finishBlock(transition);
      return true;
    }
    const next = settings.autoStart ? timer.start(transition.timer, now) : transition.timer;
    this.smallWindow?.dropAnnouncements();
    const alert = { ended: t.kind, next: next.kind, nextMs: timer.remainingMs(next, now) };
    this.current = { ...this.current, alert };
    const recordId = this.finishBlock({ ...transition, timer: next });
    this.endedBlock = {
      before: t,
      recordId,
      availableUntil: settings.autoStart ? now + DELAY_AFTER_AUTO_START_MS : null,
    };
    this.announce();
    return true;
  }

  /** Returns the id of the history entry, if there is one. */
  private finishBlock({ timer: next, ended }: timer.Transition): string | null {
    if (!ended) {
      this.change({ timer: next });
      return null;
    }
    const { preset } = this;
    const record: FocusRecord = {
      id: this.deps.newId(),
      ...ended,
      taskId: preset?.id ?? null,
      taskName: preset?.name ?? null,
    };
    this.change({ timer: next, history: [...this.data.history, record] });
    return record.id;
  }

  /** Sound and message are independent: if one fails, the other still happens. */
  private announce(): void {
    const { muted, repeatSound, lowerVolume, autoStart, timeUp } = this.data.settings;
    const now = this.deps.now();
    if (!muted) this.alarm.start(now, { repeat: repeatSound && !autoStart, lower: lowerVolume });
    if (!this.smallWindow) this.notifyAlert();
    else if (timeUp && !this.deps.window.isInFront()) this.smallWindow.showTimeUp(now, autoStart);
  }

  private notifyAlert(): void {
    const { alert } = this.current;
    if (!alert) return;
    const title = strings.alert.title(strings.block[alert.ended]);
    const body = strings.alert.body(strings.block[alert.next], timer.formatTime(alert.nextMs));
    this.notify(title, body);
  }

  private notify(title: string, body: string): void {
    try {
      this.deps.notifier.show(title, body).catch(() => undefined);
    } catch {
      // Notifications are blocked: the sound and the alert in the app remain.
    }
  }

  // Tray icon and small window

  handle(event: DeviceEvent): void {
    switch (event) {
      case 'trayEnter':
      case 'trayLeave':
      case 'popupEnter':
      case 'popupLeave':
        this.smallWindow?.pointer(event, this.deps.now());
        return this.emit();
      case 'windowChanged':
        if (this.deps.window.isInFront()) this.smallWindow?.dropAnnouncements();
        return this.emit();
      case 'hiddenToTray':
        if (this.data.device.trayHintShown) return;
        this.notify(strings.tray.hintTitle, strings.tray.hintBody);
        return this.change({ device: { ...this.data.device, trayHintShown: true } });
    }
    const timeUp = this.smallWindow?.view === 'timeUp';
    this.alarm.stop();
    switch (event) {
      case 'toggle':
        return this.toggle();
      case 'leap':
        return this.leap();
      case 'delay':
        return timeUp ? this.delayEnded() : this.delay();
      case 'quickBreak':
        return this.quickBreak();
      case 'startNext':
        return this.start();
      case 'close':
        this.smallWindow?.dropTimeUp();
        return this.emit();
    }
  }

  /** Any click or key in the main window. */
  touched(): void {
    if (!this.alarm.active) return;
    this.alarm.stop();
    this.emit();
  }

  private popupContent(view: PopupView): PopupContent {
    const { settings, timer: t } = this.data;
    const timeUp = view === 'timeUp';
    return {
      view,
      theme: settings.theme,
      kind: t.kind,
      status: t.status,
      timeLeft: this.timeLeft,
      run: t.run,
      doneInRun: t.doneInRun,
      plannedBlocks: this.plannedBlocks,
      delayMinutes: settings.delayMinutes,
      canDelay: timeUp ? this.canDelayEnded : this.canDelay,
      canQuickBreak: this.canQuickBreak,
      alert: timeUp ? this.current.alert : null,
      canStartNext: timeUp && t.status === 'idle',
    };
  }

  // Updates

  /** To be called once, when the window is on screen. */
  opened(): void {
    const { checkUpdates, lastUpdateCheckAt: last } = this.data.device;
    const now = this.deps.now();
    if (checkUpdates && (last === null || last > now || now - last >= DAY_MS)) void this.check(true);
  }

  checkForUpdates(): Promise<void> {
    return this.check(false);
  }

  downloadUpdate(): Promise<void> {
    return this.updates?.startDownload() ?? Promise.resolve();
  }

  cancelDownload(): void {
    this.updates?.cancel();
  }

  /** Ends the block in progress, saves everything and closes the app to install the new version. */
  async installUpdate(): Promise<void> {
    await this.updates?.install(async () => {
      this.alarm.stop();
      if (this.blockInProgress) this.newRun();
      this.save();
      await this.whenSaved();
      return this.canSave && this.failedAt === null;
    });
  }

  setCheckUpdates(checkUpdates: boolean): void {
    this.change({ device: { ...this.data.device, checkUpdates } });
  }

  private async check(automatic: boolean): Promise<void> {
    await this.updates?.check(automatic, () =>
      this.change({ device: { ...this.data.device, lastUpdateCheckAt: this.deps.now() } }),
    );
  }

  // Settings

  /** Returns false, changing nothing, when a number is not one of the choices. */
  updateSettings(patch: Partial<Omit<Settings, 'shortStart'>>): boolean {
    this.endIfDue();
    const settings = { ...this.data.settings, ...patch };
    if (![settings.delayMinutes, settings.quickBreakMinutes].every((m) => EXTRA_MINUTES.includes(m))) return false;
    if (settings.muted) this.alarm.stop();
    this.change({ settings, timer: timer.applyRules(this.data.timer, rulesOf({ ...this.data, settings })) });
    return true;
  }

  // Profiles and presets: a returned error means nothing changed.

  selectProfile(id: string): void {
    this.endIfDue();
    if (this.data.profiles.some((p) => p.id === id)) this.changeRules({ activeProfileId: id });
  }

  addProfile(fields: ProfileFields): ProfileError | null {
    const profile = { ...fields, name: fields.name.trim(), id: this.deps.newId() };
    const error = checkProfile(profile, this.data.profiles);
    if (!error) this.change({ profiles: [...this.data.profiles, profile] });
    return error;
  }

  /** The Standard profile keeps its name. */
  editProfile(id: string, fields: ProfileFields): ProfileError | null {
    this.endIfDue();
    const name = id === STANDARD_ID ? STANDARD.name : fields.name.trim();
    const profile = { ...fields, name, id };
    const error = checkProfile(profile, this.data.profiles.filter((p) => p.id !== id));
    if (!error) this.changeRules({ profiles: this.data.profiles.map((p) => (p.id === id ? profile : p)) });
    return error;
  }

  /** Whatever used the profile uses Standard from now on. */
  deleteProfile(id: string): void {
    this.endIfDue();
    const { profiles, presets, activeProfileId } = this.data;
    if (id === STANDARD_ID || !profiles.some((p) => p.id === id)) return;
    this.changeRules({
      profiles: profiles.filter((p) => p.id !== id),
      presets: presets.map((p) => (p.profileId === id ? { ...p, profileId: STANDARD_ID } : p)),
      activeProfileId: activeProfileId === id ? STANDARD_ID : activeProfileId,
    });
  }

  addPreset(fields: PresetFields): PresetError | null {
    const preset = this.cleanPreset(this.deps.newId(), fields);
    const error = checkPreset(preset.name, preset.blocks);
    if (!error) this.change({ presets: [...this.data.presets, preset] });
    return error;
  }

  /** The history follows a new name. A new profile is used at once if the preset is loaded. */
  editPreset(id: string, fields: PresetFields): PresetError | null {
    this.endIfDue();
    const old = this.data.presets.find((p) => p.id === id);
    const preset = this.cleanPreset(id, fields);
    const error = checkPreset(preset.name, preset.blocks);
    if (error || !old) return error;
    const { presets, history, loadedPresetId, activeProfileId } = this.data;
    const newProfile = id === loadedPresetId && preset.profileId !== old.profileId;
    this.changeRules({
      presets: presets.map((p) => (p.id === id ? preset : p)),
      history: history.map((r) => (r.taskId === id ? { ...r, taskName: preset.name } : r)),
      activeProfileId: newProfile ? preset.profileId : activeProfileId,
    });
    return null;
  }

  /** Its past blocks stay in the history. */
  deletePreset(id: string): void {
    this.endIfDue();
    const { presets, loadedPresetId } = this.data;
    this.changeRules({
      presets: presets.filter((p) => p.id !== id),
      loadedPresetId: loadedPresetId === id ? null : loadedPresetId,
    });
  }

  /** Swaps the preset with the previous (-1) or next (1) one. */
  movePreset(id: string, by: -1 | 1): void {
    const presets = [...this.data.presets];
    const from = presets.findIndex((p) => p.id === id);
    const preset = presets[from];
    const other = presets[from + by];
    if (!preset || !other) return;
    presets[from] = other;
    presets[from + by] = preset;
    this.change({ presets });
  }

  /** A fresh start with this preset and its profile, or without a preset. */
  loadPreset(id: string | null): void {
    const preset = this.data.presets.find((p) => p.id === id);
    if (preset) this.freshStart({ loadedPresetId: preset.id, activeProfileId: preset.profileId });
    else if (id === null && this.preset) this.freshStart({ loadedPresetId: null });
  }

  private cleanPreset(id: string, { name, blocks, profileId }: PresetFields): Preset {
    const known = this.data.profiles.some((p) => p.id === profileId);
    return { id, name: name.trim(), blocks, profileId: known ? profileId : STANDARD_ID };
  }

  /** For changes that may affect the timer. Delay cannot go back to a block that followed other rules. */
  private changeRules(patch: Partial<UserData>): void {
    const before = this.rules;
    const data = { ...this.data, ...patch };
    const after = rulesOf(data);
    const same =
      before.profile === after.profile &&
      before.plannedBlocks === after.plannedBlocks &&
      data.loadedPresetId === this.data.loadedPresetId;
    if (!same) this.endedBlock = null;
    this.change({ ...patch, timer: timer.applyRules(this.data.timer, after) });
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

  /** Replaces everything. A block in progress is not kept. */
  restore(data: UserData): void {
    this.alarm.stop();
    this.smallWindow?.dropAnnouncements();
    this.endedBlock = null;
    this.current = { ...this.current, alert: null };
    this.change(withFreshTimer(data, this.data.device));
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
    this.showInSmallWindow();
    for (const listener of this.listeners) listener();
  }

  private showInSmallWindow(): void {
    if (!this.smallWindow) return;
    const { timer: t, settings } = this.data;
    const now = this.deps.now();
    this.smallWindow.watchBlock(
      t,
      timer.remainingMs(t, now),
      now,
      () => settings.balloon && !this.deps.window.isInFront(),
    );
    this.smallWindow.render();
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
