import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { webPlatform } from '../../src/platform/web';
import { addPreset, FakeDevice, history, MINUTE, open, timer } from './helpers';

// Synthetic data in the shape version 1.0.0 wrote.
const at = new Date(2026, 2, 10, 14, 0, 0).getTime();
const tasks = [
  { id: 't1', name: 'Revisão é ção 👩‍💻', estimate: 2, done: false },
  { id: 't2', name: 'Already done', estimate: 7, done: true },
  { id: 't3', name: 'No estimate, "quoted"', estimate: null, done: false },
];
const settings = {
  focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20, longBreakInterval: 3,
  autoStart: true, muted: true, theme: 'dark',
};
const oldRecord = {
  id: 'h1', startedAt: at, endedAt: at + 40 * MINUTE, plannedMs: 40 * MINUTE, actualMs: 40 * MINUTE,
  taskId: 't1', taskName: tasks[0]!.name, status: 'completed',
};
const idle = {
  kind: 'focus', status: 'idle', plannedMs: 40 * MINUTE, elapsedMs: 0, resumedAt: null, startedAt: null,
  lastSeenAt: null, completedInCycle: 2,
};
const started = at + 60 * MINUTE;
const running = { ...idle, status: 'running', resumedAt: started, startedAt: started, lastSeenAt: started + 6 * MINUTE };
const paused = { ...idle, status: 'paused', elapsedMs: 9 * MINUTE, startedAt: started, lastSeenAt: started + 9 * MINUTE };

const user = { settings, tasks, activeTaskId: 't1', history: [oldRecord] };
const v1 = (over: object = {}) => JSON.stringify({ version: 1, ...user, timer: idle, ...over });
const v1Backup = (over: object = {}) =>
  JSON.stringify({ format: 'pomodoro-backup', version: 1, exportedAt: '2026-03-10T12:00:00.000Z', ...user, ...over });

const converted = {
  settings: {
    delayMinutes: 3, quickBreakMinutes: 3, shortStart: false, autoStart: true, muted: true, theme: 'dark',
    balloon: true, timeUp: true, repeatSound: true, lowerVolume: true,
  },
  profiles: [
    { id: 'standard', name: 'Standard', focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20, longBreakInterval: 3 },
  ],
  activeProfileId: 'standard',
  presets: [
    { id: 't1', name: tasks[0]!.name, blocks: 2, profileId: 'standard' },
    { id: 't2', name: 'Already done', blocks: 7, profileId: 'standard' },
    { id: 't3', name: 'No estimate, "quoted"', blocks: 4, profileId: 'standard' },
  ],
  loadedPresetId: 't1',
  history: [{ ...oldRecord, kind: 'focus' }],
};

const openWith = async (text: string, change: (device: FakeDevice) => void = () => undefined) => {
  const device = new FakeDevice();
  device.stored = text;
  change(device);
  const app = await device.open();
  await app.whenSaved();
  return { device, app };
};

describe('F15 converting data from version 1.0.0', () => {
  it('P-F15-01 converts durations, tasks, active task, history and settings', async () => {
    const { device, app } = await openWith(v1());
    expect(app.state.data).toEqual({
      ...converted,
      timer: expect.anything(),
      device: { trayHintShown: false, checkUpdates: false, lastUpdateCheckAt: null },
    });
    expect(app.state.notice).toBeNull();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', run: 1, doneInRun: 0, completedInCycle: 0 });
    expect(app.timeLeft).toBe('40:00');
    expect(app.plannedBlocks).toBe(2);
    expect(JSON.parse(device.stored!)).toMatchObject({ version: 2, loadedPresetId: 't1' });
    expect(device.aside).toEqual([]);
  });

  it.each([
    ['running', running, 6],
    ['paused', paused, 9],
  ])('P-F15-01 a %s focus block in progress is saved as interrupted', async (_label, block, minutes) => {
    const { app } = await openWith(v1({ timer: block }));
    expect(history(app)).toHaveLength(2);
    expect(history(app)[1]).toMatchObject({
      startedAt: started, status: 'interrupted', actualMs: minutes * MINUTE, kind: 'focus', taskId: 't1',
    });
    expect(timer(app).status).toBe('idle');
  });

  it('P-F15-01 a break in progress leaves no record', async () => {
    const { app } = await openWith(v1({ timer: { ...running, kind: 'shortBreak', plannedMs: 8 * MINUTE } }));
    expect(history(app)).toHaveLength(1);
  });

  it('P-F15-01 no tasks and no active task give no presets', async () => {
    const { app } = await openWith(v1({ tasks: [], activeTaskId: null, history: [] }));
    expect(app.state.data.presets).toEqual([]);
    expect(app.preset).toBeNull();
    expect(app.profile.focusMinutes).toBe(40);
  });

  it.each([
    ['cut off', v1().slice(0, 80)],
    ['a setting out of range', v1({ settings: { ...settings, focusMinutes: 0 } })],
    ['tasks that are not a list', v1({ tasks: 5 })],
  ])('P-F15-01 a damaged v1 file (%s) is set aside, not lost', async (_label, text) => {
    const { device, app } = await openWith(text);
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: 'copy-1' });
    expect(device.aside).toEqual([text]);
    expect(app.state.data.presets).toEqual([]);
    expect(history(app)).toEqual([]);
  });

  it('P-F15-02 keeps a copy of the old file before converting, once', async () => {
    const text = v1();
    const { device } = await openWith(text);
    expect(device.copies).toEqual([{ label: 'v1', text }]);
    await (await device.open()).whenSaved();
    expect(device.copies).toHaveLength(1);
  });

  it('P-F15-02 version 2 data and a new install need no copy', async () => {
    const { device, app } = await open();
    addPreset(app);
    await app.whenSaved();
    await device.open();
    expect(device.copies).toEqual([]);
  });

  it('P-F15-02 if the copy fails, the app works, does not save, and says so', async () => {
    const text = v1();
    const { device, app } = await openWith(text, (d) => (d.failKeepCopy = true));
    expect(app.state.notice).toEqual({ type: 'copyFailed' });
    expect(app.state.data.presets).toEqual(converted.presets);
    app.start();
    device.jump(app, MINUTE);
    expect(app.timeLeft).toBe('39:00');
    addPreset(app);
    await app.whenSaved();
    expect(device.stored).toBe(text);
    expect(device.saves).toBe(0);
    expect(app.state.notice).toEqual({ type: 'copyFailed' });
  });

  it('P-F15-03 a version 1 backup is read and converted the same way', async () => {
    const { device, app } = await open();
    const result = app.readBackup(v1Backup());
    expect(result).toEqual({ ok: true, data: converted });
    if (!result.ok) return;
    app.start();
    device.jump(app, MINUTE);
    app.restore(result.data);
    expect(history(app)).toEqual(converted.history); // the block in progress is discarded
    expect(app.state.data.presets).toEqual(converted.presets);
    expect(app.state.data.loadedPresetId).toBe('t1');
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', fresh: true, run: 1, doneInRun: 0 });
    expect(app.timeLeft).toBe('40:00');
  });

  it('P-F15-03 importing makes a fresh start, with a short start when the backup has it ticked', async () => {
    const source = await open();
    source.app.setShortStart(true);
    const { device, app } = await open();
    app.start();
    app.quickBreak();
    device.jump(app, MINUTE);
    const result = app.readBackup(source.app.exportBackup());
    if (!result.ok) throw new Error(result.error);
    app.restore(result.data);
    expect(history(app)).toEqual([]);
    expect(timer(app)).toMatchObject({ kind: 'shortStart', status: 'idle', fresh: true, waitingFocus: null });
  });

  it('P-F15-03 a damaged version 1 backup is refused', async () => {
    const { app } = await open();
    expect(app.readBackup(v1Backup({ tasks: 'none' }))).toEqual({ ok: false, error: 'invalidData' });
    expect(app.state.data.presets).toEqual([]);
  });

  it('P-F15-05 every place declares the same version, below 1.0', () => {
    const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const { version } = JSON.parse(read('package.json'));
    expect(version).toMatch(/^0\.\d+\.\d+$/);
    // Without a version of its own, Tauri takes the one in Cargo.toml.
    const tauri = JSON.parse(read('src-tauri/tauri.conf.json')).version as string | undefined;
    expect([undefined, version, '../package.json']).toContain(tauri);
    expect(read('src-tauri/Cargo.toml')).toContain(`\nversion = "${version}"\n`);
  });
});

describe('F15 the copy in the web version', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const stub = () => {
    const items = new Map<string, string>([['pomodoro.data', 'old']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    });
    return items;
  };

  it('P-F15-02 keeps the old text under pomodoro.data.v1-<time> and leaves it in place', async () => {
    const items = stub();
    const name = await webPlatform.storage.keepCopy('v1');
    expect(name.startsWith('pomodoro.data.v1-')).toBe(true);
    expect(items.get(name)).toBe('old');
    expect(items.get('pomodoro.data')).toBe('old');
  });

  it('P-F15-02 never overwrites an earlier copy, even at the same moment', async () => {
    const items = stub();
    vi.spyOn(Date, 'now').mockReturnValue(at);
    vi.useFakeTimers({ now: at });
    const first = await webPlatform.storage.keepCopy('v1');
    items.set('pomodoro.data', 'newer');
    const second = await webPlatform.storage.keepCopy('v1');
    vi.useRealTimers();
    expect(second).not.toBe(first);
    expect([items.get(first), items.get(second)]).toEqual(['old', 'newer']);
  });
});
