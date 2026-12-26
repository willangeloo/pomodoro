import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { balloonAt } from '../../src/core/popup';
import { FakeDevice, MINUTE, openWindows, standard } from './helpers';

/** Runs the current block, not yet started, until `leftMs` are left. */
const runUntilLeft = (device: FakeDevice, app: App, minutes: number, leftMs: number) => {
  app.start();
  device.jump(app, minutes * MINUTE - leftMs - 1000);
  device.jump(app, 1000);
};
const showing = async () => {
  const { device, app } = await openWindows();
  runUntilLeft(device, app, 25, 90_000);
  return { device, app };
};

describe('F14 balloon', () => {
  it.each([
    [25, 90_000],
    [50, 150_000],
    [10, 30_000],
    [5, 30_000],
    [1, 30_000],
    [11, 60_000],
    [180, 540_000],
  ])('P-F18-01 a %d minute block gets it with %d ms left', (minutes, left) => {
    expect(balloonAt(minutes * MINUTE)).toBe(left);
  });

  it('P-F18-01 appears exactly when that much is left, not before', async () => {
    const { device, app } = await openWindows();
    app.start();
    device.jump(app, 25 * MINUTE - 91_000);
    expect(device.popup.views).toEqual([]);
    device.jump(app, 1000);
    expect(device.popup.views).toEqual(['balloon']);
  });

  it('P-F18-04 has the content of the mini-player and counts down live', async () => {
    const { device, app } = await showing();
    expect(device.popup.shown).toMatchObject({
      view: 'balloon', theme: 'system', kind: 'focus', status: 'running', timeLeft: '01:30',
      run: 1, doneInRun: 0, plannedBlocks: 4, delayMinutes: 3, canDelay: true, canQuickBreak: true,
    });
    device.pass(app, 2000);
    expect(device.popup.shown?.timeLeft).toBe('01:28');
    expect(device.popup.views).toEqual(['balloon']);
  });

  it.each([
    [5, 30_000, 5000],
    [10, 30_000, 5000],
    [11, 60_000, 10_000],
    [25, 90_000, 10_000],
  ])('P-F18-03 for a %d minute block (balloon at %d ms) it stays %d ms', async (minutes, left, stays) => {
    const { device, app } = await openWindows();
    app.editProfile('standard', standard({ focusMinutes: minutes }));
    runUntilLeft(device, app, minutes, left);
    device.pass(app, stays - 250);
    expect(device.popup.view).toBe('balloon');
    device.pass(app, 500);
    expect(device.popup.view).toBeNull();
  });

  it('P-F18-02 appears for a break too', async () => {
    const { device, app } = await openWindows();
    device.runBlock(app, 25);
    device.send(app, 'close');
    runUntilLeft(device, app, 5, 30_000);
    expect(device.popup.shown).toMatchObject({ view: 'balloon', kind: 'shortBreak' });
  });

  it('P-F18-03 stays while the pointer is on it, and closes 0.5 s after the pointer left', async () => {
    const { device, app } = await showing();
    device.send(app, 'popupEnter');
    device.pass(app, 20_000);
    expect(device.popup.view).toBe('balloon');
    device.send(app, 'popupLeave');
    device.pass(app, 250);
    expect(device.popup.view).toBe('balloon');
    device.pass(app, 500);
    expect(device.popup.view).toBeNull();
  });

  it('P-F18-03 a pointer that left early does not shorten its time', async () => {
    const { device, app } = await showing();
    device.send(app, 'popupEnter');
    device.pass(app, 1000);
    device.send(app, 'popupLeave');
    device.pass(app, 8000);
    expect(device.popup.view).toBe('balloon');
    device.pass(app, 1500);
    expect(device.popup.view).toBeNull();
  });

  it('P-F18-02 closes when the window comes to the front, and forgets the pointer', async () => {
    const { device, app } = await showing();
    device.send(app, 'popupEnter');
    device.inFront = true;
    device.send(app, 'windowChanged');
    expect(device.popup.view).toBeNull();
    device.inFront = false;
    device.jump(app, 90_000);
    device.send(app, 'close');
    runUntilLeft(device, app, 5, 30_000);
    device.pass(app, 6000);
    expect(device.popup.view).toBeNull();
  });

  it('P-F18-02 in front at that moment: it does not come later', async () => {
    const { device, app } = await openWindows();
    device.inFront = true;
    runUntilLeft(device, app, 25, 90_000);
    device.inFront = false;
    device.send(app, 'windowChanged');
    device.pass(app, 5000);
    expect(device.popup.views).toEqual([]);
  });

  it.each([
    ['P-F18-07 the setting is off', (app: App) => void app.updateSettings({ balloon: false })],
    ['P-F18-02 it is a short start', (app: App) => app.setShortStart(true)],
  ])('%s: no balloon', async (_label, prepare) => {
    const { device, app } = await openWindows();
    prepare(app);
    const minutes = app.state.data.timer.plannedMs / MINUTE;
    runUntilLeft(device, app, minutes, 20_000);
    expect(device.popup.views).toEqual([]);
  });

  it('P-F18-05 a paused block does not trigger it', async () => {
    const { device, app } = await openWindows();
    app.start();
    device.jump(app, 23 * MINUTE);
    app.pause();
    device.pass(app, MINUTE);
    expect(device.popup.views).toEqual([]);
    app.start();
    device.pass(app, 30_000);
    expect(device.popup.views).toEqual(['balloon']);
  });

  it('P-F18-05 after Delay it appears again, worked out from the new length', async () => {
    const { device, app } = await showing();
    device.send(app, 'delay');
    expect(app.timeLeft).toBe('04:30');
    device.pass(app, 15_000);
    expect(device.popup.view).toBeNull();
    device.pass(app, 4 * MINUTE + 15_000 - 90_000 - 250);
    expect(device.popup.views).toEqual(['balloon']);
    device.pass(app, 250);
    expect(device.popup.views).toEqual(['balloon', 'balloon']);
  });

  it('P-F18-02 without the small window nothing is attempted', async () => {
    const device = new FakeDevice().windows();
    device.deps.popup = null;
    const app = await device.open();
    runUntilLeft(device, app, 25, 90_000);
    expect(device.popup.views).toEqual([]);
    expect(device.notifications).toEqual([]);
  });
});
