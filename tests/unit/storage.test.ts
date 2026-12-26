import { describe, expect, it } from 'vitest';
import { today } from '../../src/core/stats';
import { addPreset, FakeDevice, MINUTE, open, standard } from './helpers';

describe('F5 storage', () => {
  it('P-F5-01 presets, profiles, history and settings are there after reopening', async () => {
    const { device, app } = await open();
    app.editProfile('standard', standard({ focusMinutes: 30 }));
    app.updateSettings({ theme: 'dark', autoStart: false });
    app.loadPreset(addPreset(app, 2, 'one'));
    device.runBlock(app, 30);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.data).toEqual({ ...app.state.data, timer: expect.anything() });
    expect(again.state.data.timer).toMatchObject({ kind: 'focus', status: 'idle', run: 1, doneInRun: 0, completedInCycle: 0 });
    expect(JSON.parse(device.stored!).version).toBe(2);
    expect(again.state.notice).toBeNull();
  });

  it('P-F5-01 the last of many quick changes is the one saved', async () => {
    const { device, app } = await open();
    for (let i = 1; i <= 20; i++) addPreset(app, 4, `preset ${i}`);
    await app.whenSaved();
    expect((await device.open()).state.data.presets).toHaveLength(20);
  });

  it('P-F5-01 a failed save is reported and the next one can succeed', async () => {
    const { device, app } = await open();
    device.failSave = true;
    addPreset(app, 4, 'one');
    await app.whenSaved();
    expect(app.state.notice).toEqual({ type: 'saveFailed' });
    app.dismissNotice();
    expect(app.state.notice).toBeNull();
    device.failSave = false;
    addPreset(app, 4, 'two');
    await app.whenSaved();
    expect((await device.open()).state.data.presets.map((p) => p.name)).toEqual(['one', 'two']);
  });

  it('P-F5-02 closing mid-block keeps history, records it as interrupted and reopens fresh', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    device.runBlock(app, 5);
    const earlier = [...app.state.data.history];
    const startedAt = device.time;
    app.start();
    device.jump(app, 10 * MINUTE);
    await app.whenSaved();
    device.time += 60 * MINUTE;
    const again = await device.open();
    expect(again.state.data.timer).toMatchObject({ kind: 'focus', status: 'idle', completedInCycle: 0, run: 1, doneInRun: 0 });
    expect(again.timeLeft).toBe('25:00');
    expect(again.state.data.history).toEqual([
      ...earlier,
      expect.objectContaining({ startedAt, status: 'interrupted', actualMs: 10 * MINUTE }),
    ]);
    expect(today(again.state.data.history, device.time).blocks).toBe(1);
  });

  it('P-F5-02 reopening long after the end does not complete the block, and records it once', async () => {
    const { device, app } = await open();
    app.start();
    await app.whenSaved();
    device.time += 120 * MINUTE;
    const again = await device.open();
    again.tick();
    await again.whenSaved();
    const third = await device.open();
    expect(third.state.data.history.map((r) => r.status)).toEqual(['interrupted']);
  });

  it('P-F5-02 running time is saved at least every 30 seconds', async () => {
    const { device, app } = await open();
    app.start();
    for (let i = 0; i < 4 * 95; i++) device.jump(app, 250);
    await app.whenSaved();
    const again = await device.open();
    const [record] = again.state.data.history;
    expect(record!.actualMs).toBeGreaterThanOrEqual(65_000);
    expect(record!.actualMs).toBeLessThanOrEqual(95_000);
  });

  it.each([
    ['not JSON', '{oops'],
    ['wrong shape', '{"tasks":5}'],
    ['null', 'null'],
    ['empty text', ''],
  ])('P-F5-04 %s data is set aside, the app starts empty and says so', async (_label, text) => {
    const device = new FakeDevice();
    device.stored = text;
    const app = await device.open();
    expect(device.aside).toEqual([text]);
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: 'copy-1' });
    expect(app.state.data.presets).toEqual([]);
    expect(app.state.data.profiles).toEqual([{ id: 'standard', ...standard() }]);
    expect(app.state.data.history).toEqual([]);
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F5-04 a read error is handled like corrupted data', async () => {
    const device = new FakeDevice();
    device.failLoad = true;
    const app = await device.open();
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: 'copy-1' });
    expect(app.state.data.presets).toEqual([]);
  });

  it('P-F5-04 if the bad file cannot be moved it is never overwritten', async () => {
    const device = new FakeDevice();
    device.stored = '{oops';
    device.failSetAside = true;
    const app = await device.open();
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: null });
    addPreset(app, 4, 'one');
    device.runBlock(app, 25);
    await app.whenSaved();
    expect(device.stored).toBe('{oops');
    expect(device.saves).toBe(0);
  });
});
