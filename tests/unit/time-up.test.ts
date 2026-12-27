import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { en } from '../../src/i18n/en';
import { FakeDevice, history, MINUTE, openWindows, settle, timer } from './helpers';

const notification = { title: en.alert.title('Focus'), body: en.alert.body('Short break', '05:00') };
const ended = async (autoStart = false) => {
  const { device, app } = await openWindows();
  app.updateSettings({ autoStart });
  device.runBlock(app, 25);
  await settle(app);
  return { device, app };
};

describe('F19 "Time\'s up"', () => {
  it('P-F19-01 shows the ended and next block, with Start next and Delay, instead of a notification', async () => {
    const { device, app } = await ended();
    expect(device.popup.shown).toMatchObject({
      view: 'timeUp',
      alert: { ended: 'focus', next: 'shortBreak', nextMs: 5 * MINUTE },
      canStartNext: true,
      canDelay: true,
      delayMinutes: 3,
    });
    expect(device.notifications).toEqual([]);
    expect(app.state.alert).not.toBeNull();
    expect(device.sounds).toBe(1);
  });

  it('P-F19-01 a short start ends silently', async () => {
    const { device, app } = await openWindows();
    app.setShortStart(true);
    device.runBlock(app, 5);
    await settle(app);
    expect([device.popup.views, device.notifications, device.sounds]).toEqual([[], [], 0]);
  });

  it('P-F19-02 stays until the user acts, also after the sound has stopped', async () => {
    const { device, app } = await ended();
    device.pass(app, 5 * MINUTE);
    expect(device.popup.view).toBe('timeUp');
  });

  it('P-F19-02 with auto-start there is no Start next and it closes after 10 s', async () => {
    const { device, app } = await ended(true);
    expect(device.popup.shown).toMatchObject({ view: 'timeUp', canStartNext: false });
    device.pass(app, 9750);
    expect(device.popup.view).toBe('timeUp');
    device.pass(app, 500);
    expect(device.popup.view).toBeNull();
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
  });

  it('P-F19-02 with auto-start it does not close while the pointer is on it', async () => {
    const { device, app } = await ended(true);
    device.send(app, 'popupEnter');
    device.pass(app, 30_000);
    expect(device.popup.view).toBe('timeUp');
    device.send(app, 'popupLeave');
    device.pass(app, 1000);
    expect(device.popup.view).toBeNull();
  });

  it.each<[string, (device: FakeDevice, app: App) => void]>([
    ['Close', (d, a) => d.send(a, 'close')],
    ['Start next', (d, a) => d.send(a, 'startNext')],
    ['Delay', (d, a) => d.send(a, 'delay')],
    ['tray Start', (d, a) => d.send(a, 'toggle')],
    ['tray Leap', (d, a) => d.send(a, 'leap')],
    ['start', (_d, a) => a.start()],
    ['reset', (_d, a) => a.reset()],
    ['new run', (_d, a) => a.newRun()],
    ['dismissing the alert', (_d, a) => a.dismissAlert()],
    ['the window coming to the front', (d, a) => {
      d.inFront = true;
      d.send(a, 'windowChanged');
    }],
  ])('P-F19-02 closes on %s', async (_label, act) => {
    const { device, app } = await ended();
    act(device, app);
    expect(device.popup.view).toBeNull();
  });

  it('P-F19-02 Close leaves the alert in the app; a window change elsewhere leaves the small window', async () => {
    const { device, app } = await ended();
    device.send(app, 'windowChanged');
    expect(device.popup.view).toBe('timeUp');
    device.send(app, 'close');
    expect(app.state.alert).toMatchObject({ ended: 'focus' });
  });

  it('P-F19-01 Start next starts the break', async () => {
    const { device, app } = await ended();
    device.send(app, 'startNext');
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
  });

  it('P-F19-01 Delay goes on with the block that ended', async () => {
    const { device, app } = await ended();
    device.send(app, 'delay');
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'running' });
    expect(app.timeLeft).toBe('03:00');
    expect(history(app)).toEqual([]);
  });

  it('P-F19-03 without the small window (macOS, Linux) the standard notification stays', async () => {
    const device = new FakeDevice().windows();
    device.deps.popup = null;
    const app = await device.open();
    device.runBlock(app, 25);
    await settle(app);
    expect(device.notifications).toEqual([notification]);
  });

  it('P-F19-04 when the window cannot be shown, the standard notification is used', async () => {
    const { device, app } = await openWindows();
    device.popup.failOpen = true;
    device.runBlock(app, 25);
    await settle(app);
    expect(device.notifications).toEqual([notification]);
    expect(app.state.alert).toMatchObject({ ended: 'focus' });
    expect(device.sounds).toBe(1);
  });

  it.each([
    ['P-F19-01 the app is in front', (device: FakeDevice) => void (device.inFront = true)],
    ['P-F19-05 the setting is off', (_device: FakeDevice, app: App) => void app.updateSettings({ timeUp: false })],
  ])('%s: no window and no notification, only the alert and the sound', async (_label, prepare) => {
    const { device, app } = await openWindows();
    prepare(device, app);
    device.runBlock(app, 25);
    await settle(app);
    expect([device.popup.views, device.notifications]).toEqual([[], []]);
    expect(app.state.alert).toMatchObject({ ended: 'focus' });
    expect(device.sounds).toBe(1);
  });
});
