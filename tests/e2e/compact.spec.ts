import { expect, test } from '@playwright/test';
import {
  alertDelay,
  blockType,
  button,
  currentPreset,
  endAlert,
  loadPreset,
  nav,
  open,
  openWith,
  preset,
  run,
  runBlock,
  runCount,
  shortStartBox,
  timeLeft,
} from './helpers';

test('P-F7-01 P-F8-02 the compact view shows time, block, run and preset, with start and pause', async ({ page }) => {
  await openWith(page, { presets: [preset('a', 'Alpha', { blocks: 2 })] });
  await loadPreset(page, 'Alpha');
  await button(page, 'Compact window').click();
  await expect(nav(page)).toBeHidden();
  for (const name of ['Leap', 'Reset', 'New run', 'Quick break', 'Delay +3 min']) {
    await expect(button(page, name)).toBeHidden();
  }
  await expect(shortStartBox(page)).toBeHidden();
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(runCount(page)).toHaveText(run(1, 0, 2));
  await expect(currentPreset(page)).toHaveText('Alpha');

  await button(page, 'Start').click();
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('24:00');
  await button(page, 'Pause').click();
  await expect(button(page, 'Resume')).toBeVisible();

  await button(page, 'Full window').click();
  await expect(nav(page)).toBeVisible();
  await expect(timeLeft(page)).toHaveText('24:00');
});

test('P-F7-01 fits a small window with no preset and a long preset name', async ({ page }) => {
  await openWith(page, { presets: [preset('w', 'w'.repeat(200))] });
  await button(page, 'Compact window').click();
  await page.setViewportSize({ width: 320, height: 240 });
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await button(page, 'Full window').click();
  await loadPreset(page, 'w'.repeat(200));
  await button(page, 'Compact window').click();
  await expect(timeLeft(page)).toBeInViewport();
  await expect(button(page, 'Start')).toBeInViewport();
});

test('P-F7-01 P-F8-04 the end-of-block alert does not cover the time or block type', async ({ page }) => {
  await open(page);
  await button(page, 'Compact window').click();
  await page.setViewportSize({ width: 340, height: 240 });
  await runBlock(page);
  await expect(endAlert(page)).toBeInViewport({ ratio: 1 });
  const top = (await endAlert(page).boundingBox())!.y;
  for (const part of [blockType(page), runCount(page), timeLeft(page), button(page, 'Start')]) {
    const box = (await part.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(top);
  }
});

test('P-F8-04 N7 the whole alert fits in the compact window after every kind of block', async ({ page }) => {
  await openWith(page, { presets: [preset('w', 'w'.repeat(200))] });
  await loadPreset(page, 'w'.repeat(200));
  const fits = async (ended: string) => {
    await expect(endAlert(page)).toContainText(`${ended} finished`);
    const [wide, high] = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return [scrollWidth - innerWidth, scrollHeight - innerHeight];
    });
    expect([wide, high], ended).toEqual([0, 0]);
    for (const part of [alertDelay(page), button(page, 'Dismiss'), button(page, 'Full window'), timeLeft(page)]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  };
  const compact = async () => {
    await button(page, 'Compact window').click();
    await page.setViewportSize({ width: 340, height: 240 });
  };

  await compact();
  await runBlock(page);
  await fits('Focus');
  await runBlock(page, '05:00');
  await fits('Short break');
  await button(page, 'Full window').click();
  await runBlock(page, '01:00');
  await button(page, 'Quick break').click();
  await compact();
  await page.clock.fastForward('03:00');
  await fits('Quick break');
});
