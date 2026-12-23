import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStart: false,
  muted: false,
  theme: 'system',
};

export type NumberSetting = 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'longBreakInterval';

export const LIMITS: Record<NumberSetting, { min: number; max: number }> = {
  focusMinutes: { min: 1, max: 90 },
  shortBreakMinutes: { min: 1, max: 90 },
  longBreakMinutes: { min: 1, max: 90 },
  longBreakInterval: { min: 2, max: 10 },
};

/** True for a whole number inside the limits of that setting. */
export function isAllowed(key: NumberSetting, value: number): boolean {
  const { min, max } = LIMITS[key];
  return Number.isInteger(value) && value >= min && value <= max;
}
