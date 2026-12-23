import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { historyList, last7Days, thisWeek, today } from '../../src/core/stats';
import type { FocusRecord } from '../../src/core/types';
import { FakeDevice, MINUTE } from './helpers';

const open = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  return { device, app };
};
const history = (app: App) => app.state.data.history;
const at = (d: number, h = 9, min = 0) => new Date(2026, 2, d, h, min).getTime(); // March 2026
const record = (startedAt: number, over: Partial<FocusRecord> = {}): FocusRecord => ({
  id: `r${startedAt}`,
  startedAt,
  endedAt: startedAt + 25 * MINUTE,
  plannedMs: 25 * MINUTE,
  actualMs: 25 * MINUTE,
  taskId: null,
  taskName: null,
  status: 'completed',
  ...over,
});
const interrupted = (startedAt: number) => record(startedAt, { status: 'interrupted', actualMs: 10 * MINUTE });
const totals = (days: { blocks: number; minutes: number }[]) => days.map((d) => [d.blocks, d.minutes]);
const zeros = (n: number) => Array.from({ length: n }, () => [0, 0]);

describe('F4 history and stats', () => {
  it('P-F4-01 saves a completed block with all fields, pauses excluded', async () => {
    const { device, app } = await open();
    app.addTask('write', null);
    const taskId = app.state.data.tasks[0]!.id;
    app.setActiveTask(taskId);
    const startedAt = device.time;
    app.start();
    device.jump(app, 10 * MINUTE);
    app.pause();
    device.jump(app, 7 * MINUTE);
    app.start();
    device.jump(app, 15 * MINUTE);
    expect(history(app)).toEqual([
      {
        id: expect.any(String),
        startedAt,
        endedAt: startedAt + 32 * MINUTE,
        plannedMs: 25 * MINUTE,
        actualMs: 25 * MINUTE,
        taskId,
        taskName: 'write',
        status: 'completed',
      },
    ]);
  });

  it('P-F4-01 saves an interrupted block without a task', async () => {
    const { device, app } = await open();
    const startedAt = device.time;
    app.start();
    device.jump(app, 3 * MINUTE);
    app.reset();
    expect(history(app)).toEqual([
      expect.objectContaining({
        startedAt,
        endedAt: startedAt + 3 * MINUTE,
        plannedMs: 25 * MINUTE,
        actualMs: 3 * MINUTE,
        taskId: null,
        taskName: null,
        status: 'interrupted',
      }),
    ]);
  });

  it('P-F4-01 breaks are not saved as focus blocks', async () => {
    const { device, app } = await open();
    device.runBlock(app, 25);
    device.runBlock(app, 5);
    app.skip();
    app.start();
    app.reset();
    expect(history(app)).toHaveLength(1);
  });

  it.each(['reset', 'skip'] as const)('P-F4-02 %s before the end saves an interrupted block', async (action) => {
    const { device, app } = await open();
    app.start();
    device.jump(app, 24 * MINUTE + 59_000);
    app[action]();
    expect(history(app).map((r) => r.status)).toEqual(['interrupted']);
    expect(today(history(app), device.time)).toMatchObject({ blocks: 0, minutes: 0 });
  });

  it('P-F4-02 interrupted blocks are in no total', () => {
    const list = [record(at(11)), interrupted(at(11, 10))];
    const now = at(11, 18);
    expect(today(list, now)).toMatchObject({ blocks: 1, minutes: 25 });
    expect(totals(thisWeek(list, now))[2]).toEqual([1, 25]);
    expect(totals(last7Days(list, now))[6]).toEqual([1, 25]);
  });

  it('P-F4-02 pausing alone saves nothing', async () => {
    const { device, app } = await open();
    app.start();
    device.jump(app, MINUTE);
    app.pause();
    expect(history(app)).toEqual([]);
  });

  it('P-F4-03 today counts completed blocks and minutes of the local day', () => {
    const list = [record(at(10, 23)), record(at(11, 0, 0)), record(at(11, 8), { actualMs: 50 * MINUTE })];
    const day = today(list, at(11, 12));
    expect(day).toMatchObject({ blocks: 2, minutes: 75 });
    expect(day.day).toEqual(new Date(2026, 2, 11));
  });

  it('P-F4-03 the last minute of the day still belongs to it', () => {
    expect(today([record(at(11, 23, 59))], at(11, 23, 59))).toMatchObject({ blocks: 1 });
  });

  it('P-F4-03 a day without completed blocks is zero', () => {
    expect(today([record(at(10)), interrupted(at(11))], at(11, 12))).toMatchObject({ blocks: 0, minutes: 0 });
  });

  it('P-F4-04 the week runs Monday to Sunday with totals per day', () => {
    const list = [record(at(9, 0, 0)), record(at(11)), record(at(11, 10)), record(at(15, 23, 59))];
    const week = thisWeek(list, at(11, 12));
    expect(week.map((d) => d.day)).toEqual([9, 10, 11, 12, 13, 14, 15].map((d) => new Date(2026, 2, d)));
    expect(totals(week)).toEqual([[1, 25], [0, 0], [2, 50], [0, 0], [0, 0], [0, 0], [1, 25]]);
  });

  it('P-F4-04 on a Sunday the week is the one that started six days before', () => {
    const week = thisWeek([record(at(9))], at(15, 23, 59));
    expect(week[0]!.day).toEqual(new Date(2026, 2, 9));
    expect(week[6]!.day).toEqual(new Date(2026, 2, 15));
    expect(week[0]!.blocks).toBe(1);
  });

  it('P-F4-04 blocks of the previous and next week are excluded', () => {
    const week = thisWeek([record(at(8, 23, 59)), record(at(16, 0, 0))], at(11));
    expect(totals(week)).toEqual(zeros(7));
  });

  it('P-F4-05 gives the last 7 days, oldest first, including zero days', () => {
    const days = last7Days([record(at(5)), record(at(11))], at(11, 12));
    expect(days.map((d) => d.day)).toEqual([5, 6, 7, 8, 9, 10, 11].map((d) => new Date(2026, 2, d)));
    expect(days.map((d) => d.minutes)).toEqual([25, 0, 0, 0, 0, 0, 25]);
  });

  it('P-F4-05 an empty history still gives 7 days', () => {
    expect(totals(last7Days([], at(11)))).toEqual(zeros(7));
  });

  it('P-F4-05 older blocks are left out', () => {
    expect(totals(last7Days([record(at(4, 23, 59))], at(11)))).toEqual(zeros(7));
  });

  it('P-F4-06 a block across midnight counts on the day it started', async () => {
    const { device, app } = await open();
    device.time = at(11, 23, 50);
    device.runBlock(app, 25);
    const days = last7Days(history(app), device.time);
    expect(totals(days).slice(5)).toEqual([[1, 25], [0, 0]]);
    expect(today(history(app), device.time).blocks).toBe(0);
  });

  it('P-F4-06 a block across Sunday midnight stays in the old week', () => {
    const list = [record(at(15, 23, 50))];
    expect(totals(thisWeek(list, at(15, 23, 55)))[6]).toEqual([1, 25]);
    expect(totals(thisWeek(list, at(16, 0, 20)))).toEqual(zeros(7));
  });

  it('P-F4-06 an interrupted block across midnight counts on neither day', () => {
    const days = last7Days([interrupted(at(10, 23, 55))], at(11, 1));
    expect(totals(days)).toEqual(zeros(7));
  });

  const list = [
    record(at(9), { taskId: 'a', taskName: 'A' }),
    interrupted(at(10)),
    record(at(11), { taskId: 'b', taskName: 'B' }),
  ];
  const starts = (records: FocusRecord[]) => records.map((r) => r.startedAt);

  it('P-F4-07 lists the most recent blocks first, including interrupted', () => {
    expect(starts(historyList(list, { type: 'all' }))).toEqual([at(11), at(10), at(9)]);
    expect(starts(list)).toEqual([at(9), at(10), at(11)]);
  });

  it('P-F4-07 filters by task and by no task', () => {
    expect(starts(historyList(list, { type: 'task', id: 'a' }))).toEqual([at(9)]);
    expect(starts(historyList(list, { type: 'none' }))).toEqual([at(10)]);
  });

  it('P-F4-07 an unknown task gives an empty list', () => {
    expect(historyList(list, { type: 'task', id: 'missing' })).toEqual([]);
  });
});
