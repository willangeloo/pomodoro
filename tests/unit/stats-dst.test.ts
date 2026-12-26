// Own file: the time zone must be set before any date is created.
process.env.TZ = 'America/New_York';

import { describe, expect, it } from 'vitest';
import { last7Days, thisWeek } from '../../src/core/stats';
import type { FocusRecord } from '../../src/core/types';
import { MINUTE } from './helpers';

const record = (month: number, day: number, h: number, min = 0): FocusRecord => {
  const startedAt = new Date(2026, month, day, h, min).getTime();
  return {
    id: `r${startedAt}`,
    startedAt,
    endedAt: startedAt + 25 * MINUTE,
    plannedMs: 25 * MINUTE,
    actualMs: 25 * MINUTE,
    taskId: null,
    taskName: null,
    status: 'completed',
    kind: 'focus',
  };
};

describe('F4 daylight saving', () => {
  it('P-F4-04 the week with the spring change keeps seven local days', () => {
    // Clocks jump forward on Sunday 8 March 2026.
    expect(new Date(2026, 2, 7).getTimezoneOffset()).not.toBe(new Date(2026, 2, 9).getTimezoneOffset());
    const list = [record(2, 2, 0), record(2, 8, 23, 30), record(2, 9, 0)];
    const week = thisWeek(list, new Date(2026, 2, 8, 23, 45).getTime());
    expect(week.map((d) => d.day)).toEqual([2, 3, 4, 5, 6, 7, 8].map((d) => new Date(2026, 2, d)));
    expect(week.map((d) => d.blocks)).toEqual([1, 0, 0, 0, 0, 0, 1]);
  });

  it('P-F4-05 the last 7 days across the autumn change are local calendar days', () => {
    // Clocks go back on Sunday 1 November 2026.
    const days = last7Days([record(9, 31, 23, 30), record(10, 1, 23, 30)], new Date(2026, 10, 3, 0, 30).getTime());
    expect(days.map((d) => d.day)).toEqual(
      [[9, 28], [9, 29], [9, 30], [9, 31], [10, 1], [10, 2], [10, 3]].map(([m, d]) => new Date(2026, m!, d)),
    );
    expect(days.map((d) => d.blocks)).toEqual([0, 0, 0, 1, 1, 0, 0]);
  });
});
