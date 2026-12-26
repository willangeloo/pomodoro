import { checkName, type NameError } from './names';
import type { Preset } from './types';

export const PRESET_NAME_MAX = 200;
export const BLOCKS = { min: 1, max: 20, default: 4 };

export type PresetFields = Omit<Preset, 'id'>;
export type PresetError = NameError | 'blocksOutOfRange';

/** Expects a trimmed name. */
export function checkPreset(name: string, blocks: number): PresetError | null {
  const allowed = Number.isInteger(blocks) && blocks >= BLOCKS.min && blocks <= BLOCKS.max;
  return checkName(name, PRESET_NAME_MAX) ?? (allowed ? null : 'blocksOutOfRange');
}
