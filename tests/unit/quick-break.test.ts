import { describe, expect, it } from 'vitest';
import { today } from '../../src/core/stats';
import { en } from '../../src/i18n/en';
import { counter, history, MINUTE, open, standard, timer } from './helpers';

/** A focus block with 10 minutes done and 15 left, then a quick break. */
const inQuickBreak = async (autoStart = false) => {
  const { device, app } = await open();
  app.updateSettings({ autoStart });
  app.start();
  device.jump(app, 10 * MINUTE);
  const stopped = device.time;
  app.quickBreak();
  return { device, app, stopped };
};

describe('F13 quick break', () => {
  it('P-F13-01 is 3 minutes by default; 3, 4 and 5 are accepted and saved', async () => {
    const { device, app } = await open();
    expect(app.state.data.settings.quickBreakMinutes).toBe(3);
    for (const quickBreakMinutes of [4, 5] as const) expect(app.updateSettings({ quickBreakMinutes })).toBe(true);
    await app.whenSaved();
    const again = await device.open();
    again.start();
    again.quickBreak();
    expect(again.timeLeft).toBe('05:00');
  });

  it.each([2, 6, 4.5])('P-F13-01 refuses %d minutes', async (value) => {
    const { app } = await open();
    expect(app.updateSettings({ quickBreakMinutes: value as 3 })).toBe(false);
    expect(app.state.data.settings.quickBreakMinutes).toBe(3);
  });

  it.each(['running', 'paused'])('P-F13-02 stops a %s focus block and starts at once', async (status) => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 10 * MINUTE);
    if (status === 'paused') app.pause();
    expect(app.canQuickBreak).toBe(true);
    app.quickBreak();
    expect(timer(app)).toMatchObject({ kind: 'quickBreak', status: 'running' });
    expect(app.timeLeft).toBe('03:00');
    expect(timer(app).waitingFocus).toMatchObject({ kind: 'focus' });
    expect(app.blockInProgress).toBe(true);
    expect(device.titles.at(-1)).toBe(en.title('03:00', 'Quick break'));
  });

  it.each(['idle focus', 'break', 'short start', 'quick break'])('P-F13-02 is not available in: %s', async (where) => {
    const { device, app } = await open();
    if (where === 'break') {
      device.runBlock(app, 25);
      app.start();
    }
    if (where === 'short start') {
      app.setShortStart(true);
      app.start();
    }
    if (where === 'quick break') {
      app.start();
      app.quickBreak();
      device.jump(app, MINUTE);
    }
    const before = structuredClone(app.state.data);
    expect(app.canQuickBreak).toBe(false);
    app.quickBreak();
    expect(app.state.data).toEqual(before);
  });

  it('P-F13-02 pressed when time is already up, there is no quick break', async () => {
    const { device, app } = await open();
    app.start();
    device.time += 30 * MINUTE;
    app.quickBreak();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', waitingFocus: null });
    expect(history(app)).toMatchObject([{ status: 'completed' }]);
  });

  it('P-F13-03 ends with sound, notification and alert; focus is back with the time it had', async () => {
    const { device, app } = await inQuickBreak();
    device.jump(app, 3 * MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'paused', waitingFocus: null });
    expect(app.timeLeft).toBe('15:00');
    expect(app.state.alert).toEqual({ ended: 'quickBreak', next: 'focus', nextMs: 15 * MINUTE });
    expect(device.sounds).toBe(1);
    expect(device.notifications).toEqual([{ title: 'Quick break finished', body: 'Next: Focus (15:00)' }]);
    device.jump(app, MINUTE);
    expect(app.timeLeft).toBe('15:00');
  });

  it('P-F13-03 with auto-start the focus block goes on by itself', async () => {
    const { device, app } = await inQuickBreak(true);
    device.jump(app, 3 * MINUTE);
    device.jump(app, MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(app.timeLeft).toBe('14:00');
  });

  it('P-F13-04 Leap continues the focus block at once, silently', async () => {
    const { device, app } = await inQuickBreak();
    device.jump(app, MINUTE);
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running', waitingFocus: null });
    expect(app.timeLeft).toBe('15:00');
    expect(history(app)).toEqual([]);
    expect([device.sounds, device.notifications.length, app.state.alert]).toEqual([0, 0, null]);
  });

  it('P-F13-04 Leap also leaves a reset quick break', async () => {
    const { app } = await inQuickBreak();
    app.reset();
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(app.timeLeft).toBe('15:00');
  });

  it('P-F13-05 is not saved, adds no focus time, changes no counter; focus can be completed', async () => {
    const { device, app, stopped } = await inQuickBreak();
    device.jump(app, 3 * MINUTE);
    expect(history(app)).toEqual([]);
    expect(counter(app)).toBe('Run 1 · 0 / 4');
    expect(timer(app).completedInCycle).toBe(0);
    app.start();
    device.jump(app, 15 * MINUTE);
    expect(history(app)).toMatchObject([
      { startedAt: stopped - 10 * MINUTE, status: 'completed', plannedMs: 25 * MINUTE, actualMs: 25 * MINUTE, kind: 'focus' },
    ]);
    expect(today(history(app), device.time)).toMatchObject({ blocks: 1, minutes: 25 });
    expect(counter(app)).toBe('Run 1 · 1 / 4');
  });

  it('P-F13-05 the waiting focus block keeps its length when the profile changes', async () => {
    const { app } = await inQuickBreak();
    app.editProfile('standard', standard({ focusMinutes: 60 }));
    app.leap();
    expect(app.timeLeft).toBe('15:00');
  });

  it('P-F13-06 Reset restarts the quick break, not the focus block', async () => {
    const { device, app } = await inQuickBreak();
    device.jump(app, 2 * MINUTE);
    app.reset();
    expect(timer(app)).toMatchObject({ kind: 'quickBreak', status: 'idle' });
    expect(app.timeLeft).toBe('03:00');
    expect(app.blockInProgress).toBe(true);
    expect(history(app)).toEqual([]);
    app.start();
    device.jump(app, 3 * MINUTE);
    expect(timer(app).kind).toBe('focus');
    expect(app.timeLeft).toBe('15:00');
  });

  it('P-F13-06 Reset removes a delay from the quick break', async () => {
    const { app } = await inQuickBreak();
    app.delay();
    expect(app.timeLeft).toBe('06:00');
    app.reset();
    expect(app.timeLeft).toBe('03:00');
    expect(timer(app)).toMatchObject({ addedMs: 0 });
    expect(timer(app).waitingFocus).not.toBeNull();
  });

  it.each(['running', 'reset'])('P-F13-07 closing during a %s quick break saves the focus block as interrupted', async (how) => {
    const { device, app, stopped } = await inQuickBreak();
    device.jump(app, MINUTE);
    if (how === 'reset') app.reset();
    await app.whenSaved();
    device.time += 60 * MINUTE;
    const again = await device.open();
    expect(history(again)).toMatchObject([{ status: 'interrupted', actualMs: 10 * MINUTE, endedAt: stopped }]);
    expect(timer(again)).toMatchObject({ kind: 'focus', status: 'idle', waitingFocus: null });
  });
});

describe('F12 delay after a quick break', () => {
  it('P-F12-05 the focus block is never dropped: it waits again with the time it has left', async () => {
    const { device, app } = await inQuickBreak(true);
    device.jump(app, 3 * MINUTE);
    device.jump(app, 20_000);
    app.delayEnded();
    expect(timer(app)).toMatchObject({ kind: 'quickBreak', status: 'running' });
    expect(app.timeLeft).toBe('03:00');
    expect(history(app)).toEqual([]);
    device.jump(app, 3 * MINUTE);
    expect(app.timeLeft).toBe('14:40');
  });

  it('P-F12-05 after 60 seconds the focus block just goes on', async () => {
    const { device, app } = await inQuickBreak(true);
    device.jump(app, 3 * MINUTE);
    device.jump(app, 61_000);
    app.delayEnded();
    expect(timer(app).kind).toBe('focus');
  });

  it('P-F12-04 without auto-start the quick break goes on and focus keeps its time', async () => {
    const { device, app } = await inQuickBreak();
    device.jump(app, 3 * MINUTE);
    app.delayEnded();
    expect(timer(app)).toMatchObject({ kind: 'quickBreak', status: 'running' });
    app.leap();
    expect(app.timeLeft).toBe('15:00');
  });
});
