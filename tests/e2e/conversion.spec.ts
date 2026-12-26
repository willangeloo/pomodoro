import { expect, test, type Page } from '@playwright/test';
import {
  blockType,
  button,
  currentPreset,
  goto,
  MIN,
  NOW,
  open,
  presetItem,
  presetItems,
  run,
  runCount,
  timeLeft,
} from './helpers';

// Saved text as version 1.0.0 wrote it. All of it is made up.
const at = (time: string) => new Date(time).getTime();
const oldRecord = {
  id: 'r1',
  startedAt: at('2026-03-10T09:00:00'),
  endedAt: at('2026-03-10T09:40:00'),
  plannedMs: 40 * MIN,
  actualMs: 40 * MIN,
  taskId: 't1',
  taskName: 'Revisão é ñ',
  status: 'completed',
};
const V1 = JSON.stringify({
  version: 1,
  settings: {
    focusMinutes: 40,
    shortBreakMinutes: 8,
    longBreakMinutes: 20,
    longBreakInterval: 3,
    autoStart: true,
    muted: true,
    theme: 'dark',
  },
  tasks: [
    { id: 't1', name: 'Revisão é ñ', estimate: 6, done: false },
    { id: 't2', name: 'Old done one', estimate: null, done: true },
    { id: 't3', name: 'Single', estimate: 1, done: false },
  ],
  activeTaskId: 't1',
  history: [oldRecord],
  timer: {
    kind: 'focus',
    status: 'running',
    plannedMs: 40 * MIN,
    elapsedMs: 0,
    resumedAt: NOW.getTime() - 10 * MIN,
    startedAt: NOW.getTime() - 10 * MIN,
    lastSeenAt: NOW.getTime() - 5 * MIN,
    completedInCycle: 1,
  },
});

/** Opens the app over version 1 data, put there once. */
async function openOld(page: Page, text: string = V1): Promise<void> {
  await page.addInitScript((text) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('pomodoro.data', text);
  }, text);
  await open(page);
}

const copies = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('pomodoro.data.v1-'))
      .map((key) => localStorage.getItem(key)),
  );
const savedVersion = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pomodoro.data')!).version as number);

test('P-F15-01 durations, tasks and settings become the Standard profile and presets', async ({ page }) => {
  await openOld(page);
  await expect(currentPreset(page)).toHaveText('Revisão é ñ');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('40:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 6));
  await expect(button(page, 'Start')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await goto(page, 'Tasks');
  await expect(presetItems(page)).toContainText(['Revisão é ñ', 'Old done one', 'Single']);
  await expect(presetItem(page, 'Revisão é ñ')).toContainText('6 blocks · Standard');
  await expect(presetItem(page, 'Old done one')).toContainText('4 blocks · Standard');
  await expect(presetItem(page, 'Single')).toContainText('1 block · Standard');
  await expect(presetItem(page, 'Revisão é ñ')).toContainText('Loaded');

  await goto(page, 'Settings');
  for (const name of ['Start the next block automatically', 'Mute sound']) {
    await expect(page.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true');
  }
});

test('P-F15-01 history stays, and the focus block in progress is saved as interrupted', async ({ page }) => {
  await openOld(page);
  await goto(page, 'History');
  const rows = page.getByTestId('history-list').getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Interrupted');
  await expect(rows.last()).toContainText('Revisão é ñ');
  await expect(rows.last()).toContainText('Completed');
});

test('P-F15-02 a copy of the old data is kept, and only one for one conversion', async ({ page }) => {
  await openOld(page);
  await expect.poll(() => savedVersion(page)).toBe(2);
  expect(await copies(page)).toEqual([V1]);
  await page.reload();
  await expect(timeLeft(page)).toBeVisible();
  expect(await copies(page)).toEqual([V1]);
});

test('P-F15-02 if the copy fails the app works, saves nothing and says so', async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('pomodoro.data.v1-')) throw new DOMException('Full', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  });
  await openOld(page);
  const notice = page.getByRole('alert');
  await expect(notice).toBeVisible();
  await expect(notice.getByRole('button')).toHaveCount(0);
  await expect(currentPreset(page)).toHaveText('Revisão é ñ');
  await button(page, 'Start').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('01:00');
  expect(await page.evaluate(() => localStorage.getItem('pomodoro.data'))).toBe(V1);
});
