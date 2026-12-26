import { expect, test, type Page } from '@playwright/test';
import { calls, emit, injectDevice, settle, type DeviceOptions } from './device';
import { blockType, button, goto, open, recorded, runBlock, stubAlerts, turnOn } from './helpers';

// Sounds are counted by the parts they are made of, so tests compare with the count of the first one.

const sounds = async (page: Page) => (await recorded(page)).sounds;

async function start(page: Page, options: DeviceOptions = {}): Promise<void> {
  await stubAlerts(page);
  await injectDevice(page, options);
  await open(page);
}

/** Lets a focus block end and returns the count of one sound. */
async function ring(page: Page): Promise<number> {
  await runBlock(page);
  await expect.poll(() => sounds(page)).toBeGreaterThan(0);
  return sounds(page);
}

async function expectQuiet(page: Page, count: number): Promise<void> {
  await page.clock.fastForward(5000);
  await settle(page);
  expect(await sounds(page)).toBe(count);
}

test('P-F20-01 P-F20-03 the sound repeats every 5 seconds for at most 2 minutes', async ({ page }) => {
  test.slow();
  await start(page);
  const one = await ring(page);
  expect(await calls(page, 'volume.lower')).toBe(1);
  for (let n = 2; n <= 24; n++) {
    await page.clock.fastForward(5000);
    await expect.poll(() => sounds(page), `sound ${n}`).toBe(n * one);
  }
  await expectQuiet(page, 24 * one);
  await expect.poll(() => calls(page, 'volume.restore')).toBe(1);
  expect(await calls(page, 'volume.lower')).toBe(1);
});

test('P-F20-02 P-F20-03 a click or a key in the main window silences it and restores the volume', async ({ page }) => {
  await start(page);
  const one = await ring(page);
  await blockType(page).click();
  await expect.poll(() => calls(page, 'volume.restore')).toBe(1);
  await expectQuiet(page, one);

  await runBlock(page, '05:00');
  await expect.poll(() => sounds(page)).toBe(2 * one);
  await page.keyboard.press('a');
  await expect.poll(() => calls(page, 'volume.restore')).toBe(2);
  await expectQuiet(page, 2 * one);
});

test('P-F20-02 a button of the small window silences it', async ({ page }) => {
  await start(page);
  const one = await ring(page);
  await emit(page, 'close');
  await expect.poll(() => calls(page, 'volume.restore')).toBe(1);
  await expectQuiet(page, one);
});

test('P-F20-01 with auto-start it plays once and the volume comes back', async ({ page }) => {
  await start(page);
  await turnOn(page, 'Start the next block automatically');
  const one = await ring(page);
  await page.clock.runFor(2000);
  await expect.poll(() => calls(page, 'volume.restore')).toBe(1);
  await expectQuiet(page, one);
});

test('P-F20-06 repeating and lowering are turned off separately', async ({ page }) => {
  await start(page);
  await goto(page, 'Settings');
  for (const name of ['Repeat the sound until I react', 'Lower the volume of other apps during the sound']) {
    const toggle = page.getByRole('switch', { name, exact: true });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
  }
  await goto(page, 'Timer');
  const one = await ring(page);
  await expectQuiet(page, one);
  expect(await calls(page, 'volume.lower')).toBe(0);
});

test('P-F20-06 Mute turns off the sound, the repeating and the lowering', async ({ page }) => {
  await start(page);
  await turnOn(page, 'Mute sound');
  await runBlock(page);
  await expect(button(page, 'Start')).toBeVisible();
  await expectQuiet(page, 0);
  expect(await calls(page, 'volume.lower')).toBe(0);
});

test('P-F20-07 a failure to lower the volume leaves the sound and shows no error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await start(page, { lowerFails: true });
  const one = await ring(page);
  await page.clock.fastForward(5000);
  await expect.poll(() => sounds(page)).toBe(2 * one);
  await expect(page.getByRole('alert')).toHaveCount(1); // The end of the block, nothing else.
  expect(errors).toEqual([]);
});
