import { describe, expect, it } from 'vitest';
import { MINUTE, openWindows } from './helpers';

describe('tickMs: how often the app has to be called', () => {
  it('P-F17-02 is 0 at rest, 50 while a pointer delay waits', async () => {
    const { device, app } = await openWindows();
    expect(app.tickMs).toBe(0);
    device.send(app, 'trayEnter');
    expect(app.tickMs).toBe(50);
    device.pass(app, 300);
    expect(app.tickMs).toBe(0);
    device.send(app, 'trayLeave');
    expect(app.tickMs).toBe(50);
    device.pass(app, 600);
    expect(app.tickMs).toBe(0);
  });

  it('P-F18-03 is 250 while a block runs and 0 while it is paused', async () => {
    const { app } = await openWindows();
    app.start();
    expect(app.tickMs).toBe(250);
    app.pause();
    expect(app.tickMs).toBe(0);
  });

  it('P-F20-01 is 250 while the sound is active, then 0', async () => {
    const { device, app } = await openWindows();
    device.runBlock(app, 25);
    expect(app.tickMs).toBe(250);
    device.pass(app, 3 * MINUTE);
    expect(app.tickMs).toBe(0);
  });

  it('P-F20-03 is 250 until the volume is back after a single sound', async () => {
    const { device, app } = await openWindows();
    app.updateSettings({ repeatSound: false });
    device.runBlock(app, 25);
    expect(app.tickMs).toBe(250);
    device.pass(app, 1500);
    expect(app.tickMs).toBe(0);
  });
});
