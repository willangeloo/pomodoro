import { expect, test } from '@playwright/test';
import {
  blockType,
  button,
  completeFocus,
  dialog,
  goto,
  open,
  presetItem,
  presetName,
  run,
  runBlock,
  runCount,
  shortStartBox,
  timeLeft,
  turnOn,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F1-01 a fresh start shows Focus 25:00, not running', async ({ page }) => {
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Start')).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F1-02 Start counts down each second as mm:ss', async ({ page }) => {
  await button(page, 'Start').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.runFor(1000);
  await expect(timeLeft(page)).toHaveText('24:59');
  await page.clock.runFor(1000);
  await expect(timeLeft(page)).toHaveText('24:58');
  await page.clock.fastForward('15:00');
  await expect(timeLeft(page)).toHaveText('09:58');
});

test('P-F1-03 pause stops the countdown and resume continues it', async ({ page }) => {
  await runBlock(page, '05:00');
  await expect(timeLeft(page)).toHaveText('20:00');
  await button(page, 'Pause').click();
  await expect(button(page, 'Resume')).toBeVisible();
  await page.clock.fastForward('30:00');
  await expect(timeLeft(page)).toHaveText('20:00');
  await expect(blockType(page)).toHaveText('Focus');
  await button(page, 'Resume').click();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('19:00');
});

test('P-F1-04 P-F11-02 a short break follows focus, a long break follows the 4th, then run 2', async ({ page }) => {
  for (let n = 1; n <= 3; n++) {
    await runBlock(page);
    await expect(blockType(page)).toHaveText('Short break');
    await expect(timeLeft(page)).toHaveText('05:00');
    await expect(runCount(page)).toHaveText(run(1, n, 4));
    await runBlock(page, '05:00');
    await expect(blockType(page)).toHaveText('Focus');
  }
  await runBlock(page);
  await expect(blockType(page)).toHaveText('Long break');
  await expect(timeLeft(page)).toHaveText('15:00');
  await expect(runCount(page)).toHaveText(run(1, 4, 4));
  await runBlock(page, '15:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(runCount(page)).toHaveText(run(2, 0, 4));
  await expect(button(page, 'Start')).toBeVisible();
});

test('P-F1-06 Reset restores the full block, not running', async ({ page }) => {
  await button(page, 'Reset').click({ force: true });
  await expect(timeLeft(page)).toHaveText('25:00');
  await runBlock(page, '10:00');
  await expect(timeLeft(page)).toHaveText('15:00');
  await button(page, 'Reset').click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Start')).toBeVisible();
  await expect(blockType(page)).toHaveText('Focus');
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F1-08 the time is right after the clock jumps with no ticks between', async ({ page }) => {
  await button(page, 'Start').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('17:23');
  await expect(timeLeft(page)).toHaveText('07:37');
  await page.clock.fastForward('59:00');
  await expect(blockType(page)).toHaveText('Short break');
  await expect(timeLeft(page)).toHaveText('05:00');
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
});

test('P-F1-09 P-F11-01 block type and run counter are visible on every page and in compact', async ({ page }) => {
  await completeFocus(page);
  const bothVisible = async () => {
    await expect(blockType(page)).toBeInViewport();
    await expect(runCount(page)).toBeInViewport();
    await expect(runCount(page)).toHaveText(run(1, 1, 4));
  };
  for (const size of [
    { width: 1000, height: 760 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    for (const name of ['Tasks', 'History', 'Settings', 'Timer'] as const) {
      await goto(page, name);
      await page.mouse.wheel(0, 5000);
      // The Timer page itself may scroll on a small window; the slim bar of the others stays in view.
      if (name === 'Timer') await page.evaluate(() => window.scrollTo(0, 0));
      await bothVisible();
    }
  }
  await button(page, 'Compact window').click();
  await bothVisible();
});

test('P-F1-10 the window title shows the time left while running', async ({ page }) => {
  await button(page, 'Start').click();
  await expect(page).toHaveTitle('25:00 · Focus');
  await page.clock.fastForward('12:26');
  await expect(page).toHaveTitle('12:34 · Focus');
  await button(page, 'Leap').click();
  await expect(page).toHaveTitle('05:00 · Short break');
});

test('P-F1-11 Space starts and pauses the timer, also with the checkbox focused', async ({ page }) => {
  await shortStartBox(page).focus();
  await page.keyboard.press('Space');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(shortStartBox(page)).not.toBeChecked();
  await page.keyboard.press('Space');
  await expect(button(page, 'Resume')).toBeVisible();
});

test('P-F1-11 Space typed in a text field or a dialog does not start the timer', async ({ page }) => {
  await goto(page, 'Tasks');
  await presetName(page).pressSequentially('Write report');
  await expect(presetName(page)).toHaveValue('Write report');
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'Add preset').click();
  await button(page, 'Delete Write report').click();
  await dialog(page).getByRole('button', { name: 'Cancel' }).focus();
  await page.keyboard.press('Space');
  await expect(dialog(page)).toBeHidden();
  await expect(presetItem(page, 'Write report')).toBeVisible();
  await expect(button(page, 'Start')).toBeVisible();
});

test('P-F1-12 auto-start is off by default', async ({ page }) => {
  await goto(page, 'Settings');
  await expect(page.getByRole('switch', { name: 'Start the next block automatically' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await runBlock(page);
  await goto(page, 'Timer');
  await expect(blockType(page)).toHaveText('Short break');
  await expect(button(page, 'Start')).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('05:00');
});

test('P-F1-12 auto-start on starts the next block', async ({ page }) => {
  await turnOn(page, 'Start the next block automatically');
  await runBlock(page);
  await expect(blockType(page)).toHaveText('Short break');
  await expect(button(page, 'Pause')).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('04:00');
});
