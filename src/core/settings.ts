import type { ExtraMinutes, Settings } from './types';

export const EXTRA_MINUTES: readonly ExtraMinutes[] = [3, 4, 5];

export const DEFAULT_SETTINGS: Settings = {
  delayMinutes: 3,
  quickBreakMinutes: 3,
  shortStart: false,
  autoStart: false,
  muted: false,
  theme: 'system',
};
