import { expect, test } from '@playwright/test';
import {
  blockType,
  button,
  currentPreset,
  endAlert,
  goto,
  nav,
  open,
  PAGES,
  profileSelect,
  region,
  run,
  runBlock,
  runCount,
  shortStartBox,
  timeLeft,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F8-01 four pages in order, and the app opens on Timer', async ({ page }) => {
  await expect(nav(page).getByRole('button')).toHaveText(PAGES);
  await expect(nav(page).getByRole('button', { name: 'Timer' })).toHaveAttribute('aria-current', 'page');
  await goto(page, 'History');
  await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
  await page.reload();
  await expect(nav(page).getByRole('button', { name: 'Timer' })).toHaveAttribute('aria-current', 'page');
});

test('P-F8-02 the Timer page shows the timer, its choices and its buttons', async ({ page }) => {
  await expect(region(page)).toBeVisible();
  await expect(profileSelect(page).locator('option:checked')).toHaveText('Standard');
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(shortStartBox(page)).not.toBeChecked();
  for (const name of ['Start', 'Delay +3 min', 'Quick break', 'Leap', 'Reset', 'New run', 'Compact window']) {
    await expect(button(page, name)).toBeVisible();
  }
  await expect(button(page, 'No preset')).toHaveAttribute('aria-disabled', 'true');
  await expect(button(page, 'Skip')).toHaveCount(0);
  // The checkbox is next to Start.
  const box = (await shortStartBox(page).boundingBox())!;
  const start = (await button(page, 'Start').boundingBox())!;
  expect(Math.abs(box.y + box.height / 2 - (start.y + start.height / 2))).toBeLessThan(100);
});

test('P-F8-03 the other pages have a slim bar with a working Start and Pause', async ({ page }) => {
  for (const name of ['Tasks', 'History', 'Settings'] as const) {
    await goto(page, name);
    await expect(region(page).getByTestId('block-type')).toHaveText('Focus');
    await expect(region(page).getByTestId('time')).toBeVisible();
    await expect(region(page).getByTestId('run-count')).toHaveText(run(1, 0, 4));
    for (const absent of ['Leap', 'Reset', 'New run', 'Quick break', 'Delay +3 min']) {
      await expect(button(page, absent)).toHaveCount(0);
    }
  }
  await button(page, 'Start').click();
  await page.clock.fastForward('01:00');
  await goto(page, 'History');
  await expect(timeLeft(page)).toHaveText('24:00');
  await button(page, 'Pause').click();
  await expect(button(page, 'Resume')).toBeVisible();
  await goto(page, 'Timer');
  await expect(timeLeft(page)).toHaveText('24:00');
});

test('P-F8-04 the end-of-block alert appears on every page and in compact mode', async ({ page }) => {
  await runBlock(page);
  await expect(endAlert(page)).toContainText('Focus finished');
  await expect(endAlert(page)).toContainText('Next: Short break (05:00)');
  for (const name of PAGES) {
    await goto(page, name);
    await expect(endAlert(page)).toBeVisible();
    await expect(endAlert(page).getByRole('button', { name: 'Delay +3 min' })).toBeVisible();
  }
  await goto(page, 'Timer');
  await button(page, 'Compact window').click();
  await expect(endAlert(page)).toBeVisible();
  await endAlert(page).getByRole('button', { name: 'Dismiss' }).click();
  await expect(endAlert(page)).toHaveCount(0);
});

test('P-F8-05 buttons that cannot be used are disabled, not hidden', async ({ page }) => {
  const delay = button(page, 'Delay +3 min');
  const quick = button(page, 'Quick break');
  for (const control of [delay, quick]) {
    await expect(control).toBeVisible();
    await expect(control).toBeDisabled();
    await control.click({ force: true });
  }
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(shortStartBox(page)).toBeEnabled();

  await button(page, 'Start').click();
  await expect(delay).toBeEnabled();
  await expect(quick).toBeEnabled();
  await expect(shortStartBox(page)).toBeVisible();
  await expect(shortStartBox(page)).toBeDisabled();
});
