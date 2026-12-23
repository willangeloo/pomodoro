import { expect, test } from '@playwright/test';
import {
  addTask,
  blockType,
  button,
  completeFocus,
  cycleCount,
  goto,
  nameField,
  open,
  runBlock,
  s,
  setNumber,
  settingField,
  taskItem,
  timeLeft,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F1-01 a fresh start shows Focus 25:00, not running', async ({ page }) => {
  await expect(blockType(page)).toHaveText(s.block.focus);
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, s.timer.start)).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F1-02 Start counts down each second as mm:ss', async ({ page }) => {
  await button(page, s.timer.start).click();
  await expect(button(page, s.timer.pause)).toBeVisible();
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
  await button(page, s.timer.pause).click();
  await expect(button(page, s.timer.resume)).toBeVisible();
  await page.clock.fastForward('30:00');
  await expect(timeLeft(page)).toHaveText('20:00');
  await expect(blockType(page)).toHaveText(s.block.focus);
  await button(page, s.timer.resume).click();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('19:00');
});

test('P-F1-04 a short break follows focus, a long break follows the 4th', async ({ page }) => {
  for (let n = 1; n <= 3; n++) {
    await runBlock(page);
    await expect(blockType(page)).toHaveText(s.block.shortBreak);
    await expect(timeLeft(page)).toHaveText('05:00');
    await expect(cycleCount(page)).toHaveText(s.timer.cycle(n, 4));
    await runBlock(page, '05:00');
    await expect(blockType(page)).toHaveText(s.block.focus);
  }
  await runBlock(page);
  await expect(blockType(page)).toHaveText(s.block.longBreak);
  await expect(timeLeft(page)).toHaveText('15:00');
  await expect(cycleCount(page)).toHaveText(s.timer.cycle(4, 4));
  await runBlock(page, '15:00');
  await expect(blockType(page)).toHaveText(s.block.focus);
  await expect(cycleCount(page)).toHaveText(s.timer.cycle(0, 4));
});

test('P-F1-05 Skip moves to the next block at once without completing it', async ({ page }) => {
  await runBlock(page, '10:00');
  await button(page, s.timer.skip).click();
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await expect(timeLeft(page)).toHaveText('05:00');
  await expect(cycleCount(page)).toHaveText(s.timer.cycle(0, 4));
  await button(page, s.timer.skip).click();
  await expect(blockType(page)).toHaveText(s.block.focus);
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F1-06 Reset restores the full block, not running', async ({ page }) => {
  await button(page, s.timer.reset).click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await runBlock(page, '10:00');
  await expect(timeLeft(page)).toHaveText('15:00');
  await button(page, s.timer.reset).click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, s.timer.start)).toBeVisible();
  await expect(blockType(page)).toHaveText(s.block.focus);
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('25:00');
});

test('P-F1-07 durations and interval accept values inside their limits', async ({ page }) => {
  await goto(page, 'settings');
  await setNumber(page, s.settings.focusMinutes, '90');
  await expect(timeLeft(page)).toHaveText('90:00');
  await setNumber(page, s.settings.focusMinutes, '1');
  await expect(timeLeft(page)).toHaveText('01:00');
  await setNumber(page, s.settings.shortBreakMinutes, '7');
  await setNumber(page, s.settings.longBreakInterval, '2');
  await expect(cycleCount(page)).toHaveText(s.timer.cycle(0, 2));
  await runBlock(page, '01:00');
  await expect(timeLeft(page)).toHaveText('07:00');
});

for (const [field, value, min, max] of [
  ['focusMinutes', '0', 1, 90],
  ['focusMinutes', '91', 1, 90],
  ['focusMinutes', '2.5', 1, 90],
  ['shortBreakMinutes', '91', 1, 90],
  ['longBreakMinutes', '0', 1, 90],
  ['longBreakInterval', '1', 2, 10],
  ['longBreakInterval', '11', 2, 10],
] as const) {
  test(`P-F1-07 ${field} = ${value} is refused with a message`, async ({ page }) => {
    await goto(page, 'settings');
    await setNumber(page, s.settings[field], value);
    await expect(page.getByRole('alert').filter({ hasText: s.settings.range(min, max) })).toBeVisible();
    await expect(timeLeft(page)).toHaveText('25:00');
    await expect(cycleCount(page)).toHaveText(s.timer.cycle(0, 4));
    await goto(page, 'tasks');
    await goto(page, 'settings');
    const old = { focusMinutes: '25', shortBreakMinutes: '5', longBreakMinutes: '15', longBreakInterval: '4' };
    await expect(settingField(page, s.settings[field])).toHaveValue(old[field]);
  });
}

test('P-F1-08 the time is right after the clock jumps with no ticks between', async ({ page }) => {
  await button(page, s.timer.start).click();
  await expect(button(page, s.timer.pause)).toBeVisible();
  await page.clock.fastForward('17:23');
  await expect(timeLeft(page)).toHaveText('07:37');
  await page.clock.fastForward('59:00');
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await expect(timeLeft(page)).toHaveText('05:00');
  await expect(cycleCount(page)).toHaveText(s.timer.cycle(1, 4));
});

test('P-F1-09 block type and cycle count are visible in every view', async ({ page }) => {
  await completeFocus(page);
  const bothVisible = async () => {
    await expect(blockType(page)).toBeInViewport();
    await expect(cycleCount(page)).toBeInViewport();
    await expect(cycleCount(page)).toHaveText(s.timer.cycle(1, 4));
  };
  for (const size of [
    { width: 1000, height: 760 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    for (const section of ['tasks', 'history', 'settings'] as const) {
      await goto(page, section);
      await page.mouse.wheel(0, 5000);
      await bothVisible();
    }
  }
  await button(page, s.timer.compact).click();
  await bothVisible();
});

test('P-F1-10 the window title shows the time left while running', async ({ page }) => {
  await button(page, s.timer.start).click();
  await expect(page).toHaveTitle(s.title('25:00', s.block.focus));
  await page.clock.fastForward('12:26');
  await expect(page).toHaveTitle(s.title('12:34', s.block.focus));
  await button(page, s.timer.skip).click();
  await button(page, s.timer.start).click();
  await expect(page).toHaveTitle(s.title('05:00', s.block.shortBreak));
});

test('P-F1-11 Space starts and pauses the timer', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(button(page, s.timer.pause)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(button(page, s.timer.resume)).toBeVisible();
});

test('P-F1-11 Space typed in a text field or a dialog does not start the timer', async ({ page }) => {
  await nameField(page).pressSequentially('Write report');
  await expect(nameField(page)).toHaveValue('Write report');
  await expect(button(page, s.timer.start)).toBeVisible();
  await addTask(page, 'Write report');
  await taskItem(page, 'Write report').getByRole('button', { name: s.tasks.remove('Write report') }).click();
  await page.getByRole('dialog').getByRole('button', { name: s.tasks.cancel }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button(page, s.timer.start)).toBeVisible();
});

test('P-F1-12 auto-start is off by default', async ({ page }) => {
  await goto(page, 'settings');
  await expect(page.getByRole('switch', { name: s.settings.autoStart })).toHaveAttribute('aria-checked', 'false');
  await runBlock(page);
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await expect(button(page, s.timer.start)).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('05:00');
});

test('P-F1-12 auto-start on starts the next block', async ({ page }) => {
  await goto(page, 'settings');
  const toggle = page.getByRole('switch', { name: s.settings.autoStart });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await runBlock(page);
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await expect(button(page, s.timer.pause)).toBeVisible();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('04:00');
});
