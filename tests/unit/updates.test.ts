import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import type { AppData } from '../../src/core/types';
import { addPreset, FakeDevice, history, MINUTE, openWindows, RELEASE, settle, timer } from './helpers';

const DAY = 24 * 60 * MINUTE;
const found = { ...RELEASE, automatic: false };
const phase = (app: App) => app.state.update.phase;

const available = async () => {
  const { device, app } = await openWindows();
  await app.checkForUpdates();
  return { device, app };
};
const download = async (device: FakeDevice, app: App) => {
  void app.downloadUpdate();
  await settle(app);
  device.updates.finishDownload();
  await settle(app);
};
const ready = async () => {
  const { device, app } = await available();
  await download(device, app);
  return { device, app };
};
/** installUpdate() does not come back when it works, so it is not awaited. */
const install = async (app: App) => {
  void app.installUpdate();
  await settle(app);
};
/** Opens the app on data whose switch and time of the last check are as given. */
const withLastCheck = async (checkUpdates: boolean, lastCheck: (now: number) => number | null) => {
  const { device, app } = await openWindows();
  app.setCheckUpdates(true);
  await app.whenSaved();
  const saved = JSON.parse(device.stored!) as AppData;
  saved.device = { ...saved.device, checkUpdates, lastUpdateCheckAt: lastCheck(device.time) };
  device.stored = JSON.stringify(saved);
  return { device, app: await device.open() };
};

describe('F21 checking', () => {
  it('P-F21-02 reports a new version with its notes', async () => {
    const { device, app } = await openWindows();
    device.updates.holdCheck();
    const check = app.checkForUpdates();
    expect(app.state.update).toEqual({ phase: 'checking' });
    device.updates.finishCheck();
    await check;
    expect(app.state.update).toEqual({ phase: 'available', ...found });
  });

  it.each([
    ['latest', (d: FakeDevice) => void (d.updates.answer = null)],
    ['checkFailed', (d: FakeDevice) => void (d.updates.failCheck = true)],
  ])('P-F21-02 the answer %s, without rejecting', async (expected, prepare) => {
    const { device, app } = await openWindows();
    prepare(device);
    await app.checkForUpdates();
    expect(app.state.update).toEqual({ phase: expected });
    expect(app.state.notice).toBeNull();
  });

  it('P-F21-02 tells the UI about each change', async () => {
    const { app } = await openWindows();
    const seen: string[] = [];
    app.subscribe(() => seen.push(phase(app)));
    await app.checkForUpdates();
    expect(seen).toContain('checking');
    expect(seen.at(-1)).toBe('available');
  });
});

describe('F21 downloading', () => {
  it('P-F21-03 shows the progress while the timer goes on', async () => {
    const { device, app } = await available();
    app.start();
    void app.downloadUpdate();
    expect(app.state.update).toEqual({ phase: 'downloading', ...found, progress: null });
    device.updates.progress(0.42);
    expect(app.state.update).toMatchObject({ phase: 'downloading', progress: 0.42 });
    device.jump(app, MINUTE);
    expect(app.timeLeft).toBe('24:00');
  });

  it('P-F21-03 Cancel stops it, and it can be tried again', async () => {
    const { device, app } = await available();
    void app.downloadUpdate();
    app.cancelDownload();
    await settle(app);
    expect(device.updates.cancels).toBe(1);
    expect(app.state.update).toEqual({ phase: 'available', ...found });
    await download(device, app);
    expect(phase(app)).toBe('ready');
    expect(device.updates.downloads).toBe(2);
  });

  it('P-F21-03 a failed download can be tried again', async () => {
    const { device, app } = await available();
    void app.downloadUpdate();
    device.updates.failDownload(new Error('stalled'));
    await settle(app);
    expect(app.state.update).toEqual({ phase: 'downloadFailed', ...found });
    await download(device, app);
    expect(phase(app)).toBe('ready');
  });

  it('P-F21-08 a file that cannot be verified is not installed', async () => {
    const { device, app } = await available();
    void app.downloadUpdate();
    device.updates.failDownload(new Error('unverified'));
    await settle(app);
    expect(app.state.update).toEqual({ phase: 'unverified', ...found });
    await app.installUpdate();
    expect(device.updates.installs).toBe(0);
  });

  it('P-F21-04 when ready, nothing opens, sounds or installs by itself', async () => {
    const { device, app } = await ready();
    device.pass(app, MINUTE);
    device.send(app, 'windowChanged');
    expect(app.state.update).toEqual({ phase: 'ready', ...found });
    expect([device.popup.views, device.notifications, device.sounds, device.updates.installs]).toEqual([[], [], 0, 0]);
  });

  it('P-F21-04 after closing the app it has to be downloaded again', async () => {
    const { device } = await ready();
    expect((await device.open()).state.update).toEqual({ phase: 'idle' });
  });
});

describe('F21 installing', () => {
  it('P-F21-06 saves everything, then starts the installer', async () => {
    const { device, app } = await ready();
    addPreset(app, 4, 'just added');
    let saved = '';
    device.updates.onInstall = () => (saved = device.stored!);
    await install(app);
    expect(device.updates.installs).toBe(1);
    expect(saved).toContain('just added');
    expect(app.state.update).toEqual({ phase: 'installing', ...found });
  });

  it.each(['running', 'paused', 'quick break'])(
    'P-F21-05 a focus block that is %s is saved as interrupted before the installer starts',
    async (state) => {
      const { device, app } = await ready();
      app.start();
      device.jump(app, 10 * MINUTE);
      if (state === 'paused') app.pause();
      if (state === 'quick break') app.quickBreak();
      expect(app.blockInProgress).toBe(true);
      let saved = '';
      device.updates.onInstall = () => (saved = device.stored!);
      await install(app);
      expect((JSON.parse(saved) as AppData).history).toMatchObject([{ status: 'interrupted', actualMs: 10 * MINUTE }]);
      expect(app.blockInProgress).toBe(false);
    },
  );

  it('P-F21-05 a block past its original length is saved as completed', async () => {
    const { device, app } = await ready();
    app.start();
    app.delay();
    device.jump(app, 26 * MINUTE);
    await install(app);
    expect(history(app)).toMatchObject([{ status: 'completed' }]);
  });

  it('P-F21-06 stops the repeating sound and restores the volume before the installer starts', async () => {
    const { device, app } = await available();
    device.runBlock(app, 25);
    await download(device, app);
    let restores = 0;
    device.updates.onInstall = () => (restores = device.volume.restores);
    await install(app);
    expect(restores).toBe(1);
    device.pass(app, 30_000);
    expect(device.sounds).toBe(1);
  });

  it('P-F21-06 if saving fails it does not install, and works once saving does', async () => {
    const { device, app } = await ready();
    device.failSave = true;
    addPreset(app, 4, 'unsaved');
    await app.installUpdate();
    expect(app.state.update).toEqual({ phase: 'saveFailed', ...found });
    expect(device.updates.installs).toBe(0);
    device.failSave = false;
    await install(app);
    expect(device.updates.installs).toBe(1);
    expect(device.stored).toContain('unsaved');
  });

  it('P-F21-06 does not install when saving is off', async () => {
    const device = new FakeDevice().windows();
    device.stored = '{oops';
    device.failSetAside = true;
    const app = await device.open();
    await app.checkForUpdates();
    await download(device, app);
    await app.installUpdate();
    expect(phase(app)).toBe('saveFailed');
    expect(device.updates.installs).toBe(0);
  });

  it('P-F21-07 when the installer does not start, the app stays usable and can retry', async () => {
    const { device, app } = await ready();
    device.updates.failInstall = true;
    await app.installUpdate();
    expect(app.state.update).toEqual({ phase: 'installFailed', ...found });
    app.start();
    expect(timer(app).status).toBe('running');
    device.updates.failInstall = false;
    await install(app);
    expect(device.updates.installs).toBe(2);
    expect(phase(app)).toBe('installing');
  });

  it('P-F21-04 installUpdate does nothing before the download is complete', async () => {
    const { device, app } = await available();
    app.start();
    await app.installUpdate();
    expect(device.updates.installs).toBe(0);
    expect(timer(app).status).toBe('running');
    expect(phase(app)).toBe('available');
  });
});

describe('F21 the automatic check', () => {
  it.each([
    ['never checked', () => null, 1],
    ['24 hours ago', (now: number) => now - DAY, 1],
    ['just under 24 hours ago', (now: number) => now - DAY + 1, 0],
    ['in the future', (now: number) => now + DAY, 1],
  ])('P-F21-09 switch on, %s', async (_label, last, checks) => {
    const { device, app } = await withLastCheck(true, last);
    app.opened();
    await settle(app);
    expect(device.updates.checks).toBe(checks);
  });

  it('P-F21-09 the switch is off by default and is saved', async () => {
    const { device, app } = await openWindows();
    expect(app.state.data.device).toEqual({ trayHintShown: false, checkUpdates: false, lastUpdateCheckAt: null });
    app.setCheckUpdates(true);
    await app.whenSaved();
    expect((await device.open()).state.data.device.checkUpdates).toBe(true);
  });

  it('P-F21-09 a new version only shows in the app: no sound, window, notification or download', async () => {
    const { device, app } = await withLastCheck(true, () => null);
    app.opened();
    await settle(app);
    expect(app.state.update).toEqual({ phase: 'available', ...RELEASE, automatic: true });
    expect([device.sounds, device.popup.views, device.notifications, device.updates.downloads]).toEqual([0, [], [], 0]);
  });

  it.each([
    ['fails', (d: FakeDevice) => void (d.updates.failCheck = true)],
    ['finds nothing', (d: FakeDevice) => void (d.updates.answer = null)],
  ])('P-F21-09 stays silent when it %s', async (_label, prepare) => {
    const { device, app } = await withLastCheck(true, () => null);
    prepare(device);
    app.opened();
    await settle(app);
    expect(device.updates.checks).toBe(1);
    expect(app.state.update).toEqual({ phase: 'idle' });
    expect(app.state.notice).toBeNull();
  });

  it.each(['manual', 'automatic'])('P-F21-09 (%s) a check records its time when it begins', async (how) => {
    const { device, app } = await withLastCheck(true, () => null);
    device.updates.holdCheck();
    if (how === 'manual') void app.checkForUpdates();
    else app.opened();
    await settle(app);
    expect(app.state.data.device.lastUpdateCheckAt).toBe(device.time);
    expect((JSON.parse(device.stored!) as AppData).device.lastUpdateCheckAt).toBe(device.time);
  });

  it('P-F21-10 with the switch off and no click, the updater is never called', async () => {
    const { device, app } = await withLastCheck(false, () => null);
    app.opened();
    device.runBlock(app, 25);
    device.pass(app, 3 * MINUTE);
    device.jump(app, 2 * DAY);
    await settle(app);
    expect(device.updates).toMatchObject({ checks: 0, downloads: 0, installs: 0 });
  });

  it('P-F21-11 without an updater (macOS, Linux, browser) nothing happens and nothing rejects', async () => {
    const earlier = await withLastCheck(true, () => null);
    const { device } = earlier;
    device.deps.updates = null;
    const app = await device.open();
    app.opened();
    await app.checkForUpdates();
    await app.downloadUpdate();
    await app.installUpdate();
    expect(app.state.update).toEqual({ phase: 'idle' });
    expect(device.updates.checks).toBe(0);
  });
});
