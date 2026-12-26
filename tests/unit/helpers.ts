import { App } from '../../src/core/app';
import type { Deps } from '../../src/core/ports';

export const MINUTE = 60_000;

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
    sound: { play: () => void this.sounds++ },
    window: {
      setTitle: (title) => void this.titles.push(title),
      setCompact: (compact) => void this.compactCalls.push(compact),
    },
  };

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
