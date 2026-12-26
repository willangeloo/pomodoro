import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { today } from '../../src/core/stats';
import { addPreset, counter, cycles, history, MINUTE, open, standard, timer } from './helpers';

const running = async (minutes = 1) => {
  const { device, app } = await open();
  app.start();
  device.jump(app, minutes * MINUTE);
  return { device, app };
};
/** The first focus block has just ended; its alert is showing. */
const ended = async (autoStart = false) => {
  const { device, app } = await open();
  app.updateSettings({ autoStart });
  const startedAt = device.time;
  device.runBlock(app, 25);
  return { device, app, startedAt };
};
/** A focus block 1 minute past its original 25, made longer by Delay. */
const past = async () => {
  const { device, app } = await open();
  app.start();
  app.delay();
  device.jump(app, 26 * MINUTE);
  return { device, app };
};
const expectNoOffer = (app: App) => {
  const before = structuredClone(app.state.data);
  expect(app.canDelayEnded).toBe(false);
  app.delayEnded();
  expect(app.state.data).toEqual(before);
};

describe('F12 delay', () => {
  it('P-F12-01 the delay is 3 minutes by default; 3, 4 and 5 are accepted and saved', async () => {
    const { device, app } = await open();
    expect(app.state.data.settings.delayMinutes).toBe(3);
    for (const delayMinutes of [4, 5] as const) expect(app.updateSettings({ delayMinutes })).toBe(true);
    await app.whenSaved();
    expect((await device.open()).state.data.settings.delayMinutes).toBe(5);
  });

  it.each([0, 2, 6, 3.5, NaN])('P-F12-01 refuses a delay of %d minutes', async (value) => {
    const { app } = await open();
    expect(app.updateSettings({ delayMinutes: value as 3 })).toBe(false);
    expect(app.state.data.settings.delayMinutes).toBe(3);
  });

  it.each(['running', 'paused'])('P-F12-02 adds the time to a %s block', async (status) => {
    const { app } = await running();
    if (status === 'paused') app.pause();
    expect(app.canDelay).toBe(true);
    app.delay();
    expect(app.timeLeft).toBe('27:00');
    expect(timer(app)).toMatchObject({ status, plannedMs: 28 * MINUTE, addedMs: 3 * MINUTE });
  });

  it('P-F12-02 works on a break, with the length from the settings', async () => {
    const { app } = await ended();
    app.updateSettings({ delayMinutes: 5 });
    app.start();
    app.delay();
    expect(app.timeLeft).toBe('10:00');
  });

  it('P-F12-02 does nothing before the block has started', async () => {
    const { app } = await open();
    expect(app.canDelay).toBe(false);
    app.delay();
    expect(timer(app)).toMatchObject({ plannedMs: 25 * MINUTE, addedMs: 0, status: 'idle' });
  });

  it('P-F12-02 pressed when time is already up, it does not change the finished block', async () => {
    const { device, app } = await running();
    device.time += 30 * MINUTE;
    app.delay();
    expect(history(app)).toMatchObject([{ status: 'completed', plannedMs: 25 * MINUTE }]);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', plannedMs: 5 * MINUTE });
  });

  it('P-F12-03 more than once, up to exactly 180 minutes', async () => {
    const { device, app } = await open();
    app.editProfile('standard', standard({ focusMinutes: 90 }));
    app.updateSettings({ delayMinutes: 5 });
    app.start();
    for (let i = 0; i < 18; i++) app.delay();
    expect(timer(app).plannedMs).toBe(180 * MINUTE);
    expect(app.canDelay).toBe(false);
    app.delay();
    expect(timer(app).plannedMs).toBe(180 * MINUTE);
    device.jump(app, 180 * MINUTE);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.notice).toBeNull();
    expect(history(again)).toMatchObject([{ status: 'completed', plannedMs: 180 * MINUTE, actualMs: 180 * MINUTE }]);
  });

  it('P-F12-03 is disabled when the block would pass 180 minutes', async () => {
    const { app } = await open();
    app.editProfile('standard', standard({ focusMinutes: 89 }));
    app.updateSettings({ delayMinutes: 5 });
    app.start();
    for (let i = 0; i < 18; i++) app.delay();
    expect(timer(app).plannedMs).toBe(179 * MINUTE);
    expect(app.canDelay).toBe(false);
  });

  it('P-F12-03 a delayed 90-minute block is saved and read back after closing', async () => {
    const { device, app } = await open();
    app.editProfile('standard', standard({ focusMinutes: 90 }));
    app.start();
    app.delay();
    device.jump(app, MINUTE);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.notice).toBeNull();
    expect(history(again)).toMatchObject([{ status: 'interrupted', plannedMs: 93 * MINUTE, actualMs: MINUTE }]);
    expect(again.timeLeft).toBe('90:00');
  });
});

describe('F12 delay in the end alert', () => {
  it('P-F12-04 the ended block goes on; record and counters go back', async () => {
    const { device, app } = await ended();
    device.jump(app, 10 * MINUTE);
    expect(app.canDelayEnded).toBe(true);
    app.delayEnded();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running', completedInCycle: 0 });
    expect(counter(app)).toBe('Run 1 · 0 / 4');
    expect(app.timeLeft).toBe('03:00');
    expect(history(app)).toEqual([]);
    expect(app.state.alert).toBeNull();
  });

  it('P-F12-04 when it ends again it is counted once, with its full length', async () => {
    const { device, app, startedAt } = await ended();
    app.delayEnded();
    device.jump(app, 3 * MINUTE);
    expect(history(app)).toMatchObject([
      { startedAt, status: 'completed', plannedMs: 28 * MINUTE, actualMs: 28 * MINUTE },
    ]);
    expect(today(history(app), device.time)).toMatchObject({ blocks: 1, minutes: 28 });
    expect(counter(app)).toBe('Run 1 · 1 / 4');
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', addedMs: 0, completedInCycle: 1 });
    expect(device.sounds).toBe(2);
  });

  it('P-F12-04 an ended last break goes back to the run it belonged to', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 4));
    cycles(device, app, 4);
    expect(counter(app)).toBe('Run 2 · 0 / 4');
    app.delayEnded();
    expect(timer(app)).toMatchObject({ kind: 'longBreak', status: 'running', completedInCycle: 4 });
    expect(counter(app)).toBe('Run 1 · 4 / 4');
    expect(app.timeLeft).toBe('03:00');
  });

  it('P-F12-04 does nothing when no block has ended', async () => {
    const { app } = await running();
    expectNoOffer(app);
  });

  it('P-F12-05 with auto-start it is offered for 60 seconds and drops the new block', async () => {
    const { device, app } = await ended(true);
    device.jump(app, 59_000);
    expect(app.canDelayEnded).toBe(true);
    app.delayEnded();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(app.timeLeft).toBe('03:00');
    expect(history(app)).toEqual([]);
  });

  it('P-F12-05 a focus block that auto-started is dropped without a record', async () => {
    const { device, app } = await ended(true);
    device.jump(app, 5 * MINUTE);
    device.jump(app, 30_000);
    app.delayEnded();
    expect(timer(app).kind).toBe('shortBreak');
    expect(app.timeLeft).toBe('03:00');
    expect(history(app)).toHaveLength(1);
  });

  it('P-F12-05 no longer offered after 60 seconds of the next block', async () => {
    const { device, app } = await ended(true);
    device.jump(app, 61_000);
    expectNoOffer(app);
  });

  it('P-F12-05 without auto-start the 60 seconds do not apply', async () => {
    const { device, app } = await ended();
    device.jump(app, 60 * MINUTE);
    expect(app.canDelayEnded).toBe(true);
  });

  it.each([
    ['closing the alert', (app: App) => app.dismissAlert()],
    ['start', (app: App) => app.start()],
    ['leap', (app: App) => app.leap()],
    ['reset', (app: App) => app.reset()],
    ['new run', (app: App) => app.newRun()],
  ])('P-F12-05 the offer ends after %s', async (_label, act) => {
    const { app } = await ended();
    act(app);
    expect(app.state.alert).toBeNull();
    expectNoOffer(app);
  });

  it('P-F12-05 the offer ends when the auto-started block is paused', async () => {
    const { app } = await ended(true);
    app.pause();
    expectNoOffer(app);
  });

  it.each([
    ['another profile is chosen', (app: App, _id: string, profile: string) => app.selectProfile(profile)],
    ['the profile in use is edited', (app: App) => app.editProfile('standard', standard({ shortBreakMinutes: 7 }))],
    ['the planned blocks change', (app: App, id: string) => app.editPreset(id, { name: 'Write', blocks: 6, profileId: 'standard' })],
    ['the preset is deleted', (app: App, id: string) => app.deletePreset(id)],
  ])('P-F12-05 the offer ends when %s, and the alert stays', async (_label, act) => {
    const { device, app } = await open();
    app.addProfile({ ...standard(), name: 'Other' });
    const id = addPreset(app, 4);
    app.loadPreset(id);
    device.runBlock(app, 25);
    act(app, id, app.state.data.profiles.at(-1)!.id);
    expect(app.state.alert).not.toBeNull();
    expectNoOffer(app);
  });

  it('P-F12-05 the offer ends when the app closes', async () => {
    const { device, app } = await ended();
    await app.whenSaved();
    const again = await device.open();
    expectNoOffer(again);
    expect(history(again)).toHaveLength(1);
  });
});

describe('F12 ending a block after its original length', () => {
  const record = { status: 'completed', plannedMs: 28 * MINUTE, actualMs: 26 * MINUTE };

  it.each([
    ['leap', 'running'],
    ['reset', 'idle'],
  ] as const)('P-F12-06 %s counts it and goes to the break, %s', async (action, status) => {
    const { device, app } = await past();
    app[action]();
    expect(history(app)).toMatchObject([record]);
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status, completedInCycle: 1, addedMs: 0 });
    expect(app.timeLeft).toBe('05:00');
    expect(counter(app)).toBe('Run 1 · 1 / 4');
    expect(device.sounds).toBe(0);
    expect(app.state.alert).toBeNull();
  });

  it('P-F12-06 the 4th block counted this way is followed by a long break', async () => {
    const { device, app } = await open();
    cycles(device, app, 3);
    app.start();
    app.delay();
    device.jump(app, 25 * MINUTE);
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'longBreak', status: 'running' });
  });

  it.each(['newRun', 'loadPreset'])('P-F12-06 %s saves it as completed', async (how) => {
    const { app } = await past();
    if (how === 'newRun') app.newRun();
    else app.loadPreset(addPreset(app, 2));
    expect(history(app)).toMatchObject([record]);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', completedInCycle: 0 });
  });

  it('P-F12-06 closing the app saves it as completed', async () => {
    const { device, app } = await past();
    await app.whenSaved();
    expect(history(await device.open())).toMatchObject([record]);
  });

  it('P-F12-06 closing the app just after the original length saves it as completed, wherever it was paused', async () => {
    for (let pauseAt = 1; pauseAt < 30; pauseAt++) {
      const { device, app } = await running(0);
      app.delay();
      const pass = (seconds: number) => {
        for (let i = 0; i < seconds; i++) device.jump(app, 1000);
      };
      pass(pauseAt);
      app.pause();
      app.start();
      pass(25 * 60 - pauseAt + 2);
      await app.whenSaved();
      expect(history(await device.open()), `paused after ${pauseAt} s`).toMatchObject([{ status: 'completed' }]);
    }
  });

  it.each(['leap', 'reset', 'newRun', 'close'] as const)(
    'P-F12-06 also while waiting behind a quick break: %s',
    async (how) => {
      const { device, app } = await past();
      app.quickBreak();
      if (how === 'close') {
        await app.whenSaved();
        expect(history(await device.open())).toMatchObject([record]);
        return;
      }
      if (how === 'newRun') {
        app.newRun();
        expect(history(app)).toMatchObject([record]);
        return;
      }
      app[how]();
      // Leap continues the focus block; Reset restarts the quick break. Neither ends the focus block.
      expect(history(app)).toEqual([]);
      expect(timer(app).kind).toBe(how === 'leap' ? 'focus' : 'quickBreak');
    },
  );

  it('P-F12-06 one second before the original length it is interrupted', async () => {
    const { device, app } = await running(0);
    app.delay();
    device.jump(app, 25 * MINUTE - 1000);
    app.leap();
    expect(history(app)).toMatchObject([{ status: 'interrupted' }]);
    expect(timer(app).completedInCycle).toBe(0);
  });

  it('P-F12-07 before the original length, Reset removes the added time', async () => {
    const { app } = await running();
    app.delay();
    app.reset();
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', plannedMs: 25 * MINUTE, addedMs: 0 });
    expect(history(app)).toMatchObject([{ status: 'interrupted', plannedMs: 28 * MINUTE, actualMs: MINUTE }]);
  });

  it('P-F12-07 a break past its original length is reset to it', async () => {
    const { device, app } = await ended();
    app.start();
    app.delay();
    device.jump(app, 6 * MINUTE);
    app.reset();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'idle', addedMs: 0, completedInCycle: 1 });
    expect(app.timeLeft).toBe('05:00');
    expect(history(app)).toHaveLength(1);
  });

  it('P-F12-07 the added time does not carry into the next block', async () => {
    const { app } = await running();
    app.delay();
    app.leap();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', plannedMs: 5 * MINUTE, addedMs: 0 });
  });
});
