import type { FocusRecord } from './types';

const HEADER = ['start', 'end', 'planned_minutes', 'actual_minutes', 'task', 'status', 'kind'];
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * CSV (RFC 4180, CRLF line ends, UTF-8 byte order mark so that Excel shows accents), oldest first.
 * Times are local, "YYYY-MM-DD HH:MM:SS"; minutes have at most 2 decimals; no preset is an empty "task".
 */
export function historyToCsv(history: FocusRecord[]): string {
  const rows = history.map((r) => [
    localTime(r.startedAt),
    localTime(r.endedAt),
    minutes(r.plannedMs),
    minutes(r.actualMs),
    r.taskName ?? '',
    r.status,
    r.kind === 'focus' ? 'focus' : 'short_start',
  ]);
  return BYTE_ORDER_MARK + [HEADER, ...rows].map((row) => row.map(quote).join(',') + '\r\n').join('');
}

function quote(field: string): string {
  return /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}

function minutes(ms: number): string {
  return String(Math.round(ms / 600) / 100);
}

function localTime(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  const date = [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
  return `${date} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(':')}`;
}
