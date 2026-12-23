import { expect, test, type Page } from '@playwright/test';
import { blockType, button, goto, open, recorded, region, runBlock, s, stubAlerts } from './helpers';

/** Errors thrown or logged by the page. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

test('P-F3-01 a sound and a notification name the ended and the next block', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await runBlock(page);
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(1);
  await expect.poll(async () => (await recorded(page)).sounds).toBeGreaterThan(0);
  const [first] = (await recorded(page)).notifications;
  expect(first!.title).toBe(s.alert.title(s.block.focus));
  expect(first!.body).toContain(s.block.shortBreak);
  await expect(region(page).getByRole('alert')).toContainText(s.alert.title(s.block.focus));
  await region(page).getByRole('button', { name: s.alert.dismiss }).click();
  await expect(region(page).getByRole('alert')).toBeHidden();

  await runBlock(page, '05:00');
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(2);
  const second = (await recorded(page)).notifications[1]!;
  expect(second.title).toBe(s.alert.title(s.block.shortBreak));
  expect(second.body).toContain(s.block.focus);
});

test('P-F3-01 skipping or resetting a block is silent', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await runBlock(page, '01:00');
  await button(page, s.timer.reset).click();
  await runBlock(page, '01:00');
  await button(page, s.timer.skip).click();
  await expect(blockType(page)).toHaveText(s.block.shortBreak);
  await expect(region(page).getByRole('alert')).toBeHidden();
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
});

test('P-F3-03 mute stops the sound but not the notification', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await goto(page, 'settings');
  const mute = page.getByRole('switch', { name: s.settings.muted });
  await expect(mute).toHaveAttribute('aria-checked', 'false');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-checked', 'true');
  await runBlock(page);
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(1);
  await expect(region(page).getByRole('alert')).toBeVisible();
  expect((await recorded(page)).sounds).toBe(0);
});

test('P-F3-04 blocked notifications still give sound and an in-app alert, without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await stubAlerts(page, 'denied');
  await open(page);
  await runBlock(page);
  const alert = region(page).getByRole('alert');
  await expect(alert).toContainText(s.alert.title(s.block.focus));
  await expect(alert).toContainText(s.block.shortBreak);
  await expect.poll(async () => (await recorded(page)).sounds).toBeGreaterThan(0);
  expect((await recorded(page)).notifications).toHaveLength(0);
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText(s.block.focus);
  expect(errors).toEqual([]);
});
