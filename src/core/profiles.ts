import { checkName, type NameError } from './names';
import type { Profile } from './types';

export const STANDARD_ID = 'standard';
export const PROFILE_NAME_MAX = 40;

export const STANDARD: Profile = {
  id: STANDARD_ID,
  name: 'Standard',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
};

export type ProfileFields = Omit<Profile, 'id'>;
export type ProfileNumber = Exclude<keyof ProfileFields, 'name'>;
/** A number's own name means that it is outside its limits. */
export type ProfileError = NameError | 'nameTaken' | ProfileNumber;

export const PROFILE_NUMBERS: readonly ProfileNumber[] = [
  'focusMinutes',
  'shortBreakMinutes',
  'longBreakMinutes',
  'longBreakInterval',
];

export const LIMITS: Record<ProfileNumber, { min: number; max: number }> = {
  focusMinutes: { min: 1, max: 90 },
  shortBreakMinutes: { min: 1, max: 90 },
  longBreakMinutes: { min: 1, max: 90 },
  longBreakInterval: { min: 2, max: 10 },
};

/** True for a whole number inside the limits. */
export function isAllowed(key: ProfileNumber, value: number): boolean {
  const { min, max } = LIMITS[key];
  return Number.isInteger(value) && value >= min && value <= max;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Expects a trimmed name. `others` are the profiles it is compared with. */
export function checkProfile(fields: ProfileFields, others: Profile[]): ProfileError | null {
  return (
    checkName(fields.name, PROFILE_NAME_MAX) ??
    (others.some((p) => sameName(p.name, fields.name)) ? 'nameTaken' : null) ??
    PROFILE_NUMBERS.find((key) => !isAllowed(key, fields[key])) ??
    null
  );
}
