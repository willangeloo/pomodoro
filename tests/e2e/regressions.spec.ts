import { expect, test } from '@playwright/test';
import {
  addPreset,
  blockType,
  button,
  currentPreset,
  dialog,
  goto,
  loadPreset,
  open,
  openWith,
  preset,
  presetItem,
  profileFields,
  timeLeft,
} from './helpers';

// Each of these guards a bug found in review.

test('P-F9-01 a number can be typed slowly while the timer runs', async ({ page }) => {
  await open(page);
  await button(page, 'Start').click();
  await goto(page, 'Settings');
  await button(page, 'Edit Standard').click();
  const field = profileFields(page).short;
  await field.fill('1');
  await page.clock.fastForward('00:03');
  await expect(timeLeft(page)).toHaveText('24:57');
  await expect(field).toHaveValue('1');
  await field.press('End');
  await field.pressSequentially('2');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await button(page, 'Edit Standard').click();
  await expect(field).toHaveValue('12');
});

test('N7 focus stays in the preset list after a delete', async ({ page }) => {
  await open(page);
  await goto(page, 'Tasks');
  await addPreset(page, 'Alpha');
  await button(page, 'Delete Alpha').click();
  await button(page, 'Delete preset').click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Tasks', exact: true })).toBeFocused();
});

test('P-F1-02 P-F10-01 P-F14-03 a double click acts once', async ({ page }) => {
  await open(page);
  await button(page, 'Start').dblclick();
  await expect(button(page, 'Pause')).toBeVisible();
  await button(page, 'Leap').dblclick();
  await expect(blockType(page)).toHaveText('Short break');
  await goto(page, 'Tasks');
  await page.getByRole('textbox', { name: 'Preset name' }).fill('Alpha');
  await button(page, 'Add preset').dblclick();
  await expect(presetItem(page, 'Alpha')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('P-F7-01 the compact window shows the beginning of a long preset name', async ({ page }) => {
  await openWith(page, { presets: [preset('w', 'w'.repeat(60))] });
  await loadPreset(page, 'w'.repeat(60));
  await button(page, 'Compact window').click();
  await page.setViewportSize({ width: 340, height: 240 });
  const lines = await currentPreset(page).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].map((rect) => rect.top)).size;
  });
  expect(lines).toBe(1);
});
