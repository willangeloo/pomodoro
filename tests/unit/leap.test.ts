import { describe, expect, it } from 'vitest';
import { counter, cycles, history, MINUTE, open, standard, timer } from './helpers';

describe('F14 leap', () => {
  it.each(['running', 'paused', 'idle'])('P-F14-01 from a %s block starts the next at once', async (status) => {
    const { device, app } = await open();
    if (status !== 'idle') app.start();
    device.jump(app, MINUTE);
    if (status === 'paused') app.pause();
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
    expect(app.timeLeft).toBe('05:00');
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
  });

  it('P-F14-01 leaping a long break goes to focus with the progress cleared', async () => {
    const { device, app } = await open();
    app.editProfile('standard', standard({ longBreakInterval: 2 }));
    device.runBlock(app, 25);
    device.runBlock(app, 5);
    device.runBlock(app, 25);
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running', completedInCycle: 0 });
  });

  it.each([false, true])('P-F14-01 time already up (auto-start %s): starts the following block, no jump', async (autoStart) => {
    const { device, app } = await open();
    app.updateSettings({ autoStart });
    app.start();
    device.time += 30 * MINUTE;
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
    expect(history(app)).toMatchObject([{ status: 'completed', actualMs: 25 * MINUTE }]);
    expect(counter(app)).toBe('Run 1 · 1 / 4');
  });

  it('P-F14-02 a focus block left this way is interrupted and not counted', async () => {
    const { device, app } = await open();
    cycles(device, app, 1);
    app.start();
    device.jump(app, 7 * MINUTE);
    app.leap();
    expect(history(app).at(-1)).toMatchObject({ status: 'interrupted', actualMs: 7 * MINUTE, kind: 'focus' });
    expect(counter(app)).toBe('Run 1 · 1 / 4');
    expect(timer(app).completedInCycle).toBe(1);
  });

  it('P-F14-02 a block that never started is not saved', async () => {
    const { app } = await open();
    app.leap();
    expect(history(app)).toEqual([]);
  });

  it.each(['reset', 'pause'] as const)('P-F14-02 %s pressed late does not change the finished block', async (action) => {
    const { device, app } = await open();
    app.start();
    device.time += 30 * MINUTE;
    app[action]();
    expect(history(app)).toMatchObject([{ status: 'completed', actualMs: 25 * MINUTE }]);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'idle' });
  });

  it('P-F14-03 is silent: no sound, notification or alert', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app.leap();
    app.leap();
    await app.whenSaved();
    expect([device.sounds, device.notifications.length, app.state.alert]).toEqual([0, 0, null]);
  });

  it('P-F14-03 closes an alert that is showing', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    app.leap();
    expect(app.state.alert).toBeNull();
    expect(device.sounds).toBe(1);
  });
});
