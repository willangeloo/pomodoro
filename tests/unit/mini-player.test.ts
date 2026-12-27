import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import type { DeviceEvent } from '../../src/core/popup';
import { addPreset, type FakeDevice, MINUTE, openWindows, timer } from './helpers';

const showMini = (device: FakeDevice, app: App) => {
  device.send(app, 'trayEnter');
  device.pass(app, 300);
};
const shown = async () => {
  const { device, app } = await openWindows();
  showMini(device, app);
  return { device, app };
};

describe('F17 mini-player', () => {
  it('P-F17-01 appears 0.3 s after pointing at the icon, with block, time and counter', async () => {
    const { device, app } = await openWindows();
    app.loadPreset(addPreset(app, 2));
    device.send(app, 'trayEnter');
    device.pass(app, 250);
    expect(device.popup.views).toEqual([]);
    device.pass(app, 50);
    expect(device.popup.shown).toMatchObject({
      view: 'mini', kind: 'focus', status: 'idle', timeLeft: '25:00', run: 1, doneInRun: 0, plannedBlocks: 2,
      delayMinutes: 3, canDelay: false, canQuickBreak: false, alert: null,
    });
  });

  it('P-F17-01 shows the live time', async () => {
    const { device, app } = await openWindows();
    app.start();
    showMini(device, app);
    device.pass(app, 2000);
    expect(device.popup.shown).toMatchObject({ status: 'running', timeLeft: '24:58' });
    expect(device.popup.views).toEqual(['mini']);
  });

  it('P-F17-01 a pointer that only passes over shows nothing', async () => {
    const { device, app } = await openWindows();
    device.send(app, 'trayEnter');
    device.pass(app, 200);
    device.send(app, 'trayLeave');
    device.pass(app, 1000);
    expect(device.popup.views).toEqual([]);
  });

  it('P-F17-01 also shows while the app is in front', async () => {
    const { device, app } = await openWindows();
    device.inFront = true;
    showMini(device, app);
    expect(device.popup.view).toBe('mini');
    device.send(app, 'windowChanged');
    expect(device.popup.view).toBe('mini');
  });

  it('P-F17-02 stays on the icon or the window, and closes 0.5 s after leaving both', async () => {
    const { device, app } = await shown();
    device.pass(app, 5000);
    expect(device.popup.view).toBe('mini');
    device.send(app, 'trayLeave');
    device.pass(app, 400);
    device.send(app, 'popupEnter');
    device.pass(app, 5000);
    expect(device.popup.view).toBe('mini');
    device.send(app, 'popupLeave');
    device.pass(app, 400);
    device.send(app, 'trayEnter');
    device.pass(app, 5000);
    expect(device.popup.view).toBe('mini');
    device.send(app, 'trayLeave');
    device.pass(app, 450);
    expect(device.popup.view).toBe('mini');
    device.pass(app, 100);
    expect(device.popup.view).toBeNull();
  });

  it.each<[DeviceEvent, string, string]>([
    ['toggle', 'focus', 'paused'],
    ['delay', 'focus', 'running'],
    ['quickBreak', 'quickBreak', 'running'],
    ['leap', 'shortBreak', 'running'],
  ])('P-F17-04 the %s button acts like the one on the Timer page', async (event, kind, status) => {
    const { device, app } = await openWindows();
    app.start();
    showMini(device, app);
    device.send(app, event);
    expect(timer(app)).toMatchObject({ kind, status, addedMs: event === 'delay' ? 3 * MINUTE : 0 });
    device.pass(app, 250);
    expect(device.popup.shown).toMatchObject({ view: 'mini', kind, status, timeLeft: app.timeLeft });
  });

  it('P-F17-04 a button that is not possible changes nothing', async () => {
    const { device, app } = await shown();
    const before = structuredClone(app.state.data);
    device.send(app, 'delay', 'quickBreak');
    expect(app.state.data).toEqual(before);
  });
});

describe('F17 F19 F14 one view at a time', () => {
  it('P-F18-02 the balloon replaces the mini-player', async () => {
    const { device, app } = await openWindows();
    app.start();
    device.jump(app, 23 * MINUTE);
    showMini(device, app);
    device.pass(app, 30_000);
    expect(device.popup.views).toEqual(['mini', 'balloon']);
  });

  it.each([
    ['balloon', 10_000],
    ['timeUp', 90_000],
  ])('P-F17-02 the mini-player does not come back after the %s when the pointer has left', async (view, ms) => {
    const { device, app } = await openWindows();
    app.start();
    device.jump(app, 25 * MINUTE - ms - 90_000 * Number(view === 'balloon'));
    showMini(device, app);
    device.send(app, 'popupEnter', 'trayLeave');
    device.pass(app, ms);
    expect(device.popup.view).toBe(view);
    // The page of the new view does not know that the pointer was on the old one, so it reports nothing.
    if (view === 'timeUp') device.send(app, 'startNext');
    device.pass(app, 20_000);
    expect(device.popup.view).toBeNull();
  });

  it.each<DeviceEvent>(['startNext', 'close'])(
    'P-F17-02 passing the icon on the way to "Time\'s up" opens no mini-player after %s',
    async (event) => {
      const { device, app } = await openWindows();
      app.start();
      device.jump(app, 24 * MINUTE);
      device.pass(app, 60_000);
      expect(device.popup.view).toBe('timeUp');
      device.send(app, 'trayEnter');
      device.pass(app, 400);
      device.send(app, 'trayLeave');
      device.pass(app, 200);
      device.send(app, 'popupEnter');
      device.pass(app, 1000);
      device.send(app, event);
      device.pass(app, 5000);
      expect(device.popup.view).toBeNull();
      expect(device.popup.views).not.toContain('mini');
    },
  );

  it('P-F19-01 "Time\'s up" replaces the balloon', async () => {
    const { device, app } = await openWindows();
    app.start();
    device.jump(app, 23 * MINUTE);
    device.jump(app, 30_000);
    device.send(app, 'popupEnter');
    device.pass(app, 90_000);
    expect(device.popup.views).toEqual(['balloon', 'timeUp']);
  });

  it('P-F19-01 pointing at the icon does not replace "Time\'s up"', async () => {
    const { device, app } = await openWindows();
    device.runBlock(app, 25);
    showMini(device, app);
    device.pass(app, 1000);
    expect(device.popup.views).toEqual(['timeUp']);
    expect(device.popup.view).toBe('timeUp');
  });
});
