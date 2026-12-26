import { expect, type Locator, type Page } from '@playwright/test';
import type { FocusRecord, Preset, Profile, Settings } from '../../src/core/types';

// Visible texts are written out here, not imported, so that the tests pin the exact English wording.

/** A Wednesday, local time. */
export const NOW = new Date('2026-03-11T10:00:00');
export const MIN = 60_000;

/** Opens the app with a fake clock that stands still until the test moves it. */
export async function open(page: Page, time: Date = NOW): Promise<void> {
  await page.clock.install({ time: new Date(time.getTime() - 1000) });
  await page.clock.pauseAt(time);
  await page.goto('/');
  await expect(timeLeft(page)).toBeVisible();
}

export const region = (page: Page) => page.getByRole('region', { name: 'Timer', exact: true });
export const timeLeft = (page: Page) => page.getByTestId('time');
export const blockType = (page: Page) => page.getByTestId('block-type');
export const runCount = (page: Page) => page.getByTestId('run-count');
export const currentPreset = (page: Page) => page.getByTestId('current-preset');
export const dots = (page: Page) => page.getByTestId('long-break-dots');
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const dialog = (page: Page) => page.getByRole('dialog');
export const shortStartBox = (page: Page) => page.getByRole('checkbox', { name: 'Short start', exact: true });
export const profileSelect = (page: Page) => page.getByRole('combobox', { name: 'Profile', exact: true });
/** The end-of-block alert. Other alerts (form errors, notices) never say "finished". */
export const endAlert = (page: Page) => page.getByRole('alert').filter({ hasText: 'finished' });
export const alertDelay = (page: Page, minutes = 3) =>
  endAlert(page).getByRole('button', { name: `Delay +${minutes} min`, exact: true });

/** "Run 1 · 0 / 4". */
export const run = (number: number, done: number, total: number) => `Run ${number} · ${done} / ${total}`;

export type PageName = 'Timer' | 'Tasks' | 'History' | 'Settings';
export const PAGES: PageName[] = ['Timer', 'Tasks', 'History', 'Settings'];
export const nav = (page: Page) => page.getByRole('navigation', { name: 'Pages', exact: true });

export async function goto(page: Page, name: PageName): Promise<void> {
  const tab = nav(page).getByRole('button', { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

/** Starts (or resumes) the current block and lets `duration` (mm:ss) pass. */
export async function runBlock(page: Page, duration = '25:00'): Promise<void> {
  await page.getByRole('button', { name: /^(Start|Resume)$/ }).click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward(duration);
}

/** Completes a focus block and the break after it (auto-start off), ending on an idle focus block. */
export async function completeFocus(page: Page): Promise<void> {
  await runBlock(page);
  await expect(blockType(page)).not.toHaveText('Focus');
  await runBlock(page, '15:00');
  await expect(blockType(page)).toHaveText('Focus');
}

export async function turnOn(page: Page, name: 'Start the next block automatically' | 'Mute sound'): Promise<void> {
  await goto(page, 'Settings');
  const toggle = page.getByRole('switch', { name, exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await goto(page, 'Timer');
}

// Presets (Tasks page).

export const presetItems = (page: Page) => page.getByTestId('presets').getByRole('listitem');
export const presetItem = (page: Page, name: string) => presetItems(page).filter({ hasText: name });
export const presetName = (scope: Page | Locator) => scope.getByRole('textbox', { name: 'Preset name', exact: true });
export const presetBlocks = (scope: Page | Locator) =>
  scope.getByRole('spinbutton', { name: 'Focus blocks', exact: true });

/** Call on the Tasks page. */
export async function addPreset(page: Page, name: string, blocks?: number, profile?: string): Promise<void> {
  await presetName(page).fill(name);
  if (blocks !== undefined) await presetBlocks(page).fill(String(blocks));
  if (profile !== undefined) await profileSelect(page).selectOption({ label: profile });
  await button(page, 'Add preset').click();
  await expect(presetItem(page, name)).toBeVisible();
}

export async function loadPreset(page: Page, name: string): Promise<void> {
  await goto(page, 'Tasks');
  await button(page, `Load ${name}`).click();
}

// Profiles (Settings page).

export const profileItems = (page: Page) => page.getByTestId('profiles').getByRole('listitem');

export interface ProfileInput {
  name?: string;
  focus?: string;
  short?: string;
  long?: string;
  interval?: string;
}

export const profileFields = (page: Page) => {
  const spin = (name: string) => dialog(page).getByRole('spinbutton', { name, exact: true });
  return {
    name: dialog(page).getByRole('textbox', { name: 'Profile name', exact: true }),
    focus: spin('Focus (minutes)'),
    short: spin('Short break (minutes)'),
    long: spin('Long break (minutes)'),
    interval: spin('Long break after (focus blocks)'),
  };
};

export async function fillProfile(page: Page, input: ProfileInput): Promise<void> {
  const fields = profileFields(page);
  for (const [key, value] of Object.entries(input)) await fields[key as keyof ProfileInput].fill(value);
}

export async function saveProfile(page: Page): Promise<void> {
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

/** Call on the Settings page. */
export async function editProfile(page: Page, name: string, input: ProfileInput): Promise<void> {
  await button(page, `Edit ${name}`).click();
  await fillProfile(page, input);
  await saveProfile(page);
}

// Synthetic backups and saved data.

export const DEFAULTS: Settings = {
  delayMinutes: 3,
  quickBreakMinutes: 3,
  shortStart: false,
  autoStart: false,
  muted: false,
  theme: 'system',
  balloon: true,
  timeUp: true,
  repeatSound: true,
  lowerVolume: true,
};

export const profile = (id: string, name: string, over: Partial<Profile> = {}): Profile => ({
  id,
  name,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  ...over,
});
export const STANDARD = profile('standard', 'Standard');

export const preset = (id: string, name: string, over: Partial<Preset> = {}): Preset => ({
  id,
  name,
  blocks: 4,
  profileId: 'standard',
  ...over,
});

/** A block that started at the given local time. */
export function record(id: string, start: string, over: Partial<FocusRecord> = {}): FocusRecord {
  const startedAt = new Date(start).getTime();
  const actualMs = over.actualMs ?? 25 * MIN;
  return {
    id,
    startedAt,
    endedAt: startedAt + actualMs,
    plannedMs: 25 * MIN,
    actualMs,
    taskId: null,
    taskName: null,
    status: 'completed',
    kind: 'focus',
    ...over,
  };
}

export interface BackupData {
  settings?: Partial<Settings>;
  profiles?: Profile[];
  activeProfileId?: string;
  presets?: Preset[];
  loadedPresetId?: string | null;
  history?: FocusRecord[];
}

/** A version 2 backup. `profiles` are added after Standard. */
export function backup(data: BackupData = {}): string {
  return JSON.stringify({
    format: 'pomodoro-backup',
    version: 2,
    exportedAt: NOW.toISOString(),
    settings: { ...DEFAULTS, ...data.settings },
    profiles: [STANDARD, ...(data.profiles ?? [])],
    activeProfileId: data.activeProfileId ?? 'standard',
    presets: data.presets ?? [],
    loadedPresetId: data.loadedPresetId ?? null,
    history: data.history ?? [],
  });
}

/** Picks a file in the import file picker; leaves the Settings page open. */
export async function chooseImport(page: Page, contents: string): Promise<void> {
  await goto(page, 'Settings');
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(contents, 'utf8') });
}

/** Imports and leaves the Settings page open. */
export async function importData(page: Page, contents: string): Promise<void> {
  await chooseImport(page, contents);
  await dialog(page).getByRole('button', { name: 'Replace my data', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Backup imported.' })).toBeVisible();
}

/** Opens the app with these data, on the Timer page. */
export async function openWith(page: Page, data: BackupData): Promise<void> {
  await open(page);
  await importData(page, backup(data));
  await goto(page, 'Timer');
}

// Stubs for system notifications and sound.

export interface Recorded {
  notifications: { title: string; body: string }[];
  sounds: number;
}

declare global {
  interface Window {
    recorded: Recorded;
  }
}

/** Call before `open`. */
export async function stubAlerts(page: Page, permission: 'granted' | 'denied' = 'granted'): Promise<void> {
  await page.addInitScript((permission) => {
    window.recorded = { notifications: [], sounds: 0 };
    class FakeNotification {
      static permission = permission;
      static requestPermission = async () => permission;
      constructor(title: string, options?: NotificationOptions) {
        if (permission !== 'granted') throw new TypeError('Notifications are blocked');
        window.recorded.notifications.push({ title, body: options?.body ?? '' });
      }
      close() {}
    }
    Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true, writable: true });
    for (const proto of [AudioScheduledSourceNode, OscillatorNode, AudioBufferSourceNode].map((c) => c.prototype)) {
      if (!Object.prototype.hasOwnProperty.call(proto, 'start')) continue;
      const original = proto.start as (...args: number[]) => void;
      proto.start = function (this: AudioScheduledSourceNode, ...args: number[]) {
        window.recorded.sounds += 1;
        original.apply(this, args);
      };
    }
    HTMLMediaElement.prototype.play = async () => {
      window.recorded.sounds += 1;
    };
  }, permission);
}

export const recorded = (page: Page): Promise<Recorded> => page.evaluate(() => window.recorded);
