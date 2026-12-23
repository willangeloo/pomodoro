import { expect, test } from '@playwright/test';
import { addTask, blockType, button, currentTask, cycleCount, open, s, timeLeft } from './helpers';

test.beforeEach(async ({ page }) => {
  await open(page);
});

const nav = { name: s.nav.label };

test('P-F7-01 the compact view shows time, block and task, with start and pause', async ({ page }) => {
  await addTask(page, 'Alpha');
  await button(page, s.tasks.activate('Alpha')).click();
  await button(page, s.timer.compact).click();
  await expect(page.getByRole('navigation', nav)).toBeHidden();
  await expect(button(page, s.timer.skip)).toBeHidden();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(blockType(page)).toHaveText(s.block.focus);
  await expect(cycleCount(page)).toBeVisible();
  await expect(currentTask(page)).toHaveText(s.timer.workingOn('Alpha'));

  await button(page, s.timer.start).click();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('24:00');
  await button(page, s.timer.pause).click();
  await expect(button(page, s.timer.resume)).toBeVisible();

  await button(page, s.timer.exitCompact).click();
  await expect(page.getByRole('navigation', nav)).toBeVisible();
  await expect(timeLeft(page)).toHaveText('24:00');
});

test('P-F7-01 fits a small window with no task and a long task name', async ({ page }) => {
  await button(page, s.timer.compact).click();
  await page.setViewportSize({ width: 320, height: 240 });
  await expect(currentTask(page)).toHaveText(s.timer.noTask);
  await button(page, s.timer.exitCompact).click();
  await addTask(page, 'w'.repeat(200));
  await button(page, s.tasks.activate('w'.repeat(200))).click();
  await button(page, s.timer.compact).click();
  await expect(timeLeft(page)).toBeInViewport();
  await expect(button(page, s.timer.start)).toBeInViewport();
});
