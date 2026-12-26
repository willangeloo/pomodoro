import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  alertDelay,
  blockType,
  button,
  dialog,
  dots,
  endAlert,
  goto,
  open,
  openWith,
  profile,
  run,
  runBlock,
  runCount,
  shortStartBox,
  timeLeft,
  turnOn,
} from './helpers';

const rows = (page: Page) => page.getByTestId('history-list').getByRole('listitem');
const delay = (page: Page) => button(page, 'Delay +3 min');

/** The offer is gone: the button is removed or disabled. */
const notOffered = (target: Locator) =>
  expect.poll(async () => (await target.count()) === 0 || (await target.isDisabled())).toBe(true);

test('P-F12-01 the delay length is 3 minutes by default and can be 4 or 5', async ({ page }) => {
  await open(page);
  await goto(page, 'Settings');
  const length = page.getByRole('combobox', { name: 'Delay', exact: true });
  await expect(length.locator('option')).toHaveText(['3 minutes', '4 minutes', '5 minutes']);
  await expect(length.locator('option:checked')).toHaveText('3 minutes');
  await length.selectOption({ label: '5 minutes' });
  await page.reload();
  await runBlock(page, '10:00');
  await button(page, 'Delay +5 min').click();
  await expect(timeLeft(page)).toHaveText('20:00');
});

test('P-F12-02 Delay adds to a running or paused block, breaks too, not one that has not started', async ({ page }) => {
  await open(page);
  await expect(delay(page)).toBeDisabled();
  await runBlock(page, '10:00');
  await delay(page).click();
  await expect(timeLeft(page)).toHaveText('18:00');
  await button(page, 'Pause').click();
  await delay(page).click();
  await expect(timeLeft(page)).toHaveText('21:00');
  await expect(button(page, 'Resume')).toBeVisible();
  await button(page, 'Leap').click();
  await delay(page).click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(timeLeft(page)).toHaveText('08:00');
});

test('P-F12-03 Delay stops at 180 minutes and such a block is read back', async ({ page }) => {
  await openWith(page, { settings: { delayMinutes: 5 }, profiles: [profile('long', 'Long', { focusMinutes: 90 })], activeProfileId: 'long' });
  await button(page, 'Start').click();
  const five = button(page, 'Delay +5 min');
  for (let i = 0; i < 18; i++) await five.click();
  await expect(timeLeft(page)).toHaveText('180:00');
  await expect(five).toBeDisabled();
  await page.clock.fastForward('01:00');
  await page.reload();
  await goto(page, 'History');
  await expect(rows(page)).toContainText('of 180 min');
});

test('P-F12-04 Delay in the alert makes the ended block go on and counts it once', async ({ page }) => {
  await open(page);
  await runBlock(page);
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
  await alertDelay(page).click();
  await expect(endAlert(page)).toHaveCount(0);
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('03:00');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(dots(page)).toHaveAttribute('title', '0 of 4 focus blocks towards the long break');
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(0);
  await page.clock.fastForward('03:00');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('of 28 min');
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
});

test('P-F12-04 Delay works in the alert on another page and in compact mode', async ({ page }) => {
  await open(page);
  await runBlock(page);
  await goto(page, 'Settings');
  await alertDelay(page).click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('03:00');
  await goto(page, 'Timer');
  await button(page, 'Compact window').click();
  await page.clock.fastForward('03:00');
  await alertDelay(page).click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('03:00');
});

test('P-F12-05 closing the alert or using the timer ends the offer', async ({ page }) => {
  await open(page);
  await runBlock(page);
  await endAlert(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(endAlert(page)).toHaveCount(0);
  await button(page, 'Start').click();
  await page.clock.fastForward('05:00');
  await button(page, 'Start').click();
  await expect(endAlert(page)).toHaveCount(0);
});

test('P-F12-05 with auto-start the offer lasts 60 seconds and drops the new block', async ({ page }) => {
  await open(page);
  await turnOn(page, 'Start the next block automatically');
  await runBlock(page);
  await page.clock.runFor(30_000);
  await alertDelay(page).click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('03:00');
  await page.clock.fastForward('03:00');
  await expect(blockType(page)).toHaveText('Short break');
  await page.clock.runFor(61_000);
  await notOffered(alertDelay(page));
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(1);
});

test('P-F12-05 changing the profile ends the offer', async ({ page }) => {
  await openWith(page, { profiles: [profile('deep', 'Deep')] });
  await runBlock(page);
  await page.getByRole('combobox', { name: 'Profile' }).selectOption({ label: 'Deep' });
  await notOffered(alertDelay(page));
});

test('P-F12-05 a focus block back from a quick break is not dropped', async ({ page }) => {
  await open(page);
  await turnOn(page, 'Start the next block automatically');
  await runBlock(page, '05:00');
  await button(page, 'Quick break').click();
  await page.clock.fastForward('03:00');
  await alertDelay(page).click();
  await expect(blockType(page)).toHaveText('Quick break');
  await expect(timeLeft(page)).toHaveText('03:00');
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('20:00');
});

for (const action of ['Leap', 'Reset'] as const) {
  test(`P-F12-06 ${action} after the original length completes the block`, async ({ page }) => {
    await open(page);
    await runBlock(page, '10:00');
    await delay(page).click();
    await page.clock.fastForward('16:00');
    await button(page, action).click();
    await expect(blockType(page)).toHaveText('Short break');
    await expect(button(page, action === 'Leap' ? 'Pause' : 'Start')).toBeVisible();
    await expect(runCount(page)).toHaveText(run(1, 1, 4));
    await goto(page, 'History');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('Completed');
  });
}

test('P-F12-06 closing the app or New run past the original length counts it', async ({ page }) => {
  await open(page);
  await runBlock(page, '10:00');
  await delay(page).click();
  await page.clock.fastForward('16:00');
  await button(page, 'New run').click();
  await dialog(page).getByRole('button', { name: 'End block' }).click();
  await runBlock(page, '10:00');
  await delay(page).click();
  await page.clock.fastForward('16:00');
  await page.clock.runFor(15_000); // lets the running block be saved
  await page.reload();
  await goto(page, 'History');
  await expect(page.getByTestId('today-blocks')).toHaveText('2');
});

test('P-F12-06 a short start past its original length is finished and goes to full focus', async ({ page }) => {
  await open(page);
  await shortStartBox(page).check();
  await runBlock(page, '01:00');
  await delay(page).click();
  await page.clock.fastForward('05:00');
  await button(page, 'Reset').click();
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Start')).toBeVisible();
  await goto(page, 'History');
  await expect(rows(page)).toContainText('Completed');
});

test('P-F12-07 Reset before the original length, or in a break, removes the added time', async ({ page }) => {
  await open(page);
  await runBlock(page, '10:00');
  await delay(page).click();
  await button(page, 'Reset').click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(button(page, 'Start')).toBeVisible();
  await button(page, 'Leap').click();
  await delay(page).click();
  await page.clock.fastForward('06:00');
  await button(page, 'Reset').click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(timeLeft(page)).toHaveText('05:00');
  await expect(button(page, 'Start')).toBeVisible();
});
