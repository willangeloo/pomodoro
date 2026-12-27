import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import type { DeviceEvent } from '../../src/core/popup';
import type { Settings } from '../../src/core/types';
import { type FakeDevice, MINUTE, open, openWindows } from './helpers';

/** A focus block has just ended and the first sound was played. */
const ringing = async (settings: Partial<Settings> = {}) => {
  const { device, app } = await openWindows();
  app.updateSettings(settings);
  device.runBlock(app, 25);
  return { device, app };
};
/** Nothing more is heard, and the volume is back. */
const expectStopped = (device: FakeDevice, app: App) => {
  const { sounds } = device;
  device.pass(app, 30_000);
  expect(device.sounds).toBe(sounds);
  expect(device.volume.restores).toBe(1);
};

describe('F20 sound', () => {
  it('P-F20-01 repeats every 5 s, the last one before 2 minutes', async () => {
    const { device, app } = await ringing();
    device.pass(app, 4750);
    expect(device.sounds).toBe(1);
    device.pass(app, 250);
    expect(device.sounds).toBe(2);
    device.pass(app, 3 * MINUTE);
    expect(device.sounds).toBe(24);
    expect(device.volume).toMatchObject({ lowers: 1, restores: 1 });
  });

  it('P-F20-01 also repeats on a system without the small window', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    device.pass(app, 10_000);
    expect(device.sounds).toBe(3);
  });

  it.each([
    ['P-F20-01 with auto-start', { autoStart: true }],
    ['P-F20-06 with repeating off', { repeatSound: false }],
  ])('%s it plays once and the volume returns 1.5 s later', async (_label, settings) => {
    const { device, app } = await ringing(settings);
    device.pass(app, 1250);
    expect(device.volume).toMatchObject({ lowers: 1, restores: 0 });
    device.pass(app, 250);
    expect(device.volume.restores).toBe(1);
    expectStopped(device, app);
    expect(device.sounds).toBe(1);
  });

  it('P-F20-01 a late tick plays it once, not several times', async () => {
    const { device, app } = await ringing();
    device.jump(app, 17_000);
    expect(device.sounds).toBe(2);
    device.pass(app, 250);
    expect(device.sounds).toBe(2);
  });

  it('P-F20-01 a tick long after the limit ends it', async () => {
    const { device, app } = await ringing();
    device.jump(app, 10 * MINUTE);
    expect(device.sounds).toBeLessThanOrEqual(2);
    expectStopped(device, app);
  });

  it('P-F20-01 a clock moved back neither silences it nor makes it endless', async () => {
    const { device, app } = await ringing();
    device.pass(app, 10_000);
    device.time -= 60 * MINUTE;
    const before = device.sounds;
    device.pass(app, 10_250);
    expect(device.sounds).toBeGreaterThan(before);
    device.pass(app, 3 * MINUTE);
    expect(device.sounds).toBeLessThanOrEqual(26);
    expectStopped(device, app);
  });

  it.each<DeviceEvent>(['toggle', 'leap', 'delay', 'quickBreak', 'startNext', 'close'])(
    'P-F20-02 the event %s stops it',
    async (event) => {
      const { device, app } = await ringing();
      device.send(app, event);
      expectStopped(device, app);
    },
  );

  it.each<[string, (app: App) => void]>([
    ['a click or key in the main window', (a) => a.touched()],
    ['start', (a) => a.start()],
    ['reset', (a) => a.reset()],
    ['leap', (a) => a.leap()],
    ['a new run', (a) => a.newRun()],
    ['delay in the alert', (a) => a.delayEnded()],
    ['dismissing the alert', (a) => a.dismissAlert()],
  ])('P-F20-02 %s stops it', async (_label, act) => {
    const { device, app } = await ringing();
    act(app);
    expectStopped(device, app);
  });

  it('P-F20-02 pointing at the icon or the window is not a reaction', async () => {
    const { device, app } = await ringing();
    device.send(app, 'trayEnter', 'popupEnter', 'popupLeave', 'trayLeave', 'windowChanged');
    device.pass(app, 5000);
    expect(device.sounds).toBe(2);
  });

  it('P-F20-03 lowers the volume once before the first sound and restores it once', async () => {
    const { device, app } = await ringing();
    device.pass(app, 5000);
    app.touched();
    app.touched();
    device.pass(app, 5000);
    expect(device.audio).toEqual(['lower', 'sound', 'sound', 'restore']);
  });

  it('P-F20-03 a second ringing lowers and restores again', async () => {
    const { device, app } = await ringing();
    app.touched();
    device.runBlock(app, 5);
    app.touched();
    expect(device.audio).toEqual(['lower', 'sound', 'restore', 'lower', 'sound', 'restore']);
  });

  it('P-F20-06 with lowering off the volume is never touched', async () => {
    const { device, app } = await ringing({ lowerVolume: false });
    device.pass(app, 5000);
    app.touched();
    expect(device.sounds).toBe(2);
    expect(device.volume).toMatchObject({ lowers: 0, restores: 0 });
  });

  it('P-F20-06 mute turns off all of it', async () => {
    const { device, app } = await ringing({ muted: true });
    device.pass(app, 30_000);
    expect(device.audio).toEqual([]);
  });

  it('P-F20-06 muting while it rings stops it', async () => {
    const { device, app } = await ringing();
    app.updateSettings({ muted: true });
    expectStopped(device, app);
  });

  it('P-F20-01 a short start is silent', async () => {
    const { device, app } = await openWindows();
    app.setShortStart(true);
    device.runBlock(app, 5);
    device.pass(app, 30_000);
    expect(device.audio).toEqual([]);
  });

  it('P-F20-07 when lowering fails, the sound still plays and no error shows', async () => {
    const { device, app } = await openWindows();
    device.volume.fail = true;
    device.runBlock(app, 25);
    device.pass(app, 5000);
    app.touched();
    expect(device.sounds).toBe(2);
    expect(app.state.notice).toBeNull();
  });
});
