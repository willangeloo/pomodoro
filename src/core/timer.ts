import type { BlockKind, Settings, TimerState } from './types';

/** What happened to a focus block that ended or was cut short. */
export interface EndedFocus {
  startedAt: number;
  endedAt: number;
  plannedMs: number;
  actualMs: number;
  status: 'completed' | 'interrupted';
}

export interface Transition {
  timer: TimerState;
  /** Set when a started focus block ended, was skipped or was reset. */
  ended: EndedFocus | null;
}

const MINUTE_MS = 60_000;

export function durationMs(kind: BlockKind, settings: Settings): number {
  const minutes = {
    focus: settings.focusMinutes,
    shortBreak: settings.shortBreakMinutes,
    longBreak: settings.longBreakMinutes,
  }[kind];
  return minutes * MINUTE_MS;
}

function idle(kind: BlockKind, completedInCycle: number, settings: Settings): TimerState {
  return {
    kind,
    status: 'idle',
    plannedMs: durationMs(kind, settings),
    elapsedMs: 0,
    resumedAt: null,
    startedAt: null,
    lastSeenAt: null,
    completedInCycle,
  };
}

export function initialTimer(settings: Settings): TimerState {
  return idle('focus', 0, settings);
}

export function elapsedMs(timer: TimerState, now: number): number {
  // Math.max: a system clock that is moved back must not add time to the block.
  const sinceResume = timer.resumedAt === null ? 0 : Math.max(0, now - timer.resumedAt);
  return Math.min(timer.plannedMs, timer.elapsedMs + sinceResume);
}

export function remainingMs(timer: TimerState, now: number): number {
  return timer.plannedMs - elapsedMs(timer, now);
}

/** mm:ss, rounded up to the next whole second: 25:00, 09:05, 00:00, 90:00. */
export function formatTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/** Starts an idle block or resumes a paused one; no change when already running. */
export function start(timer: TimerState, now: number): TimerState {
  if (timer.status === 'running') return timer;
  return { ...timer, status: 'running', resumedAt: now, startedAt: timer.startedAt ?? now, lastSeenAt: now };
}

export function pause(timer: TimerState, now: number): TimerState {
  if (timer.status !== 'running') return timer;
  return { ...timer, status: 'paused', elapsedMs: elapsedMs(timer, now), resumedAt: null, lastSeenAt: now };
}

function interrupted(timer: TimerState, now: number): EndedFocus | null {
  if (timer.kind !== 'focus' || timer.startedAt === null) return null;
  return {
    startedAt: timer.startedAt,
    endedAt: Math.max(timer.startedAt, now),
    plannedMs: timer.plannedMs,
    actualMs: elapsedMs(timer, now),
    status: 'interrupted',
  };
}

export function reset(timer: TimerState, settings: Settings, now: number): Transition {
  return { timer: idle(timer.kind, timer.completedInCycle, settings), ended: interrupted(timer, now) };
}

/** Moves to the next block, idle. A skipped focus block is not completed. */
export function skip(timer: TimerState, settings: Settings, now: number): Transition {
  const next =
    timer.kind === 'focus' ? idle('shortBreak', timer.completedInCycle, settings) : afterBreak(timer, settings);
  return { timer: next, ended: interrupted(timer, now) };
}

function afterBreak(timer: TimerState, settings: Settings): TimerState {
  return idle('focus', timer.kind === 'longBreak' ? 0 : timer.completedInCycle, settings);
}

/** When the running block's time is up, moves to the next block (idle); otherwise null. */
export function finishIfDue(timer: TimerState, settings: Settings, now: number): Transition | null {
  if (timer.resumedAt === null || timer.startedAt === null || remainingMs(timer, now) > 0) return null;
  if (timer.kind !== 'focus') return { timer: afterBreak(timer, settings), ended: null };
  const completed = timer.completedInCycle + 1;
  return {
    timer: idle(completed >= settings.longBreakInterval ? 'longBreak' : 'shortBreak', completed, settings),
    ended: {
      startedAt: timer.startedAt,
      // The moment the time was up, even if we only notice later.
      endedAt: Math.max(timer.startedAt, timer.resumedAt + timer.plannedMs - timer.elapsedMs),
      plannedMs: timer.plannedMs,
      actualMs: timer.plannedMs,
      status: 'completed',
    },
  };
}

/**
 * Keeps the time already counted when the system clock was moved back since `before`, the last time
 * it was read. Without this the block would stand still until the clock had caught up.
 */
export function followClock(timer: TimerState, before: number, now: number): TimerState {
  if (timer.status !== 'running' || now >= before) return timer;
  return { ...timer, elapsedMs: elapsedMs(timer, before), resumedAt: now, lastSeenAt: now };
}

/** Applies changed settings: an idle block takes the new duration, a started one keeps its own. */
export function applySettings(timer: TimerState, settings: Settings): TimerState {
  // Keeps the count sensible ("3 of 2" is not) when the interval gets shorter.
  const most = timer.kind === 'longBreak' ? settings.longBreakInterval : settings.longBreakInterval - 1;
  return {
    ...timer,
    completedInCycle: Math.min(timer.completedInCycle, most),
    plannedMs: timer.status === 'idle' ? durationMs(timer.kind, settings) : timer.plannedMs,
  };
}

/** After a restart: a block that was in progress becomes interrupted and starts over, idle. */
export function recover(timer: TimerState, settings: Settings): Transition {
  return reset(timer, settings, timer.lastSeenAt ?? 0);
}
