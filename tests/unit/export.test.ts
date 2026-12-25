import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { BACKUP_FORMAT, BACKUP_VERSION, readBackup, writeBackup } from '../../src/core/backup';
import { historyToCsv } from '../../src/core/csv';
import type { FocusRecord, UserData } from '../../src/core/types';
import { FakeDevice, MINUTE } from './helpers';

const HEADER = 'start,end,planned_minutes,actual_minutes,task,status';
const start = new Date(2026, 2, 5, 8, 7, 6).getTime();
const record = (over: Partial<FocusRecord> = {}): FocusRecord => ({
  id: 'r1',
  startedAt: start,
  endedAt: start + 25 * MINUTE,
  plannedMs: 25 * MINUTE,
  actualMs: 25 * MINUTE,
  taskId: null,
  taskName: null,
  status: 'completed',
  ...over,
});
const csv = (history: FocusRecord[]) => historyToCsv(history).replace(/^\uFEFF/, '').replace(/\r\n$/, '');

const userData = (app: App): UserData => {
  const { settings, tasks, activeTaskId, history } = app.state.data;
  return structuredClone({ settings, tasks, activeTaskId, history });
};
const populated = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  app.updateSettings({ focusMinutes: 30, muted: true, theme: 'light' });
  app.addTask('Ação, "um" 👍', 3);
  app.setActiveTask(app.state.data.tasks[0]!.id);
  device.runBlock(app, 30);
  return { device, app };
};

describe('F6 export and import', () => {
  it('P-F6-01 writes a header and one CRLF row per block, oldest first', () => {
    const later = record({ id: 'r2', startedAt: start + 60 * MINUTE, endedAt: start + 72.5 * MINUTE, actualMs: 12.5 * MINUTE, status: 'interrupted', taskName: 'Write' });
    const out = historyToCsv([record(), later]);
    expect(out.startsWith('\uFEFF')).toBe(true);
    expect(csv([record(), later]).split('\r\n')).toEqual([
      HEADER,
      '2026-03-05 08:07:06,2026-03-05 08:32:06,25,25,,completed',
      '2026-03-05 09:07:06,2026-03-05 09:19:36,25,12.5,Write,interrupted',
    ]);
  });

  it.each([
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['two\nlines', '"two\nlines"'],
    ['cr\rhere', '"cr\rhere"'],
  ])('P-F6-01 quotes the name %j', (name, quoted) => {
    expect(csv([record({ taskName: name })])).toContain(`,25,25,${quoted},completed`);
  });

  it('P-F6-01 an empty history is just the header', () => {
    expect(csv([])).toBe(HEADER);
  });

  it('P-F6-02 the backup has format, version, date and all user data', async () => {
    const { device, app } = await populated();
    const file = JSON.parse(app.exportBackup());
    expect(file).toEqual({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date(device.time).toISOString(),
      ...userData(app),
    });
  });

  it('P-F6-02 a new install gives an empty but valid backup', async () => {
    const app = await new FakeDevice().open();
    const result = app.readBackup(app.exportBackup());
    expect(result).toEqual({ ok: true, data: userData(app) });
  });

  it('P-F6-02 writeBackup leaves out anything that is not user data', async () => {
    const { device, app } = await populated();
    expect(JSON.parse(writeBackup(app.state.data, device.time))).not.toHaveProperty('timer');
  });

  it('P-F6-03 an exported backup restores everything on another device', async () => {
    const source = await populated();
    const device = new FakeDevice();
    const app = await device.open();
    app.addTask('will be replaced', null);
    const before = userData(app);
    const result = app.readBackup(source.app.exportBackup());
    expect(userData(app)).toEqual(before); // reading alone, before confirming, changes nothing
    if (!result.ok) throw new Error(result.error);
    app.restore(result.data);
    expect(userData(app)).toEqual(userData(source.app));
    await app.whenSaved();
    expect(userData(await device.open())).toEqual(userData(source.app));
  });

  it('P-F6-03 restoring during a block resets the timer to a fresh focus block', async () => {
    const { device, app } = await populated();
    const result = app.readBackup(app.exportBackup());
    if (!result.ok) throw new Error(result.error);
    app.start();
    device.jump(app, MINUTE);
    app.restore(result.data);
    expect(app.state.data.timer).toMatchObject({ kind: 'focus', status: 'idle', completedInCycle: 0 });
    expect(app.timeLeft).toBe('30:00');
    expect(app.state.data.history).toEqual(result.data.history);
  });

  it('P-F6-03 a truncated backup cannot be restored', async () => {
    const { app } = await populated();
    expect(app.readBackup(app.exportBackup().slice(0, -5))).toEqual({ ok: false, error: 'notJson' });
  });

  const valid = () => ({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-03-11T12:00:00.000Z',
    settings: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakInterval: 4, autoStart: false, muted: false, theme: 'system' },
    tasks: [{ id: 't1', name: 'a', estimate: null, done: false }],
    activeTaskId: null,
    history: [record()],
  });
  const changed = (change: (file: ReturnType<typeof valid>) => unknown) => {
    const file = valid();
    change(file);
    return JSON.stringify(file);
  };

  it('P-F6-04 the hand-written backup used below is accepted', () => {
    expect(readBackup(JSON.stringify(valid())).ok).toBe(true);
  });

  it.each([
    ['not JSON', 'start,end\r\n', 'notJson'],
    ['an empty file', '', 'notJson'],
    ['null', 'null', 'notBackup'],
    ['another JSON file', '{"name":"x"}', 'notBackup'],
    ['wrong format', changed((f) => (f.format = 'other')), 'notBackup'],
    ['a newer version', changed((f) => (f.version = BACKUP_VERSION + 1)), 'wrongVersion'],
    ['missing tasks', changed((f) => delete (f as Partial<typeof f>).tasks), 'invalidData'],
    ['setting out of range', changed((f) => (f.settings.focusMinutes = 0)), 'invalidData'],
    ['unknown theme', changed((f) => (f.settings.theme = 'pink')), 'invalidData'],
    ['bad task', changed((f) => (f.tasks[0]!.name = 7 as unknown as string)), 'invalidData'],
    ['bad history entry', changed((f) => (f.history[0]!.status = 'done' as 'completed')), 'invalidData'],
  ])('P-F6-04 refuses %s and leaves data unchanged', async (_label, text, error) => {
    const { app } = await populated();
    const before = userData(app);
    expect(app.readBackup(text)).toEqual({ ok: false, error });
    expect(userData(app)).toEqual(before);
  });
});
