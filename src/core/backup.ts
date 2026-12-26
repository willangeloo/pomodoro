import type { UserData } from './types';
import { isObject, parseJson, parseUserData } from './validate';
import { convertUserData } from './version1';

export const BACKUP_FORMAT = 'pomodoro-backup';
export const BACKUP_VERSION = 2;

/** The JSON file is `{ format, version, exportedAt, ...UserData }`; exportedAt is ISO 8601. */
export type BackupError = 'notJson' | 'notBackup' | 'wrongVersion' | 'invalidData';
export type BackupResult = { ok: true; data: UserData } | { ok: false; error: BackupError };

export function writeBackup(data: UserData, now: number): string {
  const { settings, profiles, activeProfileId, presets, loadedPresetId, history } = data;
  const file = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    settings,
    profiles,
    activeProfileId,
    presets,
    loadedPresetId,
    history,
  };
  return JSON.stringify(file, null, 2);
}

export function readBackup(text: string): BackupResult {
  const json = parseJson(text);
  if (!json) return { ok: false, error: 'notJson' };
  const file = json.value;
  if (!isObject(file) || file.format !== BACKUP_FORMAT) return { ok: false, error: 'notBackup' };
  if (file.version !== 1 && file.version !== BACKUP_VERSION) return { ok: false, error: 'wrongVersion' };
  const data = file.version === 1 ? convertUserData(file) : parseUserData(file);
  return data ? { ok: true, data } : { ok: false, error: 'invalidData' };
}
