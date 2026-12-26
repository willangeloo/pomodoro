import { describe, expect, it } from 'vitest';
import { last7Days, thisWeek, today } from '../../src/core/stats';
import { addPreset, addProfile, counter, cycles, type FakeDevice, history, MINUTE, open, timer } from './helpers';
import type { App } from '../../src/core/app';

const edit = (app: App, id: string, blocks: number) =>
  expect(app.editPreset(id, { name: 'Write', blocks, profileId: 'standard' })).toBeNull();

/** A 6-block preset with 5 blocks done, showing the idle 6th focus block. */
const fiveDone = async () => {
  const { device, app } = await open();
  const id = addPreset(app, 6);
  app.loadPreset(id);
  cycles(device, app, 5);
  expect(counter(app)).toBe('Run 1 · 5 / 6');
  return { device, app, id };
};

const ticked = async () => {
  const { device, app } = await open();
  app.setShortStart(true);
  return { device, app };
};

const totals = (device: FakeDevice, app: App) => {
  const { blocks, minutes } = today(history(app), device.time);
  return { blocks, minutes };
};

describe('F11 runs', () => {
  it('P-F11-01 the counter shows run and completed focus blocks', async () => {
    const { device, app } = await open();
    expect(counter(app)).toBe('Run 1 · 0 / 4');
    device.runBlock(app, 25);
    expect(counter(app)).toBe('Run 1 · 1 / 4');
  });

  it('P-F11-01 an interrupted block is not counted', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 24 * MINUTE);
    app.leap();
    expect(counter(app)).toBe('Run 1 · 0 / 4');
  });

  it('P-F11-02 stays 2 / 2 in the break, then Run 2 · 0 / 2, without stopping by itself', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 2));
    app.updateSettings({ autoStart: true });
    app.start();
    for (const minutes of [25, 5, 25]) device.jump(app, minutes * MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
    expect(counter(app)).toBe('Run 1 · 2 / 2');
    device.jump(app, 5 * MINUTE);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(counter(app)).toBe('Run 2 · 0 / 2');
    // Long breaks follow the profile: the 4th block overall is the 2nd of run 2.
    for (const minutes of [25, 5, 25]) device.jump(app, minutes * MINUTE);
    expect(timer(app).kind).toBe('longBreak');
    expect(counter(app)).toBe('Run 2 · 2 / 2');
  });

  it('P-F11-02 leaping over the last break also begins run 2', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 1));
    device.runBlock(app, 25);
    expect(counter(app)).toBe('Run 1 · 1 / 1');
    app.leap();
    expect(counter(app)).toBe('Run 2 · 0 / 1');
  });

  it('P-F11-03 6 blocks on Standard: long break after the 4th, inside run 1', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 6));
    cycles(device, app, 3);
    device.runBlock(app, 25);
    expect(timer(app)).toMatchObject({ kind: 'longBreak', completedInCycle: 4 });
    expect(counter(app)).toBe('Run 1 · 4 / 6');
    device.runBlock(app, 15);
    expect(timer(app).completedInCycle).toBe(0);
    expect(counter(app)).toBe('Run 1 · 4 / 6');
    device.runBlock(app, 25);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', completedInCycle: 1 });
  });

  it('P-F11-04 a fresh start: focus, idle, run 1, nothing done, on opening the app', async () => {
    const { device, app } = await open();
    cycles(device, app, 3);
    await app.whenSaved();
    const again = await device.open();
    expect(timer(again)).toMatchObject({
      kind: 'focus', status: 'idle', fresh: true, completedInCycle: 0, run: 1, doneInRun: 0, addedMs: 0, waitingFocus: null,
    });
    expect(history(again)).toHaveLength(3);
  });

  it('P-F11-05 New run keeps preset and profile and saves the block in progress', async () => {
    const { device, app } = await open();
    const profile = addProfile(app);
    const id = addPreset(app, 6);
    app.loadPreset(id);
    app.selectProfile(profile);
    app.start();
    device.jump(app, 3 * MINUTE);
    app.newRun();
    expect(history(app)).toMatchObject([{ status: 'interrupted', actualMs: 3 * MINUTE }]);
    expect(app.state.data.loadedPresetId).toBe(id);
    expect(app.state.data.activeProfileId).toBe(profile);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', fresh: true });
    expect(app.timeLeft).toBe('50:00');
  });

  it('P-F11-05 New run in a break records nothing and clears the counters', async () => {
    const { device, app } = await open();
    cycles(device, app, 5);
    device.runBlock(app, 25);
    app.start();
    app.newRun();
    expect(history(app)).toHaveLength(6);
    expect(counter(app)).toBe('Run 1 · 0 / 4');
    expect(timer(app)).toMatchObject({ kind: 'focus', completedInCycle: 0 });
  });

  it('P-F11-05 New run during a quick break saves the waiting focus block', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 3 * MINUTE);
    app.quickBreak();
    app.newRun();
    expect(history(app)).toMatchObject([{ status: 'interrupted', actualMs: 3 * MINUTE }]);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', waitingFocus: null });
  });
});

describe('F11 planned blocks lowered to the blocks done or below', () => {
  it.each([3, 5])('P-F11-10 idle focus with 5 done, now %d planned: Run 2 at once', async (blocks) => {
    const { app, id } = await fiveDone();
    edit(app, id, blocks);
    expect(counter(app)).toBe(`Run 2 · 0 / ${blocks}`);
    edit(app, id, 6);
    expect(counter(app)).toBe('Run 2 · 0 / 6');
  });

  it('P-F11-10 a started focus block shows 3 / 3; the next focus is Run 2 · 0 / 3', async () => {
    const { device, app, id } = await fiveDone();
    app.start();
    device.jump(app, MINUTE);
    edit(app, id, 3);
    expect(counter(app)).toBe('Run 1 · 3 / 3');
    expect(app.timeLeft).toBe('24:00');
    device.jump(app, 24 * MINUTE);
    expect(counter(app)).toBe('Run 1 · 3 / 3');
    device.runBlock(app, 5);
    expect(counter(app)).toBe('Run 2 · 0 / 3');
  });

  it('P-F11-10 Reset of a started focus block at 3 / 3 gives Run 2 at once', async () => {
    const { device, app, id } = await fiveDone();
    app.start();
    device.jump(app, MINUTE);
    edit(app, id, 3);
    app.reset();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle' });
    expect(counter(app)).toBe('Run 2 · 0 / 3');
    device.runBlock(app, 25);
    expect(counter(app)).toBe('Run 2 · 1 / 3');
  });

  it('P-F11-10 in a break it shows 3 / 3 until the next focus block', async () => {
    const { device, app, id } = await fiveDone();
    device.runBlock(app, 25);
    edit(app, id, 3);
    expect(counter(app)).toBe('Run 1 · 3 / 3');
    app.leap();
    expect(counter(app)).toBe('Run 2 · 0 / 3');
  });

  it('P-F11-10 deleting the preset leaves the profile number, and the rule applies', async () => {
    const { app, id } = await fiveDone();
    app.deletePreset(id);
    expect(counter(app)).toBe('Run 2 · 0 / 4');
  });

  it('P-F11-10 raising the number while more blocks remain keeps the count', async () => {
    const { app, id } = await fiveDone();
    edit(app, id, 8);
    expect(counter(app)).toBe('Run 1 · 5 / 8');
  });
});

describe('F11 short start', () => {
  it('P-F11-06 the first block is a short start, then full focus by itself, silently', async () => {
    const { device, app } = await ticked();
    expect(timer(app)).toMatchObject({ kind: 'shortStart', status: 'idle', fresh: true });
    expect(app.timeLeft).toBe('05:00');
    device.runBlock(app, 5);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running', completedInCycle: 0 });
    expect(app.timeLeft).toBe('25:00');
    expect(app.state.alert).toBeNull();
    expect([device.sounds, device.notifications.length]).toEqual([0, 0]);
  });

  it('P-F11-06 lasts as long as the profile’s short break', async () => {
    const { app } = await ticked();
    app.selectProfile(addProfile(app, { shortBreakMinutes: 9 }));
    expect(timer(app).kind).toBe('shortStart');
    expect(app.timeLeft).toBe('09:00');
  });

  it('P-F11-06 unticked, the first block is a full focus block', async () => {
    const { app } = await ticked();
    app.setShortStart(false);
    expect(timer(app).kind).toBe('focus');
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F11-07 happens once; run 2 begins with a full focus block', async () => {
    const { device, app } = await ticked();
    app.loadPreset(addPreset(app, 1));
    expect(timer(app).kind).toBe('shortStart');
    device.runBlock(app, 5);
    device.jump(app, 25 * MINUTE);
    device.runBlock(app, 5);
    expect(counter(app)).toBe('Run 2 · 0 / 1');
    expect(timer(app).kind).toBe('focus');
  });

  it('P-F11-07 a new run has its own short start', async () => {
    const { device, app } = await ticked();
    device.runBlock(app, 5);
    app.newRun();
    expect(timer(app)).toMatchObject({ kind: 'shortStart', status: 'idle', fresh: true });
  });

  it('P-F11-08 is off on a new install and remembered after closing', async () => {
    const { device, app } = await open();
    expect(app.state.data.settings.shortStart).toBe(false);
    app.setShortStart(true);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.data.settings.shortStart).toBe(true);
    expect(timer(again).kind).toBe('shortStart');
  });

  it.each(['start', 'leap'] as const)('P-F11-08 cannot be changed after the first %s', async (action) => {
    const { app } = await open();
    app[action]();
    expect(timer(app).fresh).toBe(false);
    app.setShortStart(true);
    expect(app.state.data.settings.shortStart).toBe(false);
  });

  it('P-F11-08 Reset does not make it available again', async () => {
    const { device, app } = await ticked();
    app.start();
    device.jump(app, MINUTE);
    app.reset();
    app.setShortStart(false);
    expect(app.state.data.settings.shortStart).toBe(true);
    expect(timer(app)).toMatchObject({ kind: 'shortStart', status: 'idle', fresh: false });
  });

  it('P-F11-09 a finished short start is focus time but not a completed block', async () => {
    const { device, app } = await ticked();
    device.runBlock(app, 5);
    expect(history(app)).toMatchObject([{ kind: 'shortStart', status: 'completed', actualMs: 5 * MINUTE }]);
    expect(totals(device, app)).toEqual({ blocks: 0, minutes: 5 });
    expect(thisWeek(history(app), device.time)[2]).toMatchObject({ blocks: 0, minutes: 5 });
    expect(last7Days(history(app), device.time)[6]).toMatchObject({ blocks: 0, minutes: 5 });
    expect(counter(app)).toBe('Run 1 · 0 / 4');
    device.jump(app, 25 * MINUTE);
    expect(totals(device, app)).toEqual({ blocks: 1, minutes: 30 });
    expect(history(app)[1]).toMatchObject({ kind: 'focus' });
  });

  it.each(['reset', 'leap', 'newRun'] as const)('P-F11-09 cut short by %s it is interrupted and counts for nothing', async (action) => {
    const { device, app } = await ticked();
    app.start();
    device.jump(app, 4 * MINUTE);
    app[action]();
    expect(history(app)).toMatchObject([{ kind: 'shortStart', status: 'interrupted', actualMs: 4 * MINUTE }]);
    expect(totals(device, app)).toEqual({ blocks: 0, minutes: 0 });
  });

  it('P-F11-09 leaping a short start begins full focus', async () => {
    const { app } = await ticked();
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(history(app)).toEqual([]);
  });

  it.each([
    [4, 'interrupted', 'shortStart'],
    [6, 'completed', 'focus'],
  ] as const)('P-F11-09 Reset of a delayed short start after %d minutes: %s, then an idle %s', async (minutes, status, kind) => {
    const { device, app } = await ticked();
    app.start();
    app.delay();
    device.jump(app, minutes * MINUTE);
    app.reset();
    expect(history(app)).toMatchObject([{ kind: 'shortStart', status, actualMs: minutes * MINUTE }]);
    expect(timer(app)).toMatchObject({ kind, status: 'idle', addedMs: 0, completedInCycle: 0 });
    expect(app.timeLeft).toBe(kind === 'focus' ? '25:00' : '05:00');
  });

  it('P-F11-09 with Delay, finished once past its original length', async () => {
    const { device, app } = await ticked();
    app.start();
    app.delay();
    expect(app.timeLeft).toBe('08:00');
    device.jump(app, 6 * MINUTE);
    app.leap();
    expect(history(app)).toMatchObject([{ kind: 'shortStart', status: 'completed', actualMs: 6 * MINUTE }]);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
  });
});
