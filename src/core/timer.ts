import type { BlockKind, FocusRecord, Profile, TimerState } from './types';

/** What the timer needs to know about the chosen profile, preset and settings. */
export interface Rules {
  profile: Profile;
  /** Focus blocks in one run. */
  plannedBlocks: number;
  quickBreakMinutes: number;
  /** Whether a fresh start begins with a short start. */
  shortStart: boolean;
}

/** What happened to a focus block or short start that ended or was cut short. */
export type Ended = Pick<FocusRecord, 'kind' | 'startedAt' | 'endedAt' | 'plannedMs' | 'actualMs' | 'status'>;

export interface Transition {
  timer: TimerState;
  /** Set when a started focus block or short start is over. */
  ended: Ended | null;
}

const MINUTE_MS = 60_000;
/** No block can be made longer than this with Delay. */
export const MAX_BLOCK_MS = 180 * MINUTE_MS;

type Counters = Pick<TimerState, 'completedInCycle' | 'run' | 'doneInRun'>;

function durationMs(kind: BlockKind, { profile, quickBreakMinutes }: Rules): number {
  const minutes = {
    focus: profile.focusMinutes,
    shortStart: profile.shortBreakMinutes,
    shortBreak: profile.shortBreakMinutes,
    longBreak: profile.longBreakMinutes,
    quickBreak: quickBreakMinutes,
  }[kind];
  return minutes * MINUTE_MS;
}

function idle(kind: BlockKind, { completedInCycle, run, doneInRun }: Counters, rules: Rules): TimerState {
  return {
    kind,
    status: 'idle',
    plannedMs: durationMs(kind, rules),
    addedMs: 0,
    elapsedMs: 0,
    resumedAt: null,
    startedAt: null,
    lastSeenAt: null,
    completedInCycle,
    run,
    doneInRun,
    fresh: false,
    waitingFocus: null,
  };
}

/** Run 1 with nothing done, not running. */
export function freshTimer(rules: Rules): TimerState {
  const counters = { completedInCycle: 0, run: 1, doneInRun: 0 };
  return { ...idle(rules.shortStart ? 'shortStart' : 'focus', counters, rules), fresh: true };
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
  return { ...timer, status: 'running', resumedAt: now, startedAt: timer.startedAt ?? now, lastSeenAt: now, fresh: false };
}

export function pause(timer: TimerState, now: number): TimerState {
  if (timer.status !== 'running') return timer;
  return { ...timer, status: 'paused', elapsedMs: elapsedMs(timer, now), resumedAt: null, lastSeenAt: now };
}

/** How the focus block or short start in progress ends when it is left at `now`; null when there is none. */
function cutShort(timer: TimerState, now: number): Ended | null {
  if (timer.waitingFocus) return cutShort(timer.waitingFocus, timer.waitingFocus.lastSeenAt ?? now);
  if ((timer.kind !== 'focus' && timer.kind !== 'shortStart') || timer.startedAt === null) return null;
  const actualMs = elapsedMs(timer, now);
  return {
    kind: timer.kind,
    startedAt: timer.startedAt,
    endedAt: Math.max(timer.startedAt, now),
    plannedMs: timer.plannedMs,
    actualMs,
    // Only the time added with Delay was cut short: the block itself was done.
    status: actualMs >= timer.plannedMs - timer.addedMs ? 'completed' : 'interrupted',
  };
}

/** The block after this one, not running (a focus block that waited is paused). */
function following(timer: TimerState, completed: boolean, rules: Rules): TimerState {
  const { completedInCycle, run, doneInRun } = timer;
  switch (timer.kind) {
    case 'shortStart':
      return idle('focus', timer, rules);
    case 'quickBreak':
      return { ...timer.waitingFocus!, completedInCycle, run, doneInRun };
    case 'focus': {
      if (!completed) return idle('shortBreak', timer, rules);
      const cycle = completedInCycle + 1;
      const counters = { completedInCycle: cycle, run, doneInRun: Math.min(doneInRun + 1, rules.plannedBlocks) };
      return idle(cycle >= rules.profile.longBreakInterval ? 'longBreak' : 'shortBreak', counters, rules);
    }
    default:
      return nextRunIfDone(idle('focus', { completedInCycle: timer.kind === 'longBreak' ? 0 : completedInCycle, run, doneInRun }, rules), rules);
  }
}

/** A run is over when the next focus block comes up. */
function nextRunIfDone(timer: TimerState, { plannedBlocks }: Rules): TimerState {
  return timer.doneInRun >= plannedBlocks ? { ...timer, run: timer.run + 1, doneInRun: 0 } : timer;
}

/** Ends the block at once and starts the next one. */
export function leap(timer: TimerState, rules: Rules, now: number): Transition {
  const ended = timer.kind === 'quickBreak' ? null : cutShort(timer, now);
  return { timer: start(following(timer, ended?.status === 'completed', rules), now), ended };
}

/** Whether a delayed block reached its original length after it was last seen. From then on it counts as completed. */
export function passedOriginalLength(timer: TimerState, now: number): boolean {
  if (timer.addedMs === 0 || timer.lastSeenAt === null) return false;
  const original = timer.plannedMs - timer.addedMs;
  return elapsedMs(timer, timer.lastSeenAt) < original && elapsedMs(timer, now) >= original;
}

/** The same block at its own length, not running. A block that was done apart from its added time stays done. */
export function reset(timer: TimerState, rules: Rules, now: number): Transition {
  if (timer.kind === 'quickBreak') {
    return { timer: { ...idle('quickBreak', timer, rules), waitingFocus: timer.waitingFocus }, ended: null };
  }
  const ended = cutShort(timer, now);
  if (ended?.status === 'completed') return { timer: following(timer, true, rules), ended };
  const again = { ...idle(timer.kind, timer, rules), fresh: timer.fresh };
  return { timer: timer.kind === 'focus' ? nextRunIfDone(again, rules) : again, ended };
}

/** Leaves whatever is in progress for a fresh start. */
export function abandon(timer: TimerState, rules: Rules, now: number): Transition {
  return { timer: freshTimer(rules), ended: cutShort(timer, now) };
}

/** After a restart: the block that was in progress ended when the app was last seen. */
export function recover(timer: TimerState, rules: Rules): Transition {
  return abandon(timer, rules, timer.lastSeenAt ?? 0);
}

/** When the running block's time is up, moves to the next block; otherwise null. */
export function finishIfDue(timer: TimerState, rules: Rules, now: number): Transition | null {
  if (timer.resumedAt === null || timer.startedAt === null || remainingMs(timer, now) > 0) return null;
  const next = following(timer, true, rules);
  if (timer.kind !== 'focus' && timer.kind !== 'shortStart') return { timer: next, ended: null };
  return {
    // A short start leads straight into the focus block.
    timer: timer.kind === 'shortStart' ? start(next, now) : next,
    ended: {
      kind: timer.kind,
      startedAt: timer.startedAt,
      // The moment the time was up, even if we only notice later.
      endedAt: Math.max(timer.startedAt, timer.resumedAt + timer.plannedMs - timer.elapsedMs),
      plannedMs: timer.plannedMs,
      actualMs: timer.plannedMs,
      status: 'completed',
    },
  };
}

export function canDelay(timer: TimerState, ms: number): boolean {
  return timer.status !== 'idle' && timer.plannedMs + ms <= MAX_BLOCK_MS;
}

/** Makes a started block longer. */
export function delay(timer: TimerState, ms: number): TimerState {
  return { ...timer, plannedMs: timer.plannedMs + ms, addedMs: timer.addedMs + ms };
}

/**
 * Goes on with a block whose time was up, for `ms` more. `before` is that block, `current` what came
 * after it: a focus block that came back after a quick break waits again with the time it has left.
 */
export function goOn(before: TimerState, current: TimerState, ms: number, now: number): TimerState {
  return {
    ...delay(before, ms),
    status: 'running',
    elapsedMs: before.plannedMs,
    resumedAt: now,
    lastSeenAt: now,
    waitingFocus: before.waitingFocus && pause(current, now),
  };
}

/** A quick break in a started focus block, which waits. */
export function quickBreak(timer: TimerState, rules: Rules, now: number): TimerState {
  return { ...start(idle('quickBreak', timer, rules), now), waitingFocus: pause(timer, now) };
}

/**
 * Keeps the time already counted when the system clock was moved back since `before`, the last time
 * it was read. Without this the block would stand still until the clock had caught up.
 */
export function followClock(timer: TimerState, before: number, now: number): TimerState {
  if (timer.status !== 'running' || now >= before) return timer;
  return { ...timer, elapsedMs: elapsedMs(timer, before), resumedAt: now, lastSeenAt: now };
}

/** Applies changed rules: an idle block takes its new length, a started one keeps its own. */
export function applyRules(timer: TimerState, rules: Rules): TimerState {
  if (timer.fresh) return freshTimer(rules);
  const { longBreakInterval } = rules.profile;
  const changed = {
    ...timer,
    // Keeps the counts sensible ("3 of 2" is not) when a number gets smaller.
    completedInCycle: Math.min(timer.completedInCycle, timer.kind === 'longBreak' ? longBreakInterval : longBreakInterval - 1),
    doneInRun: Math.min(timer.doneInRun, rules.plannedBlocks),
    plannedMs: timer.status === 'idle' ? durationMs(timer.kind, rules) : timer.plannedMs,
  };
  return timer.kind === 'focus' && timer.status === 'idle' ? nextRunIfDone(changed, rules) : changed;
}
