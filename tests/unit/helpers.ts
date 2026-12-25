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
