import { expect, test, type Page } from '@playwright/test';
import {
  blockType,
  button,
  dots,
  endAlert,
  goto,
  open,
  recorded,
  run,
  runBlock,
  runCount,
  shortStartBox,
  stubAlerts,
  timeLeft,
  turnOn,
} from './helpers';

const rows = (page: Page) => page.getByTestId('history-list').getByRole('listitem');
const quick = (page: Page) => button(page, 'Quick break');

async function inQuickBreak(page: Page): Promise<void> {
  await runBlock(page, '05:00');
  await quick(page).click();
  await expect(blockType(page)).toHaveText('Quick break');
}

test('P-F13-01 the quick break is 3 minutes by default and can be 4 or 5', async ({ page }) => {
  await open(page);
  await goto(page, 'Settings');
  const length = page.getByRole('combobox', { name: 'Quick break', exact: true });
  await expect(length.locator('option')).toHaveText(['3 minutes', '4 minutes', '5 minutes']);
  await expect(length.locator('option:checked')).toHaveText('3 minutes');
  await length.selectOption({ label: '4 minutes' });
  await page.reload();
  await inQuickBreak(page);
  await expect(timeLeft(page)).toHaveText('04:00');
});

test('P-F13-02 it starts at once from a running or paused focus block', async ({ page }) => {
  await open(page);
  await runBlock(page, '05:00');
  await button(page, 'Pause').click();
  await quick(page).click();
  await expect(blockType(page)).toHaveText('Quick break');
  await expect(timeLeft(page)).toHaveText('03:00');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(quick(page)).toBeDisabled();
});

test('P-F13-02 it is not available when idle, in a short start or in a break', async ({ page }) => {
  await open(page);
  await expect(quick(page)).toBeDisabled();
  await shortStartBox(page).check();
  await runBlock(page, '01:00');
  await expect(quick(page)).toBeDisabled();
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Focus');
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(quick(page)).toBeDisabled();
});

test('P-F13-03 at its end there is an alert and the focus block waits with its time', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await inQuickBreak(page);
  await page.clock.fastForward('03:00');
  await expect(endAlert(page)).toContainText('Quick break finished');
  await expect(endAlert(page)).toContainText('Next: Focus (20:00)');
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(1);
  await expect.poll(async () => (await recorded(page)).sounds).toBeGreaterThan(0);
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('20:00');
  await expect(button(page, 'Resume')).toBeVisible();
});

test('P-F13-03 with auto-start the focus block goes on by itself', async ({ page }) => {
  await open(page);
  await turnOn(page, 'Start the next block automatically');
  await inQuickBreak(page);
  await page.clock.fastForward('03:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('19:00');
});

test('P-F13-04 Leap during a quick break continues the focus block at once', async ({ page }) => {
  await open(page);
  await inQuickBreak(page);
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('20:00');
  await expect(button(page, 'Pause')).toBeVisible();
});

test('P-F13-05 a quick break is not saved and changes no counter; the focus block completes', async ({ page }) => {
  await open(page);
  await inQuickBreak(page);
  await page.clock.fastForward('03:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(dots(page)).toHaveAttribute('title', '0 of 4 focus blocks towards the long break');
  await runBlock(page, '20:00');
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByTestId('today-minutes')).toHaveText('25');
});

test('P-F13-06 Reset restarts the quick break, not the focus block', async ({ page }) => {
  await open(page);
  await inQuickBreak(page);
  await page.clock.fastForward('01:00');
  await button(page, 'Reset').click();
  await expect(blockType(page)).toHaveText('Quick break');
  await expect(timeLeft(page)).toHaveText('03:00');
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'Leap').click();
  await expect(timeLeft(page)).toHaveText('20:00');
});

test('P-F13-07 closing the app in a quick break saves the waiting focus block', async ({ page }) => {
  await open(page);
  await inQuickBreak(page);
  await page.reload();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Interrupted');
  await expect(rows(page)).toContainText('5 of 25 min');
});
