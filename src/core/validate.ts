/** Checks data that comes from a file. Returns a clean copy with only the known fields, or null. */

import { type NumberSetting, isAllowed, LIMITS } from './settings';
import { checkTask } from './tasks';
import type { AppData, FocusRecord, Settings, Task, TimerState, UserData } from './types';

type Json = Record<string, unknown>;

/** Thrown inside this file only. */
class Invalid extends Error {}

function check(condition: boolean): asserts condition {
  if (!condition) throw new Invalid();
}

export function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function object(value: unknown): Json {
  check(isObject(value));
  return value;
}

function list<T>(value: unknown, item: (v: unknown) => T): T[] {
  check(Array.isArray(value));
  return value.map(item);
}

function text(value: unknown): string {
  check(typeof value === 'string');
  return value;
}

function bool(value: unknown): boolean {
  check(typeof value === 'boolean');
  return value;
}

function oneOf<const T extends string>(value: unknown, options: readonly T[]): T {
  const found = options.find((o) => o === value);
  check(found !== undefined);
  return found;
}

function amount(value: unknown): number {
  check(typeof value === 'number' && Number.isFinite(value) && value >= 0);
  return value;
}

function time(value: unknown): number {
  check(typeof value === 'number' && !Number.isNaN(new Date(value).getTime()));
  return value;
}

function nullable<T>(value: unknown, item: (v: unknown) => T): T | null {
  return value === null ? null : item(value);
}

function uniqueIds(items: { id: string }[]): void {
  check(new Set(items.map((i) => i.id)).size === items.length);
}

function settings(value: unknown): Settings {
  const s = object(value);
  const number = (key: NumberSetting): number => {
    const n = s[key];
    check(typeof n === 'number' && key in LIMITS && isAllowed(key, n));
    return n;
  };
  return {
    focusMinutes: number('focusMinutes'),
    shortBreakMinutes: number('shortBreakMinutes'),
    longBreakMinutes: number('longBreakMinutes'),
    longBreakInterval: number('longBreakInterval'),
    autoStart: bool(s.autoStart),
    muted: bool(s.muted),
    theme: oneOf(s.theme, ['system', 'light', 'dark']),
  };
}

function task(value: unknown): Task {
  const t = object(value);
  const result = {
    id: text(t.id),
    name: text(t.name),
    estimate: nullable(t.estimate, amount),
    done: bool(t.done),
  };
  check(checkTask(result.name.trim(), result.estimate) === null);
  return result;
}

function record(value: unknown): FocusRecord {
  const r = object(value);
  const result = {
    id: text(r.id),
    startedAt: time(r.startedAt),
    endedAt: time(r.endedAt),
    plannedMs: amount(r.plannedMs),
    actualMs: amount(r.actualMs),
    taskId: nullable(r.taskId, text),
    taskName: nullable(r.taskName, text),
    status: oneOf(r.status, ['completed', 'interrupted']),
  };
  // The end may be before the start: the app itself records that when the system clock is moved back.
  check(result.actualMs <= result.plannedMs && result.plannedMs <= LIMITS.focusMinutes.max * 60_000);
  return result;
}

function userData(value: unknown): UserData {
  const d = object(value);
  const data = {
    settings: settings(d.settings),
    tasks: list(d.tasks, task),
    activeTaskId: nullable(d.activeTaskId, text),
    history: list(d.history, record),
  };
  uniqueIds(data.tasks);
  uniqueIds(data.history);
  check(data.activeTaskId === null || data.tasks.some((t) => t.id === data.activeTaskId && !t.done));
  return data;
}

function timer(value: unknown): TimerState {
  const t = object(value);
  const result = {
    kind: oneOf(t.kind, ['focus', 'shortBreak', 'longBreak']),
    status: oneOf(t.status, ['idle', 'running', 'paused']),
    plannedMs: amount(t.plannedMs),
    elapsedMs: amount(t.elapsedMs),
    resumedAt: nullable(t.resumedAt, time),
    startedAt: nullable(t.startedAt, time),
    lastSeenAt: nullable(t.lastSeenAt, time),
    completedInCycle: amount(t.completedInCycle),
  };
  const started = result.status !== 'idle';
  check(started === (result.startedAt !== null) && started === (result.lastSeenAt !== null));
  check((result.status === 'running') === (result.resumedAt !== null));
  check(Number.isInteger(result.completedInCycle));
  return result;
}

function orNull<T>(parse: () => T): T | null {
  try {
    return parse();
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

export function parseUserData(value: unknown): UserData | null {
  return orNull(() => userData(value));
}

export function parseAppData(value: unknown): AppData | null {
  return orNull(() => ({ ...userData(value), timer: timer(object(value).timer) }));
}

export function parseJson(source: string): { value: unknown } | null {
  try {
    // Editors on Windows may add a byte order mark, which JSON.parse refuses.
    return { value: JSON.parse(source.replace(/^\uFEFF/, '')) as unknown };
  } catch {
    return null;
  }
}
