import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { formatTime } from '../../src/core/timer';
import { en } from '../../src/i18n/en';
import { FakeDevice, MINUTE } from './helpers';

const open = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  return { device, app };
};
const timer = (app: App) => app.state.data.timer;
const history = (app: App) => app.state.data.history;

describe('F1 timer', () => {
  it('P-F1-01 a new install is an idle 25:00 focus block', async () => {
    const { app } = await open();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', plannedMs: 25 * MINUTE, completedInCycle: 0 });
    expect(app.timeLeft).toBe('25:00');
    expect(history(app)).toEqual([]);
  });

  it('P-F1-01 stays at 25:00 while not started, however long it waits', async () => {
    const { device, app } = await open();
    device.jump(app, 60 * MINUTE);
    expect(app.timeLeft).toBe('25:00');
    expect(timer(app).status).toBe('idle');
  });

  it('P-F1-01 a failed first save does not change the initial state', async () => {
    const device = new FakeDevice();
    device.failSave = true;
    const app = await device.open();
    await app.whenSaved();
    expect(app.timeLeft).toBe('25:00');
    expect(timer(app).status).toBe('idle');
  });

  it('P-F1-02 start counts down second by second', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 1000);
    expect(app.timeLeft).toBe('24:59');
    device.jump(app, 1000);
    expect(app.timeLeft).toBe('24:58');
    expect(timer(app).status).toBe('running');
  });

  it.each([
    [25 * MINUTE, '25:00'],
    [9 * MINUTE + 5000, '09:05'],
    [59_001, '01:00'],
    [1, '00:01'],
    [0, '00:00'],
    [90 * MINUTE, '90:00'],
  ])('P-F1-02 formats %i ms as %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });

  it('P-F1-02 starting again while running does not restart the block', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app.start();
    expect(app.timeLeft).toBe('24:00');
  });

  it('P-F1-03 pause stops the countdown and resume continues it', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 5 * MINUTE);
    app.pause();
    device.jump(app, 60 * MINUTE);
    expect(app.timeLeft).toBe('20:00');
    expect(timer(app).status).toBe('paused');
    app.start();
    device.jump(app, MINUTE);
    expect(app.timeLeft).toBe('19:00');
  });

  it('P-F1-03 toggle pauses and resumes without losing part seconds', async () => {
    const { device, app } = await open();
    app.toggle();
    for (let i = 0; i < 4; i++) {
      device.jump(app, 500);
      app.toggle();
      device.jump(app, 10_000);
      app.toggle();
    }
    expect(app.timeLeft).toBe('24:58');
  });

  it('P-F1-03 pausing an idle block changes nothing', async () => {
    const { app } = await open();
    app.pause();
    expect(timer(app).status).toBe('idle');
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F1-04 every 4th completed focus block is followed by a long break', async () => {
    const { device, app } = await open();
    for (let n = 1; n <= 4; n++) {
      device.runBlock(app, 25);
      const kind = n === 4 ? 'longBreak' : 'shortBreak';
      expect(timer(app)).toMatchObject({ kind, status: 'idle', completedInCycle: n });
      expect(app.timeLeft).toBe(n === 4 ? '15:00' : '05:00');
      device.runBlock(app, n === 4 ? 15 : 5);
      expect(timer(app).kind).toBe('focus');
    }
    expect(timer(app).completedInCycle).toBe(0);
  });

  it('P-F1-04 follows another long-break interval', async () => {
    const { device, app } = await open();
    app.updateSettings({ longBreakInterval: 2 });
    device.runBlock(app, 25);
    expect(timer(app).kind).toBe('shortBreak');
    device.runBlock(app, 5);
    device.runBlock(app, 25);
    expect(timer(app).kind).toBe('longBreak');
  });

  it('P-F1-04 a skipped focus block does not count towards the long break', async () => {
    const { device, app } = await open();
    app.updateSettings({ longBreakInterval: 2 });
    device.runBlock(app, 25);
    app.skip();
    app.start();
    device.jump(app, MINUTE);
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', completedInCycle: 1 });
  });

  it('P-F1-05 skip moves from each block type to the next, idle', async () => {
    const { device, app } = await open();
    app.start();
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'idle' });
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle' });
    app.updateSettings({ longBreakInterval: 2 });
    for (const minutes of [25, 5, 25]) device.runBlock(app, minutes);
    expect(timer(app).kind).toBe('longBreak');
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', completedInCycle: 0 });
  });

  it('P-F1-05 skip works on a paused block', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app.pause();
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'idle' });
    expect(app.timeLeft).toBe('05:00');
  });

  it('P-F1-05 skipping a never-started block records nothing and alerts nothing', async () => {
    const { device, app } = await open();
    app.skip();
    await app.whenSaved();
    expect(history(app)).toEqual([]);
    expect(device.sounds).toBe(0);
    expect(device.notifications).toEqual([]);
    expect(app.state.alert).toBeNull();
  });

  it.each(['running', 'paused'])('P-F1-06 reset while %s restores the full block, idle', async (status) => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 3 * MINUTE);
    if (status === 'paused') app.pause();
    app.reset();
    device.jump(app, MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle' });
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F1-06 reset of a break stays on the break', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    app.start();
    device.jump(app, MINUTE);
    app.reset();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', completedInCycle: 1 });
    expect(app.timeLeft).toBe('05:00');
  });

  it('P-F1-06 reset of an idle block records nothing', async () => {
    const { app } = await open();
    app.reset();
    expect(timer(app).status).toBe('idle');
    expect(history(app)).toEqual([]);
  });

  it.each([
    ['focusMinutes', 1], ['focusMinutes', 90],
    ['shortBreakMinutes', 1], ['shortBreakMinutes', 90],
    ['longBreakMinutes', 1], ['longBreakMinutes', 90],
    ['longBreakInterval', 2], ['longBreakInterval', 10],
  ] as const)('P-F1-07 accepts %s = %d', async (key, value) => {
    const { app } = await open();
    expect(app.updateSettings({ [key]: value })).toBe(true);
    expect(app.state.data.settings[key]).toBe(value);
  });

  it.each([
    ['focusMinutes', 0], ['focusMinutes', 91], ['focusMinutes', 2.5], ['focusMinutes', NaN],
    ['shortBreakMinutes', 0], ['shortBreakMinutes', 91],
    ['longBreakMinutes', 0], ['longBreakMinutes', 91],
    ['longBreakInterval', 1], ['longBreakInterval', 11], ['longBreakInterval', 3.5],
  ] as const)('P-F1-07 refuses %s = %d and keeps the old value', async (key, value) => {
    const { app } = await open();
    const before = { ...app.state.data.settings };
    expect(app.updateSettings({ [key]: value })).toBe(false);
    expect(app.state.data.settings).toEqual(before);
  });

  it('P-F1-07 a new duration applies to an idle block, not to a started one', async () => {
    const { device, app } = await open();
    app.updateSettings({ focusMinutes: 40 });
    expect(app.timeLeft).toBe('40:00');
    app.start();
    device.jump(app, MINUTE);
    app.updateSettings({ focusMinutes: 10 });
    expect(app.timeLeft).toBe('39:00');
    app.reset();
    expect(app.timeLeft).toBe('10:00');
  });

  it('P-F1-08 one late tick shows the correct time', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 17 * MINUTE + 30_000);
    expect(app.timeLeft).toBe('07:30');
  });

  it('P-F1-08 a tick long after the end completes the block once, without extra duration', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 3 * 60 * MINUTE);
    app.tick();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'idle', completedInCycle: 1 });
    expect(history(app)).toHaveLength(1);
    expect(history(app)[0]).toMatchObject({ actualMs: 25 * MINUTE, status: 'completed' });
  });

  it('P-F1-08 ticks without elapsed time do not count down', async () => {
    const { app } = await open();
    app.start();
    for (let i = 0; i < 100; i++) app.tick();
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F1-10 the window title shows time and block while running', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 12 * MINUTE + 26_000);
    expect(device.titles.at(-1)).toBe('12:34 · Focus');
    expect(device.titles.at(-1)).toBe(en.title('12:34', en.block.focus));
  });

  it('P-F1-10 the title names a running break', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    app.start();
    expect(device.titles.at(-1)).toBe('05:00 · Short break');
  });

  it.each(['pause', 'reset'] as const)('P-F1-10 after %s the title is the app name only', async (action) => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app[action]();
    expect(device.titles.at(-1)).toBe(en.appName);
  });

  it('P-F1-12 auto-start is off by default', async () => {
    const { device, app } = await open();
    expect(app.state.data.settings.autoStart).toBe(false);
    device.runBlock(app, 25);
    expect(timer(app).status).toBe('idle');
  });

  it('P-F1-12 when on, the next block starts by itself', async () => {
    const { device, app } = await open();
    app.updateSettings({ autoStart: true });
    device.runBlock(app, 25);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
    device.jump(app, 5 * MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
  });

  it.each([
    ['running', 'running'],
    ['idle', 'idle'],
  ])('P-F1-12 with auto-start, skipping a %s block leaves the next one %s', async (before, after) => {
    const { app } = await open();
    app.updateSettings({ autoStart: true });
    if (before === 'running') app.start();
    app.skip();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: after });
  });
});
