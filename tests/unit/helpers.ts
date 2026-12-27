import { App } from '../../src/core/app';
import type { DeviceEvent, PopupContent } from '../../src/core/popup';
import type { Deps, PopupPort, UpdatePort, VolumePort } from '../../src/core/ports';

export const MINUTE = 60_000;

export const RELEASE = { version: '0.4.0', notes: '- Synthetic release notes' };

/** The small window: remembers every call and what it shows now. */
export class FakePopup implements PopupPort {
  shown: PopupContent | null = null;
  opened: PopupContent[] = [];
  updated: PopupContent[] = [];
  closes = 0;
  failOpen = false;

  open(content: PopupContent): Promise<void> {
    if (this.failOpen) return Promise.reject(new Error('no window'));
    this.shown = structuredClone(content);
    this.opened.push(this.shown);
    return Promise.resolve();
  }

  update(content: PopupContent): void {
    this.shown = structuredClone(content);
    this.updated.push(this.shown);
  }

  close(): void {
    this.shown = null;
    this.closes++;
  }

  get view() {
    return this.shown?.view ?? null;
  }

  /** The views opened so far, in order. */
  get views() {
    return this.opened.map((c) => c.view);
  }
}

export class FakeVolume implements VolumePort {
  lowers = 0;
  restores = 0;
  fail = false;

  constructor(private readonly log: string[]) {}

  lower(): void {
    if (this.fail) throw new Error('no audio sessions');
    this.lowers++;
    this.log.push('lower');
  }

  restore(): void {
    if (this.fail) throw new Error('no audio sessions');
    this.restores++;
    this.log.push('restore');
  }
}

/** The updater: a download stays open until the test or cancel() ends it. Never touches a network. */
export class FakeUpdates implements UpdatePort {
  answer: { version: string; notes: string } | null = { ...RELEASE };
  failCheck = false;
  private gate: Promise<void> | null = null;
  finishCheck: () => void = () => undefined;
  checks = 0;
  downloads = 0;
  cancels = 0;
  installs = 0;
  failInstall = false;
  progress: (fraction: number | null) => void = () => undefined;
  finishDownload: () => void = () => undefined;
  failDownload: (error: Error) => void = () => undefined;
  /** Called when the installer is asked to start. */
  onInstall: () => void = () => undefined;

  /** Keeps checks waiting until `finishCheck()`. */
  holdCheck(): void {
    this.gate = new Promise((resolve) => (this.finishCheck = resolve));
  }

  async check() {
    this.checks++;
    await this.gate;
    if (this.failCheck) throw new Error('offline');
    return this.answer;
  }

  download(onProgress: (fraction: number | null) => void): Promise<void> {
    this.downloads++;
    this.progress = onProgress;
    return new Promise((resolve, reject) => {
      this.finishDownload = resolve;
      this.failDownload = reject;
    });
  }

  cancel(): void {
    this.cancels++;
    this.failDownload(new Error('cancelled'));
  }

  install(): Promise<void> {
    this.installs++;
    this.onInstall();
    // Like the real one: it does not come back when it works.
    return this.failInstall ? Promise.reject(new Error('not started')) : new Promise(() => undefined);
  }
}

/** An in-memory device with a clock that only moves when told to. Synthetic data only. */
export class FakeDevice {
  time = new Date(2026, 2, 11, 9, 0, 0).getTime(); // Wednesday 11 March 2026, 09:00 local time
  stored: string | null = null;
  aside: string[] = [];
  saves = 0;
  failLoad = false;
  failSave = false;
  failSetAside = false;
  /** Copies made by keepCopy, oldest first. */
  copies: { label: string; text: string }[] = [];
  failKeepCopy = false;
  notifications: { title: string; body: string }[] = [];
  failNotify: false | 'reject' | 'throw' = false;
  sounds = 0;
  /** 'lower', 'sound' and 'restore', in the order they happened. */
  audio: string[] = [];
  /** Whether the Pomodoro window is in use, or the compact window is on screen. */
  inFront = true;
  popup = new FakePopup();
  volume = new FakeVolume(this.audio);
  updates = new FakeUpdates();
  titles: string[] = [];
  compactCalls: boolean[] = [];
  private ids = 0;

  deps: Deps = {
    now: () => this.time,
    newId: () => `id-${++this.ids}-${Math.floor(this.time)}`,
    storage: {
      load: async () => {
        if (this.failLoad) throw new Error('unreadable');
        return this.stored;
      },
      save: async (text) => {
        if (this.failSave) throw new Error('disk full');
        this.saves++;
        this.stored = text;
      },
      setAside: async () => {
        if (this.failSetAside) throw new Error('cannot move');
        this.aside.push(this.stored ?? '');
        this.stored = null;
        return `copy-${this.aside.length}`;
      },
      keepCopy: async (label) => {
        if (this.failKeepCopy) throw new Error('cannot copy');
        this.copies.push({ label, text: this.stored ?? '' });
        return `data.${label}-${this.copies.length}`;
      },
    },
    notifier: {
      show: (title, body) => {
        if (this.failNotify === 'throw') throw new Error('blocked');
        if (this.failNotify === 'reject') return Promise.reject(new Error('blocked'));
        this.notifications.push({ title, body });
        return Promise.resolve();
      },
    },
    sound: {
      play: () => {
        this.sounds++;
        this.audio.push('sound');
      },
    },
    window: {
      setTitle: (title) => void this.titles.push(title),
      setCompact: (compact) => void this.compactCalls.push(compact),
      isInFront: () => this.inFront,
    },
    popup: null,
    volume: null,
    updates: null,
  };

  /** A device like Windows: with the small window, volume control and updates, and another program in use. */
  windows(): this {
    this.deps.popup = this.popup;
    this.deps.volume = this.volume;
    this.deps.updates = this.updates;
    this.inFront = false;
    return this;
  }

  /** Lets time go by, ticking every 250 ms at most, as the app does while something is going on. */
  pass(app: App, ms: number): void {
    for (let left = ms; left > 0; left -= 250) this.jump(app, Math.min(250, left));
  }

  /** Sends events from the tray or the small window. */
  send(app: App, ...events: DeviceEvent[]): void {
    for (const event of events) app.handle(event);
  }

  /** Opens the app on this device; opening again simulates a restart. */
  open(): Promise<App> {
    return App.load(this.deps);
  }

  /** Moves the clock in one jump, then ticks once, like a throttled window. */
  jump(app: App, ms: number): void {
    this.time += ms;
    app.tick();
  }

  /** Runs one whole block of the given minutes to its end. */
  runBlock(app: App, minutes: number): void {
    app.start();
    this.jump(app, minutes * MINUTE);
  }
}

export const open = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  return { device, app };
};

export const openWindows = async () => {
  const device = new FakeDevice().windows();
  const app = await device.open();
  return { device, app };
};

/** Lets saving and resolved or rejected port calls finish. */
export const settle = async (app: App) => {
  for (let i = 0; i < 2; i++) {
    await app.whenSaved();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

export const timer = (app: App) => app.state.data.timer;
export const history = (app: App) => app.state.data.history;

/** What the run counter on screen is made of. */
export const counter = (app: App) => `Run ${timer(app).run} · ${timer(app).doneInRun} / ${app.plannedBlocks}`;

export const standard = (over: object = {}) => ({
  name: 'Standard',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  ...over,
});

export const profileFields = (over: object = {}) => ({
  name: 'Long 50/10',
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 30,
  longBreakInterval: 3,
  ...over,
});

export function addProfile(app: App, over: object = {}): string {
  const error = app.addProfile(profileFields(over));
  if (error !== null) throw new Error(`addProfile: ${error}`);
  return app.state.data.profiles.at(-1)!.id;
}

export function addPreset(app: App, blocks = 4, name = 'Write', profileId = 'standard'): string {
  const error = app.addPreset({ name, blocks, profileId });
  if (error !== null) throw new Error(`addPreset: ${error}`);
  return app.state.data.presets.at(-1)!.id;
}

/** Completes `count` focus blocks and the break after each, on the Standard profile. */
export function cycles(device: FakeDevice, app: App, count: number): void {
  for (let i = 0; i < count; i++) {
    device.runBlock(app, 25);
    device.runBlock(app, timer(app).kind === 'longBreak' ? 15 : 5);
  }
}
