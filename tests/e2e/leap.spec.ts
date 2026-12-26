import { expect, test, type Page } from '@playwright/test';
import {
  blockType,
  button,
  endAlert,
  goto,
  open,
  recorded,
  run,
  runBlock,
  runCount,
  stubAlerts,
  timeLeft,
} from './helpers';

const rows = (page: Page) => page.getByTestId('history-list').getByRole('listitem');

test('P-F14-01 Leap starts the next block at once, from idle, running or paused', async ({ page }) => {
  await open(page);
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(button(page, 'Pause')).toBeVisible();
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Focus');
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('24:00');
  await button(page, 'Pause').click();
  await button(page, 'Leap').click();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(timeLeft(page)).toHaveText('05:00');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
});

test('P-F14-02 a focus block left is saved as interrupted; one never started is not', async ({ page }) => {
  await open(page);
  await button(page, 'Leap').click();
  await button(page, 'Leap').click();
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(0);
  await page.clock.fastForward('10:00');
  await goto(page, 'Timer');
  await button(page, 'Leap').click();
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Interrupted');
  await expect(rows(page)).toContainText('10 of 25 min');
  await expect(page.getByTestId('today-blocks')).toHaveText('0');
});

test('P-F14-03 Leap is silent', async ({ page }) => {
  await stubAlerts(page);
  await open(page);
  await runBlock(page, '01:00');
  await button(page, 'Leap').click();
  await button(page, 'Leap').click();
  await expect(endAlert(page)).toHaveCount(0);
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
});

test('P-F14-03 a double click on Leap acts once', async ({ page }) => {
  await open(page);
  await button(page, 'Leap').dblclick();
  await expect(blockType(page)).toHaveText('Short break');
  await expect(timeLeft(page)).toHaveText('05:00');
});
