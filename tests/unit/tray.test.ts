import { describe, expect, it } from 'vitest';
import { MINUTE, open, openWindows, settle, timer } from './helpers';

describe('F16 tray', () => {
  it('P-F16-03 Start/Pause from the menu starts, pauses and resumes', async () => {
    const { device, app } = await openWindows();
    device.send(app, 'toggle');
    expect(timer(app).status).toBe('running');
    device.jump(app, MINUTE);
    device.send(app, 'toggle');
    expect(timer(app).status).toBe('paused');
    device.send(app, 'toggle');
    expect(timer(app).status).toBe('running');
    expect(app.timeLeft).toBe('24:00');
  });

  it('P-F16-03 Leap from the menu jumps to the next block', async () => {
    const { device, app } = await openWindows();
    device.send(app, 'leap');
    expect(timer(app)).toMatchObject({ kind: 'shortBreak', status: 'running' });
  });

  it('P-F16-03 Start/Pause when the time is already up ends the block and keeps the record', async () => {
    const { device, app } = await openWindows();
    app.start();
    device.time += 30 * MINUTE;
    device.send(app, 'toggle');
    expect(app.state.data.history).toMatchObject([{ status: 'completed' }]);
    expect(timer(app).kind).toBe('shortBreak');
  });

  it('P-F16-05 the first hiding says where the app went, once ever', async () => {
    const { device, app } = await openWindows();
    expect(app.state.data.device.trayHintShown).toBe(false);
    device.send(app, 'hiddenToTray', 'hiddenToTray');
    await settle(app);
    expect(device.notifications).toHaveLength(1);
    expect(device.notifications[0]!.title).not.toBe('');
    expect(device.notifications[0]!.body).not.toBe('');
    const again = await device.open();
    expect(again.state.data.device.trayHintShown).toBe(true);
    device.send(again, 'hiddenToTray');
    await settle(again);
    expect(device.notifications).toHaveLength(1);
  });

  it.each(['reject', 'throw'] as const)('P-F16-05 a notifier that does %s does no harm', async (failure) => {
    const { device, app } = await open();
    device.failNotify = failure;
    expect(() => device.send(app, 'hiddenToTray')).not.toThrow();
    await settle(app);
    expect(app.state.notice).toBeNull();
  });
});
