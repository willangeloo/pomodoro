import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, BACKUP_VERSION, readBackup } from '../../src/core/backup';
import { FakeDevice, open, settle, standard } from './helpers';

const NEW_SETTINGS = { balloon: true, timeUp: true, repeatSound: true, lowerVolume: true };
const NEW_DEVICE = { trayHintShown: false, checkUpdates: false, lastUpdateCheckAt: null };
/** As version 0.2.0 wrote them: no new settings and no `device`. */
const oldSettings = { delayMinutes: 4, quickBreakMinutes: 5, shortStart: false, autoStart: true, muted: false, theme: 'dark' };
const userData = (settings: object) => ({
  settings,
  profiles: [{ id: 'standard', ...standard() }],
  activeProfileId: 'standard',
  presets: [{ id: 'p1', name: 'Synthetic', blocks: 2, profileId: 'standard' }],
  loadedPresetId: 'p1',
  history: [],
});
const timer = {
  kind: 'focus', status: 'idle', plannedMs: 1_500_000, addedMs: 0, elapsedMs: 0, resumedAt: null, startedAt: null,
  lastSeenAt: null, completedInCycle: 0, run: 1, doneInRun: 0, fresh: true, waitingFocus: null,
};
const openWith = async (settings: object, extra: object = {}) => {
  const device = new FakeDevice();
  device.stored = JSON.stringify({ version: 2, ...userData(settings), timer, ...extra });
  const app = await device.open();
  return { device, app };
};
const backup = (settings: object, extra: object = {}) =>
  JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-03-11T12:00:00.000Z',
    ...userData(settings),
    ...extra,
  });

describe('F21 data from earlier versions', () => {
  it('P-F21-12 a new install has the defaults', async () => {
    const { app } = await open();
    expect(app.state.data.settings).toMatchObject(NEW_SETTINGS);
    expect(app.state.data.device).toEqual(NEW_DEVICE);
  });

  it('P-F21-12 data of 0.2.0 opens with everything kept and the defaults added', async () => {
    const { device, app } = await openWith(oldSettings);
    expect(app.state.notice).toBeNull();
    expect(app.state.data.settings).toEqual({ ...oldSettings, ...NEW_SETTINGS });
    expect(app.state.data.device).toEqual(NEW_DEVICE);
    expect(app.state.data.presets).toHaveLength(1);
    expect(device.aside).toEqual([]);
  });

  it('P-F21-12 present values are kept, missing ones in the same object filled in', async () => {
    const { app } = await openWith({ ...oldSettings, balloon: false }, { device: { checkUpdates: true } });
    expect(app.state.data.settings).toMatchObject({ balloon: false, timeUp: true });
    expect(app.state.data.device).toEqual({ ...NEW_DEVICE, checkUpdates: true });
  });

  it.each([
    ['a setting of the wrong type', { balloon: 'yes' }, {}],
    ['a setting that is null', { lowerVolume: null }, {}],
    ['a device that is not an object', {}, { device: 5 }],
    ['a switch of the wrong type', {}, { device: { checkUpdates: 'on' } }],
    ['a time of the wrong type', {}, { device: { lastUpdateCheckAt: 'yesterday' } }],
  ])('P-F21-12 %s still makes the data invalid', async (_label, settings, extra) => {
    const { app } = await openWith({ ...oldSettings, ...settings }, extra);
    expect(app.state.notice).toMatchObject({ type: 'dataUnreadable' });
  });

  it('P-F21-12 a backup of 0.2.0 is read with the defaults', () => {
    expect(readBackup(backup(oldSettings))).toEqual({ ok: true, data: userData({ ...oldSettings, ...NEW_SETTINGS }) });
  });

  it('P-F21-12 a backup with a setting of the wrong type is refused', () => {
    expect(readBackup(backup({ ...oldSettings, timeUp: 1 }))).toEqual({ ok: false, error: 'invalidData' });
  });

  it('P-F21-09 backups have the new settings but never the device data', async () => {
    const { app } = await open();
    app.setCheckUpdates(true);
    const file = JSON.parse(app.exportBackup()) as { settings: object; device?: unknown };
    expect(file.settings).toMatchObject(NEW_SETTINGS);
    expect(file).not.toHaveProperty('device');
  });

  it('P-F21-09 an import keeps the switch, the time of the last check and the tray hint', async () => {
    const own = { trayHintShown: true, checkUpdates: true, lastUpdateCheckAt: 1_700_000_000_000 };
    const { device, app } = await openWith(oldSettings, { device: own });
    const result = app.readBackup(
      backup({ ...oldSettings, balloon: false }, { device: { ...NEW_DEVICE, lastUpdateCheckAt: 5 } }),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data).not.toHaveProperty('device');
    app.restore(result.data);
    await settle(app);
    expect(app.state.data.settings.balloon).toBe(false);
    expect(app.state.data.device).toEqual(own);
    expect((await device.open()).state.data.device).toEqual(own);
  });
});
