import type { DeviceData, ExtraMinutes, Settings } from './types';

export const EXTRA_MINUTES: readonly ExtraMinutes[] = [3, 4, 5];

export const DEFAULT_SETTINGS: Settings = {
  delayMinutes: 3,
  quickBreakMinutes: 3,
  shortStart: false,
  autoStart: false,
  muted: false,
  repeatSound: true,
  lowerVolume: true,
  balloon: true,
  timeUp: true,
  theme: 'system',
};

export const DEFAULT_DEVICE: DeviceData = { trayHintShown: false, checkUpdates: false, lastUpdateCheckAt: null };
