import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { en } from '../../src/i18n/en';
import { MINUTE, open, standard } from './helpers';

/** Lets a rejected or resolved notification settle. */
const settle = async (app: App) => {
  await app.whenSaved();
  await new Promise((resolve) => setTimeout(resolve, 0));
};
const message = (ended: string, next: string, time: string) => ({
  title: en.alert.title(ended),
  body: en.alert.body(next, time),
});

describe('F3 alerts', () => {
  it('P-F3-01 every block type ending plays a sound and notifies with ended and next', async () => {
    const { device, app } = await open();
    app.editProfile('standard', standard({ longBreakInterval: 2 }));
    for (const minutes of [25, 5, 25, 15]) device.runBlock(app, minutes);
    await settle(app);
    expect(device.sounds).toBe(4);
    expect(device.notifications).toEqual([
      message('Focus', 'Short break', '05:00'),
      message('Short break', 'Focus', '25:00'),
      message('Focus', 'Long break', '15:00'),
      message('Long break', 'Focus', '25:00'),
    ]);
    expect(app.state.alert).toEqual({ ended: 'longBreak', next: 'focus', nextMs: 25 * MINUTE });
    app.dismissAlert();
    expect(app.state.alert).toBeNull();
  });

  it('P-F3-01 alerts once, even if more ticks follow the end', async () => {
    const { device, app } = await open();
    app.updateSettings({ repeatSound: false }); // the repeating sound is P-F20-01
    device.runBlock(app, 25);
    app.tick();
    device.jump(app, MINUTE);
    await settle(app);
    expect(device.sounds).toBe(1);
    expect(device.notifications).toHaveLength(1);
  });

  it('P-F3-01 leap and reset are silent', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app.reset();
    app.start();
    app.leap();
    await settle(app);
    expect(device.sounds).toBe(0);
    expect(device.notifications).toEqual([]);
    expect(app.state.alert).toBeNull();
  });

  it('P-F3-01 a short start ends silently and full focus starts', async () => {
    const { device, app } = await open();
    app.setShortStart(true);
    device.runBlock(app, 5);
    await settle(app);
    expect(device.sounds).toBe(0);
    expect(device.notifications).toEqual([]);
    expect(app.state.alert).toBeNull();
    expect(app.state.data.timer).toMatchObject({ kind: 'focus', status: 'running' });
  });

  it('P-F3-03 mute stops the sound but not the notification', async () => {
    const { device, app } = await open();
    app.updateSettings({ muted: true });
    device.runBlock(app, 25);
    await settle(app);
    expect(device.sounds).toBe(0);
    expect(device.notifications).toHaveLength(1);
  });

  it('P-F3-03 unmuting brings the sound back', async () => {
    const { device, app } = await open();
    app.updateSettings({ muted: true });
    device.runBlock(app, 25);
    app.updateSettings({ muted: false });
    device.runBlock(app, 5);
    await settle(app);
    expect(device.sounds).toBe(1);
  });

  it('P-F3-03 mute survives reopening', async () => {
    const { device, app } = await open();
    app.updateSettings({ muted: true });
    await app.whenSaved();
    const again = await device.open();
    device.runBlock(again, 25);
    expect(device.sounds).toBe(0);
  });

  it.each(['reject', 'throw'] as const)(
    'P-F3-04 when the notifier does %s, sound and in-app alert still happen',
    async (failure) => {
      const { device, app } = await open();
      device.failNotify = failure;
      device.runBlock(app, 25);
      await settle(app);
      expect(device.sounds).toBe(1);
      expect(app.state.alert).toEqual({ ended: 'focus', next: 'shortBreak', nextMs: 5 * MINUTE });
      expect(app.state.data.history).toHaveLength(1);
    },
  );

  it('P-F3-04 blocked and muted still shows the in-app alert', async () => {
    const { device, app } = await open();
    app.updateSettings({ muted: true });
    device.failNotify = 'reject';
    device.runBlock(app, 25);
    await settle(app);
    expect(device.sounds).toBe(0);
    expect(app.state.alert).toMatchObject({ ended: 'focus' });
  });
});
