import { expect, test, type Page } from '@playwright/test';
import {
  blockType,
  button,
  completeFocus,
  dialog,
  dots,
  endAlert,
  goto,
  loadPreset,
  open,
  openWith,
  preset,
  presetBlocks,
  recorded,
  run,
  runBlock,
  runCount,
  shortStartBox,
  stubAlerts,
  timeLeft,
} from './helpers';

const rows = (page: Page) => page.getByTestId('history-list').getByRole('listitem');

async function setBlocks(page: Page, name: string, blocks: number): Promise<void> {
  await goto(page, 'Tasks');
  await button(page, `Edit ${name}`).click();
  await presetBlocks(dialog(page)).fill(String(blocks));
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toBeHidden();
  await goto(page, 'Timer');
}

async function loaded(page: Page, blocks: number): Promise<void> {
  await openWith(page, { presets: [preset('a', 'Alpha', { blocks })] });
  await loadPreset(page, 'Alpha');
}

test('P-F11-02 after the last planned block the next focus block begins run 2', async ({ page }) => {
  await loaded(page, 2);
  await completeFocus(page);
  await runBlock(page);
  await expect(runCount(page)).toHaveText(run(1, 2, 2));
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(runCount(page)).toHaveText(run(2, 0, 2));
});

test('P-F11-03 long breaks follow the profile, not the run', async ({ page }) => {
  await loaded(page, 6);
  for (let i = 0; i < 3; i++) await completeFocus(page);
  await runBlock(page);
  await expect(blockType(page)).toHaveText('Long break');
  await expect(runCount(page)).toHaveText(run(1, 4, 6));
  await runBlock(page, '15:00');
  await expect(runCount(page)).toHaveText(run(1, 4, 6));
  await expect(dots(page)).toHaveAttribute('title', '0 of 4 focus blocks towards the long break');
});

test('P-F11-04 restarting the app is a fresh start', async ({ page }) => {
  await open(page);
  await completeFocus(page);
  await runBlock(page);
  await page.reload();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(dots(page)).toHaveAttribute('title', '0 of 4 focus blocks towards the long break');
  await expect(button(page, 'Start')).toBeVisible();
});

test('P-F11-05 New run keeps preset and profile and asks only during a block', async ({ page }) => {
  await loaded(page, 6);
  await completeFocus(page);
  await button(page, 'New run').click();
  await expect(dialog(page)).toBeHidden();
  await expect(runCount(page)).toHaveText(run(1, 0, 6));
  await expect(page.getByTestId('current-preset')).toHaveText('Alpha');

  await runBlock(page, '10:00');
  await button(page, 'New run').click();
  await expect(dialog(page).getByRole('heading', { name: 'End the current block?' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(timeLeft(page)).toHaveText('15:00');
  await button(page, 'New run').click();
  await dialog(page).getByRole('button', { name: 'End block' }).click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Start')).toBeVisible();
  await goto(page, 'History');
  await expect(rows(page).first()).toContainText('Interrupted');
});

test('P-F11-06 P-F11-09 a short start runs straight into full focus, silently', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await shortStartBox(page).check();
  await expect(blockType(page)).toHaveText('Short start');
  await expect(timeLeft(page)).toHaveText('05:00');
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(endAlert(page)).toHaveCount(0);
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Short start');
  await expect(rows(page)).toContainText('Completed');
  await expect(page.getByTestId('today-blocks')).toHaveText('0');
  await expect(page.getByTestId('today-minutes')).toHaveText('5');
});

test('P-F11-07 the short start happens once; run 2 begins with full focus', async ({ page }) => {
  await loaded(page, 1);
  await shortStartBox(page).check();
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  await page.clock.fastForward('25:00');
  await expect(blockType(page)).toHaveText('Short break');
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(runCount(page)).toHaveText(run(2, 0, 1));
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F11-08 the checkbox is off at first, locks after Start, stays locked after Reset', async ({ page }) => {
  await open(page);
  await expect(shortStartBox(page)).not.toBeChecked();
  await shortStartBox(page).check();
  await expect(timeLeft(page)).toHaveText('05:00');
  await shortStartBox(page).uncheck();
  await expect(timeLeft(page)).toHaveText('25:00');
  await shortStartBox(page).check();
  await page.reload();
  await expect(shortStartBox(page)).toBeChecked();
  await expect(blockType(page)).toHaveText('Short start');

  await runBlock(page, '01:00');
  await expect(shortStartBox(page)).toBeDisabled();
  await button(page, 'Reset').click();
  await expect(shortStartBox(page)).toBeDisabled();
  await button(page, 'New run').click();
  await expect(shortStartBox(page)).toBeEnabled();
});

test('P-F11-08 the first Leap locks the checkbox too', async ({ page }) => {
  await open(page);
  await button(page, 'Leap').click();
  await expect(shortStartBox(page)).toBeDisabled();
});

test('P-F11-09 a short start cut short is interrupted and counts for nothing', async ({ page }) => {
  await open(page);
  await shortStartBox(page).check();
  await runBlock(page, '02:00');
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await goto(page, 'History');
  await expect(rows(page)).toContainText('Short start');
  await expect(rows(page)).toContainText('Interrupted');
  await expect(page.getByTestId('today-minutes')).toHaveText('0');
});

test('P-F11-10 planning no more than the blocks done completes run 1 at once', async ({ page }) => {
  await loaded(page, 4);
  await completeFocus(page);
  await completeFocus(page);
  await setBlocks(page, 'Alpha', 2);
  await expect(runCount(page)).toHaveText(run(2, 0, 2));
  // Raising the number again does not bring the old count back.
  await setBlocks(page, 'Alpha', 5);
  await expect(runCount(page)).toHaveText(run(2, 0, 5));
});

test('P-F11-10 a started focus block still shows run 1; the next one begins run 2', async ({ page }) => {
  await loaded(page, 4);
  await completeFocus(page);
  await runBlock(page, '10:00');
  await setBlocks(page, 'Alpha', 1);
  await expect(runCount(page)).toHaveText(run(1, 1, 1));
  await page.clock.fastForward('15:00');
  await expect(blockType(page)).toHaveText('Short break');
  await runBlock(page, '05:00');
  await expect(runCount(page)).toHaveText(run(2, 0, 1));
});
