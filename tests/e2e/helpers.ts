import { expect, type Locator, type Page } from '@playwright/test';
import { strings } from '../../src/i18n';
import type { FocusRecord, Settings, Task } from '../../src/core/types';

export const s = strings;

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

export const region = (page: Page) => page.getByRole('region', { name: s.timer.region });
export const timeLeft = (page: Page) => page.getByTestId('time');
export const blockType = (page: Page) => page.getByTestId('block-type');
export const cycleCount = (page: Page) => page.getByTestId('cycle-count');
export const currentTask = (page: Page) => page.getByTestId('current-task');
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function goto(page: Page, section: 'tasks' | 'history' | 'settings'): Promise<void> {
  const tab = page
    .getByRole('navigation', { name: s.nav.label })
    .getByRole('button', { name: s.nav[section], exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

/** Starts the current block and lets `duration` (mm:ss) pass. */
export async function runBlock(page: Page, duration = '25:00'): Promise<void> {
  await button(page, s.timer.start).click();
  await expect(button(page, s.timer.pause)).toBeVisible();
  await page.clock.fastForward(duration);
}

/** Completes a focus block and skips the break that follows. */
export async function completeFocus(page: Page): Promise<void> {
  await runBlock(page);
  await expect(blockType(page)).not.toHaveText(s.block.focus);
  await button(page, s.timer.skip).click();
  await expect(blockType(page)).toHaveText(s.block.focus);
}

export const nameField = (page: Page) => page.getByLabel(s.tasks.name).filter({ visible: true });
export const estimateField = (page: Page) => page.getByLabel(s.tasks.estimate).filter({ visible: true });

export const taskItem = (page: Page, name: string, list: 'open-tasks' | 'done-tasks' = 'open-tasks') =>
  page.getByTestId(list).getByRole('listitem').filter({ hasText: name });

export async function addTask(page: Page, name: string, estimate?: number): Promise<void> {
  await nameField(page).fill(name);
  if (estimate !== undefined) await estimateField(page).fill(String(estimate));
  await button(page, s.tasks.add).click();
  await expect(taskItem(page, name)).toBeVisible();
}

export const settingField = (page: Page, label: string): Locator => page.getByLabel(label, { exact: true });

export async function setNumber(page: Page, label: string, value: string): Promise<void> {
  await settingField(page, label).fill(value);
  await settingField(page, label).press('Enter');
}

// Synthetic backups (format: src/core/backup.ts).

export const DEFAULTS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStart: false,
  muted: false,
  theme: 'system',
};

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
    ...over,
  };
}

export const task = (id: string, name: string, over: Partial<Task> = {}): Task => ({
  id,
  name,
  estimate: null,
  done: false,
  ...over,
});

export function backup(
  data: { tasks?: Task[]; history?: FocusRecord[]; settings?: Partial<Settings>; activeTaskId?: string | null } = {},
) {
  return JSON.stringify({
    format: 'pomodoro-backup',
    version: 1,
    exportedAt: NOW.toISOString(),
    settings: { ...DEFAULTS, ...data.settings },
    tasks: data.tasks ?? [],
    activeTaskId: data.activeTaskId ?? null,
    history: data.history ?? [],
  });
}

/** Picks a file in the import file picker; leaves the settings section open. */
export async function chooseImport(page: Page, contents: string): Promise<void> {
  await goto(page, 'settings');
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(contents, 'utf8') });
}

export async function importData(page: Page, contents: string): Promise<void> {
  await chooseImport(page, contents);
  await page.getByRole('dialog').getByRole('button', { name: s.settings.importConfirm }).click();
  await expect(page.getByRole('status').filter({ hasText: s.settings.importDone })).toBeVisible();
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
