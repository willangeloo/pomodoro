/** Checks data that comes from a file. Returns a clean copy with only the known fields, or null. */

import { checkPreset } from './presets';
import { checkProfile, isAllowed, PROFILE_NUMBERS, STANDARD_ID } from './profiles';
import { DEFAULT_DEVICE, DEFAULT_SETTINGS, EXTRA_MINUTES } from './settings';
import { MAX_BLOCK_MS } from './timer';
import type { AppData, DeviceData, FocusRecord, Preset, Profile, Settings, TimerState, UserData } from './types';

type Json = Record<string, unknown>;

/** Thrown inside this file only. */
class Invalid extends Error {}

export function check(condition: boolean): asserts condition {
  if (!condition) throw new Invalid();
}

export function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function object(value: unknown): Json {
  check(isObject(value));
  return value;
}

export function list<T>(value: unknown, item: (v: unknown) => T): T[] {
  check(Array.isArray(value));
  return value.map(item);
}

export function text(value: unknown): string {
  check(typeof value === 'string');
  return value;
}

export function bool(value: unknown): boolean {
  check(typeof value === 'boolean');
  return value;
}

export function oneOf<const T extends string>(value: unknown, options: readonly T[]): T {
  const found = options.find((o) => o === value);
  check(found !== undefined);
  return found;
}

export function amount(value: unknown): number {
  check(typeof value === 'number' && Number.isFinite(value) && value >= 0);
  return value;
}

export function time(value: unknown): number {
  check(typeof value === 'number' && !Number.isNaN(new Date(value).getTime()));
  return value;
}

export function nullable<T>(value: unknown, item: (v: unknown) => T): T | null {
  return value === null ? null : item(value);
}

export function uniqueIds(items: { id: string }[]): void {
  check(new Set(items.map((i) => i.id)).size === items.length);
}

export function whole(value: unknown): number {
  const n = amount(value);
  check(Number.isInteger(n));
  return n;
}

/** What an earlier version did not have yet gets its default. */
function settings(value: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS, ...object(value) };
  const extra = (minutes: unknown) => {
    const found = EXTRA_MINUTES.find((m) => m === minutes);
    check(found !== undefined);
    return found;
  };
  return {
    delayMinutes: extra(s.delayMinutes),
    quickBreakMinutes: extra(s.quickBreakMinutes),
    shortStart: bool(s.shortStart),
    autoStart: bool(s.autoStart),
    muted: bool(s.muted),
    repeatSound: bool(s.repeatSound),
    lowerVolume: bool(s.lowerVolume),
    balloon: bool(s.balloon),
    timeUp: bool(s.timeUp),
    theme: oneOf(s.theme, THEMES),
  };
}

function device(value: unknown): DeviceData {
  const d = { ...DEFAULT_DEVICE, ...object(value) };
  return {
    trayHintShown: bool(d.trayHintShown),
    checkUpdates: bool(d.checkUpdates),
    lastUpdateCheckAt: nullable(d.lastUpdateCheckAt, time),
  };
}

export const THEMES = ['system', 'light', 'dark'] as const;

/** The four numbers of a profile. */
export function profileNumbers(value: unknown): Omit<Profile, 'id' | 'name'> {
  const p = object(value);
  const [focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakInterval] = PROFILE_NUMBERS.map((key) => {
    const n = amount(p[key]);
    check(isAllowed(key, n));
    return n;
  }) as [number, number, number, number];
  return { focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakInterval };
}

function profile(value: unknown): Profile {
  const p = object(value);
  return { id: text(p.id), name: text(p.name), ...profileNumbers(p) };
}

function preset(value: unknown): Preset {
  const p = object(value);
  const result = { id: text(p.id), name: text(p.name), blocks: amount(p.blocks), profileId: text(p.profileId) };
  check(checkPreset(result.name.trim(), result.blocks) === null);
  return result;
}

/** A history entry, apart from its kind. */
export function recordWithoutKind(value: unknown): Omit<FocusRecord, 'kind'> {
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
  check(result.actualMs <= result.plannedMs && result.plannedMs <= MAX_BLOCK_MS);
  return result;
}

function record(value: unknown): FocusRecord {
  return { ...recordWithoutKind(value), kind: oneOf(object(value).kind, ['focus', 'shortStart']) };
}

function userData(value: unknown): UserData {
  const d = object(value);
  const data = {
    settings: settings(d.settings),
    profiles: list(d.profiles, profile),
    activeProfileId: text(d.activeProfileId),
    presets: list(d.presets, preset),
    loadedPresetId: nullable(d.loadedPresetId, text),
    history: list(d.history, record),
  };
  uniqueIds(data.profiles);
  uniqueIds(data.presets);
  uniqueIds(data.history);
  data.profiles.forEach((p, i) => check(checkProfile(p, data.profiles.slice(0, i)) === null));
  const known = (id: string) => data.profiles.some((p) => p.id === id);
  check(known(STANDARD_ID) && known(data.activeProfileId) && data.presets.every((p) => known(p.profileId)));
  check(data.loadedPresetId === null || data.presets.some((p) => p.id === data.loadedPresetId));
  return data;
}

function timer(value: unknown): TimerState {
  const t = object(value);
  const result: TimerState = {
    kind: oneOf(t.kind, ['focus', 'shortStart', 'shortBreak', 'longBreak', 'quickBreak']),
    status: oneOf(t.status, ['idle', 'running', 'paused']),
    plannedMs: amount(t.plannedMs),
    addedMs: amount(t.addedMs),
    elapsedMs: amount(t.elapsedMs),
    resumedAt: nullable(t.resumedAt, time),
    startedAt: nullable(t.startedAt, time),
    lastSeenAt: nullable(t.lastSeenAt, time),
    completedInCycle: whole(t.completedInCycle),
    run: whole(t.run),
    doneInRun: whole(t.doneInRun),
    fresh: bool(t.fresh),
    waitingFocus: nullable(t.waitingFocus, timer),
  };
  const started = result.status !== 'idle';
  check(started === (result.startedAt !== null) && started === (result.lastSeenAt !== null));
  check((result.status === 'running') === (result.resumedAt !== null));
  check(result.plannedMs <= MAX_BLOCK_MS && result.addedMs <= result.plannedMs && result.run >= 1);
  const { waitingFocus: waiting } = result;
  check((result.kind === 'quickBreak') === (waiting !== null));
  check(waiting === null || (waiting.kind === 'focus' && waiting.status === 'paused'));
  return result;
}

export function orNull<T>(parse: () => T): T | null {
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
  return orNull(() => {
    const d = object(value);
    return { ...userData(d), device: device(d.device === undefined ? {} : d.device), timer: timer(d.timer) };
  });
}

export function parseJson(source: string): { value: unknown } | null {
  try {
    // Editors on Windows may add a byte order mark, which JSON.parse refuses.
    return { value: JSON.parse(source.replace(/^\uFEFF/, '')) as unknown };
  } catch {
    return null;
  }
}
