/** Reads data and backups made by version 1.0.0 of the app and converts them. */

import { BLOCKS, checkPreset } from './presets';
import { STANDARD, STANDARD_ID } from './profiles';
import { DEFAULT_DEVICE, DEFAULT_SETTINGS } from './settings';
import type { AppData, Preset, TimerState, UserData } from './types';
import {
  amount,
  bool,
  check,
  list,
  nullable,
  object,
  oneOf,
  orNull,
  profileNumbers,
  recordWithoutKind,
  text,
  THEMES,
  time,
  uniqueIds,
  whole,
} from './validate';

/** Tasks become presets, done or not. */
function preset(value: unknown): Preset {
  const task = object(value);
  const result = {
    id: text(task.id),
    name: text(task.name),
    blocks: nullable(task.estimate, amount) ?? BLOCKS.default,
    profileId: STANDARD_ID,
  };
  check(checkPreset(result.name.trim(), result.blocks) === null);
  return result;
}

function userData(value: unknown): UserData {
  const d = object(value);
  const settings = object(d.settings);
  const data: UserData = {
    settings: {
      ...DEFAULT_SETTINGS,
      autoStart: bool(settings.autoStart),
      muted: bool(settings.muted),
      theme: oneOf(settings.theme, THEMES),
    },
    profiles: [{ ...STANDARD, ...profileNumbers(settings) }],
    activeProfileId: STANDARD_ID,
    presets: list(d.tasks, preset),
    loadedPresetId: nullable(d.activeTaskId, text),
    history: list(d.history, (record) => ({ ...recordWithoutKind(record), kind: 'focus' as const })),
  };
  uniqueIds(data.presets);
  uniqueIds(data.history);
  check(data.loadedPresetId === null || data.presets.some((p) => p.id === data.loadedPresetId));
  return data;
}

function timer(value: unknown): TimerState {
  const t = object(value);
  const result: TimerState = {
    kind: oneOf(t.kind, ['focus', 'shortBreak', 'longBreak']),
    status: oneOf(t.status, ['idle', 'running', 'paused']),
    plannedMs: amount(t.plannedMs),
    addedMs: 0,
    elapsedMs: amount(t.elapsedMs),
    resumedAt: nullable(t.resumedAt, time),
    startedAt: nullable(t.startedAt, time),
    lastSeenAt: nullable(t.lastSeenAt, time),
    completedInCycle: whole(t.completedInCycle),
    run: 1,
    doneInRun: 0,
    fresh: false,
    waitingFocus: null,
  };
  const started = result.status !== 'idle';
  check(started === (result.startedAt !== null) && started === (result.lastSeenAt !== null));
  check((result.status === 'running') === (result.resumedAt !== null));
  return result;
}

export function convertUserData(value: unknown): UserData | null {
  return orNull(() => userData(value));
}

export function convertAppData(value: unknown): AppData | null {
  return orNull(() => ({ ...userData(value), device: DEFAULT_DEVICE, timer: timer(object(value).timer) }));
}
