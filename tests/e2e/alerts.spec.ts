import { expect, test, type Page } from '@playwright/test';
import {
  blockType,
  button,
  endAlert,
  goto,
  open,
  openWith,
  profile,
  profileSelect,
  recorded,
  runBlock,
  stubAlerts,
  turnOn,
} from './helpers';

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
  expect(first!.title).toBe('Focus finished');
  expect(first!.body).toContain('Short break');
  await expect(endAlert(page)).toContainText('Focus finished');
  await endAlert(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(endAlert(page)).toHaveCount(0);

  await runBlock(page, '05:00');
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(2);
  const second = (await recorded(page)).notifications[1]!;
  expect(second.title).toBe('Short break finished');
  expect(second.body).toContain('Focus');
});

test('P-F3-01 leaping or resetting a block is silent', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await runBlock(page, '01:00');
  await button(page, 'Reset').click();
  await runBlock(page, '01:00');
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(endAlert(page)).toHaveCount(0);
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
});

test('P-F3-03 mute stops the sound but not the notification', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await goto(page, 'Settings');
  await expect(page.getByRole('switch', { name: 'Mute sound' })).toHaveAttribute('aria-checked', 'false');
  await turnOn(page, 'Mute sound');
  await runBlock(page);
  await expect.poll(async () => (await recorded(page)).notifications.length).toBe(1);
  await expect(endAlert(page)).toBeVisible();
  expect((await recorded(page)).sounds).toBe(0);
});

test('P-F3-04 blocked notifications still give sound and an in-app alert, without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await stubAlerts(page, 'denied');
  await open(page);
  await runBlock(page);
  await expect(endAlert(page)).toContainText('Focus finished');
  await expect(endAlert(page)).toContainText('Short break');
  await expect.poll(async () => (await recorded(page)).sounds).toBeGreaterThan(0);
  expect((await recorded(page)).notifications).toHaveLength(0);
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  expect(errors).toEqual([]);
});

test('P-F8-04 P-F9-05 the alert shows the new length when another profile is chosen', async ({ page }) => {
  await openWith(page, { profiles: [profile('deep', 'Deep', { shortBreakMinutes: 10 })] });
  await runBlock(page);
  await expect(endAlert(page)).toContainText('Next: Short break (05:00)');
  await profileSelect(page).selectOption({ label: 'Deep' });
  await expect(endAlert(page)).toContainText('Next: Short break (10:00)');
});
