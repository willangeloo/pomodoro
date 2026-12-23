import { expect, test } from '@playwright/test';
import { addTask, blockType, button, currentTask, goto, nameField, open, s, settingField, taskItem, timeLeft } from './helpers';

// Each of these guards a bug found in review.

test('P-F1-07 a number can be typed slowly while the timer runs', async ({ page }) => {
  await open(page);
  await button(page, s.timer.start).click();
  await goto(page, 'settings');
  const field = settingField(page, s.settings.shortBreakMinutes);
  await field.fill('1');
  await page.clock.fastForward('00:03');
  await expect(timeLeft(page)).toHaveText('24:57');
  await expect(field).toHaveValue('1');
  await field.press('End');
  await field.pressSequentially('2');
  await field.press('Enter');
  await goto(page, 'tasks');
  await goto(page, 'settings');
  await expect(field).toHaveValue('12');
});

test('N7 focus stays in the task list after a delete', async ({ page }) => {
  await open(page);
  await addTask(page, 'Alpha');
  await button(page, s.tasks.remove('Alpha')).click();
  await button(page, s.tasks.deleteConfirm).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('heading', { name: s.tasks.heading })).toBeFocused();
});

test('N7 focus stays in the task list after marking a task done', async ({ page }) => {
  await open(page);
  await addTask(page, 'Alpha');
  await button(page, s.tasks.markDone('Alpha')).press('Enter');
  await expect(page.getByRole('heading', { name: s.tasks.heading })).toBeFocused();
});

test('P-F1-02 P-F1-05 P-F2-01 a double click acts once', async ({ page }) => {
  await open(page);
  await button(page, s.timer.start).dblclick();
  await expect(button(page, s.timer.pause)).toBeVisible();
  await button(page, s.timer.skip).dblclick();
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await nameField(page).fill('Alpha');
  await button(page, s.tasks.add).dblclick();
  await expect(taskItem(page, 'Alpha')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('P-F7-01 the compact window shows the beginning of a long task name', async ({ page }) => {
  await open(page);
  await addTask(page, 'w'.repeat(60));
  await button(page, s.tasks.activate('w'.repeat(60))).click();
  await button(page, s.timer.compact).click();
  await page.setViewportSize({ width: 340, height: 240 });
  const lines = await currentTask(page).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].map((rect) => rect.top)).size;
  });
  expect(lines).toBe(1);
});
