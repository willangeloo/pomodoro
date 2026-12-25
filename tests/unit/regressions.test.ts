import { describe, expect, it } from 'vitest';
import { FakeDevice, MINUTE } from './helpers';

// Each of these guards a bug found in review.
describe('regressions', () => {
  it('P-F1-08 the block goes on when the system clock is moved back', async () => {
    const device = new FakeDevice();
    const app = await device.open();
    app.start();
    device.jump(app, 10 * MINUTE);
    device.jump(app, -60 * MINUTE);
    expect(app.timeLeft).toBe('15:00');
    device.jump(app, 5 * MINUTE);
    expect(app.timeLeft).toBe('10:00');
    device.jump(app, 10 * MINUTE);
    const [record] = app.state.data.history;
    expect(record).toMatchObject({ status: 'completed', actualMs: 25 * MINUTE });
    expect(record!.endedAt).toBeGreaterThanOrEqual(record!.startedAt);
    await app.whenSaved();
    expect((await device.open()).state.notice).toBeNull();
  });

  it('P-F5-01 a failed save is tried again without another change', async () => {
    const device = new FakeDevice();
    const app = await device.open();
    device.failSave = true;
    app.addTask('Alpha', null);
    await app.whenSaved();
    expect(app.state.notice).toEqual({ type: 'saveFailed' });
    app.dismissNotice();
    device.jump(app, 31_000);
    await app.whenSaved();
    expect(app.state.notice).toBeNull(); // Still failing, but the user already knows.
    device.failSave = false;
    device.jump(app, 31_000);
    await app.whenSaved();
    expect((await device.open()).state.data.tasks).toHaveLength(1);
  });

  it('P-F5-01 a dismissed save failure stays dismissed while a block runs', async () => {
    const device = new FakeDevice();
    const app = await device.open();
    app.start();
    await app.whenSaved();
    device.failSave = true;
    app.addTask('Alpha', null);
    await app.whenSaved();
    app.dismissNotice();
    for (let i = 0; i < 5; i++) {
      device.jump(app, 31_000);
      await app.whenSaved();
    }
    expect(app.state.notice).toBeNull();
  });

  it.each([
    ['longer than any block', { plannedMs: 1e300, actualMs: 1e300 }],
    ['real time over planned time', { plannedMs: MINUTE, actualMs: 2 * MINUTE }],
  ])('P-F6-04 a backup with an impossible duration is refused: %s', async (_, patch) => {
    const device = new FakeDevice();
    const app = await device.open();
    device.runBlock(app, 25);
    const backup = JSON.parse(app.exportBackup());
    Object.assign(backup.history[0], patch);
    expect(app.readBackup(JSON.stringify(backup))).toEqual({ ok: false, error: 'invalidData' });
  });

  it.each(['done', 'deleted', 'inactive'])('P-F2-03 a block that was already over counts for a task that is %s before the next tick', async (how) => {
    const device = new FakeDevice();
    const app = await device.open();
    app.addTask('Alpha', null);
    const { id } = app.state.data.tasks[0]!;
    app.setActiveTask(id);
    app.start();
    device.time += 25 * MINUTE;
    if (how === 'done') app.setTaskDone(id, true);
    else if (how === 'deleted') app.deleteTask(id);
    else app.setActiveTask(null);
    expect(app.state.data.history).toMatchObject([{ taskId: id, status: 'completed' }]);
  });
});
