import { describe, expect, it } from 'vitest';
import { today } from '../../src/core/stats';
import { FakeDevice, MINUTE } from './helpers';

const open = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  return { device, app };
};

describe('F5 storage', () => {
  it('P-F5-01 tasks, history and settings are there after reopening', async () => {
    const { device, app } = await open();
    app.updateSettings({ focusMinutes: 30, theme: 'dark', autoStart: false });
    app.addTask('one', 2);
    app.setActiveTask(app.state.data.tasks[0]!.id);
    device.runBlock(app, 30);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.data).toEqual(app.state.data);
    expect(again.state.notice).toBeNull();
  });

  it('P-F5-01 the last of many quick changes is the one saved', async () => {
    const { device, app } = await open();
    for (let i = 1; i <= 20; i++) app.addTask(`task ${i}`, null);
    await app.whenSaved();
    expect((await device.open()).state.data.tasks).toHaveLength(20);
  });

  it('P-F5-01 a failed save is reported and the next one can succeed', async () => {
    const { device, app } = await open();
    device.failSave = true;
    app.addTask('one', null);
    await app.whenSaved();
    expect(app.state.notice).toEqual({ type: 'saveFailed' });
    app.dismissNotice();
    expect(app.state.notice).toBeNull();
    device.failSave = false;
    app.addTask('two', null);
    await app.whenSaved();
    expect((await device.open()).state.data.tasks.map((t) => t.name)).toEqual(['one', 'two']);
  });

  it('P-F5-02 closing mid-block keeps history and does not complete the block', async () => {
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
    expect(again.state.data.timer).toMatchObject({ kind: 'focus', status: 'idle', completedInCycle: 1 });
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
    expect(app.state.data.tasks).toEqual([]);
    expect(app.state.data.history).toEqual([]);
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F5-04 a read error is handled like corrupted data', async () => {
    const device = new FakeDevice();
    device.failLoad = true;
    const app = await device.open();
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: 'copy-1' });
    expect(app.state.data.tasks).toEqual([]);
  });

  it('P-F5-04 if the bad file cannot be moved it is never overwritten', async () => {
    const device = new FakeDevice();
    device.stored = '{oops';
    device.failSetAside = true;
    const app = await device.open();
    expect(app.state.notice).toEqual({ type: 'dataUnreadable', copy: null });
    app.addTask('one', null);
    device.runBlock(app, 25);
    await app.whenSaved();
    expect(device.stored).toBe('{oops');
    expect(device.saves).toBe(0);
  });
});
