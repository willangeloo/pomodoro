import type { FocusRecord } from './types';

export interface DayTotal {
  /** Local midnight at the start of the day. */
  day: Date;
  /** Completed focus blocks. */
  blocks: number;
  /** Focused minutes in completed blocks and short starts. */
  minutes: number;
}

/** Local midnight of the day of `time`, moved by whole calendar days (safe across daylight saving). */
function localDay(time: number, plusDays = 0): Date {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plusDays);
}

function totals(history: FocusRecord[], firstDay: Date, count: number): DayTotal[] {
  const days = Array.from({ length: count }, (_, i) => ({ day: localDay(firstDay.getTime(), i), blocks: 0, minutes: 0 }));
  const byDay = new Map(days.map((d) => [d.day.getTime(), d]));
  for (const record of history) {
    if (record.status !== 'completed') continue;
    // A block counts on the local day it started.
    const total = byDay.get(localDay(record.startedAt).getTime());
    if (!total) continue;
    if (record.kind === 'focus') total.blocks += 1;
    total.minutes += record.actualMs / 60_000;
  }
  return days;
}

export function today(history: FocusRecord[], now: number): DayTotal {
  return totals(history, localDay(now), 1)[0]!;
}

/** Seven days, Monday to Sunday, of the week that contains `now`. */
export function thisWeek(history: FocusRecord[], now: number): DayTotal[] {
  const daysSinceMonday = (new Date(now).getDay() + 6) % 7;
  return totals(history, localDay(now, -daysSinceMonday), 7);
}

/** Seven days ending today, oldest first. */
export function last7Days(history: FocusRecord[], now: number): DayTotal[] {
  return totals(history, localDay(now, -6), 7);
}

/** 'all', 'none' (blocks without a preset) or a preset's id. */
export type HistoryFilter = { type: 'all' } | { type: 'none' } | { type: 'preset'; id: string };

/** Most recent start first. */
export function historyList(history: FocusRecord[], filter: HistoryFilter): FocusRecord[] {
  return history
    .filter((r) => filter.type === 'all' || r.taskId === (filter.type === 'preset' ? filter.id : null))
    .sort((a, b) => b.startedAt - a.startedAt);
}
