import { expect, test, type Page } from '@playwright/test';
import {
  addTask,
  blockType,
  button,
  completeFocus,
  currentTask,
  goto,
  open,
  runBlock,
  s,
  setNumber,
  settingField,
  taskItem,
  timeLeft,
} from './helpers';

const theme = (page: Page) => page.locator('html');
const background = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, document.body].map((element) => getComputedStyle(element).backgroundColor).join(),
  );

test('P-F5-01 tasks, history and settings are still there after a reload', async ({ page }) => {
  await open(page);
  await addTask(page, 'Alpha', 4);
  await button(page, s.tasks.activate('Alpha')).click();
  await completeFocus(page);
  await goto(page, 'settings');
  await setNumber(page, s.settings.focusMinutes, '30');
  await page.getByRole('radio', { name: s.settings.themes.dark }).check();
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(timeLeft(page)).toHaveText('30:00');
  await expect(currentTask(page)).toHaveText(s.timer.workingOn('Alpha'));
  await expect(taskItem(page, 'Alpha').getByTestId('progress')).toHaveText('1 / 4');
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await goto(page, 'settings');
  await expect(settingField(page, s.settings.focusMinutes)).toHaveValue('30');
  await goto(page, 'history');
  await expect(page.getByTestId('history-list').getByRole('listitem')).toHaveCount(1);
});

test('P-F5-02 a reload mid-block keeps history and does not complete the block', async ({ page }) => {
  await open(page);
  await completeFocus(page);
  await runBlock(page, '10:00');
  await expect(timeLeft(page)).toHaveText('15:00');
  await page.reload();
  await expect(blockType(page)).toHaveText(s.block.focus);
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, s.timer.start)).toBeVisible();
  await goto(page, 'history');
  await expect(page.getByTestId('today-blocks')).toHaveText('1');
  const rows = page.getByTestId('history-list').getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(s.history.interrupted);
  await expect(rows.last()).toContainText(s.history.completed);
});

test('P-F5-03 the default theme follows the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  await expect(theme(page)).toHaveAttribute('data-theme', 'system');
  const light = await background(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => background(page)).not.toBe(light);
  await goto(page, 'settings');
  await expect(page.getByRole('radio', { name: s.settings.themes.system })).toBeChecked();
});

test('P-F5-03 light and dark override the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await open(page);
  const systemLight = await background(page);
  await goto(page, 'settings');
  await page.getByRole('radio', { name: s.settings.themes.dark }).check();
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => background(page)).not.toBe(systemLight);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.getByRole('radio', { name: s.settings.themes.light }).check();
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => background(page)).toBe(systemLight);
});

for (const [kind, bad] of [
  ['that is not JSON', '{"tasks": [ broken'],
  ['of the wrong shape', '{"tasks": 5}'],
] as const) {
  test(`P-F5-04 data ${kind} is kept aside, the app starts empty and says so`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Corrupt the data once, not again on reload.
    await page.addInitScript((text) => {
      if (sessionStorage.getItem('corrupted')) return;
      sessionStorage.setItem('corrupted', '1');
      localStorage.setItem('pomodoro.data', text);
    }, bad);
    await open(page);

    const prefix = s.notice.unreadable('\u0000').split('\u0000')[0]!;
    const notice = page.getByRole('alert').filter({ hasText: prefix });
    await expect(notice).toBeVisible();
    await expect(timeLeft(page)).toHaveText('25:00');
    await expect(page.getByTestId('open-tasks').getByRole('listitem')).toHaveCount(0);
    const copies = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('pomodoro.data.unreadable-'))
        .map((key) => localStorage.getItem(key)),
    );
    expect(copies).toEqual([bad]);

    await notice.getByRole('button', { name: s.notice.dismiss }).click();
    await expect(notice).toBeHidden();
    await addTask(page, 'After');
    await page.reload();
    await expect(taskItem(page, 'After')).toBeVisible();
    await expect(notice).toBeHidden();
    expect(errors).toEqual([]);
  });
}
