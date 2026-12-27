import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { lowContrast, overflow, press, tabTo } from './checks';
import { calls, injectDevice, NOTES, opened, settle, type DeviceOptions } from './device';
import {
  backup,
  button,
  dialog,
  goto,
  importData,
  nav,
  open,
  PAGES,
  recorded,
  runBlock,
  stubAlerts,
  timeLeft,
} from './helpers';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const status = (page: Page) => page.getByTestId('update-status');
const line = (page: Page) => page.getByTestId('update-line');
const checkOnOpen = (page: Page) => page.getByRole('switch', { name: 'Check when the app opens', exact: true });
const toggle = (page: Page, name: string) => page.getByRole('switch', { name, exact: true });

const POPUP_SWITCHES = ['Show a balloon shortly before a block ends', 'Show a window when the time is up'];
const VOLUME_SWITCH = 'Lower the volume of other apps during the sound';
const REPEAT_SWITCH = 'Repeat the sound until I react';

async function start(page: Page, options: DeviceOptions = {}): Promise<void> {
  await stubAlerts(page);
  await injectDevice(page, options);
  await open(page);
  await goto(page, 'Settings');
}

async function check(page: Page): Promise<void> {
  await button(page, 'Check for updates').click();
}

async function download(page: Page): Promise<void> {
  await check(page);
  await button(page, 'Download').click();
  await expect(status(page)).toContainText('Downloading…');
}

async function makeReady(page: Page): Promise<void> {
  await download(page);
  await page.evaluate(() => window.device.finishDownload());
  await expect(status(page)).toContainText('Version 0.4.0 is ready.');
}

async function reload(page: Page): Promise<void> {
  await page.reload();
  await expect(timeLeft(page)).toBeVisible();
}

/** Turns "Check when the app opens" on and opens the app again. */
async function reopenWithCheckOn(page: Page): Promise<void> {
  await checkOnOpen(page).click();
  await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'true');
  await reload(page);
}

// Settings without and with the device

test('P-F21-10 P-F21-11 without a device Settings has the version and the releases, and nothing goes out', async ({
  page,
  context,
  baseURL,
}) => {
  const urls: string[] = [];
  context.on('request', (request) => urls.push(request.url()));
  await open(page);
  await goto(page, 'Settings');
  await expect(page.getByRole('heading', { name: 'Updates', exact: true })).toBeVisible();
  await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'All releases', exact: true })).toBeVisible();
  await expect(button(page, 'Check for updates')).toHaveCount(0);
  await expect(checkOnOpen(page)).toHaveCount(0);
  await expect(toggle(page, 'Mute sound')).toBeVisible();
  await expect(toggle(page, REPEAT_SWITCH)).toHaveAttribute('aria-checked', 'true');
  for (const name of [VOLUME_SWITCH, ...POPUP_SWITCHES]) await expect(toggle(page, name)).toHaveCount(0);
  await reload(page);
  await expect(line(page)).toHaveCount(0);
  const origin = new URL(baseURL!).origin;
  expect(urls.filter((url) => !url.startsWith(`${origin}/`) && !/^(blob|data):/.test(url))).toEqual([]);
});

test('P-F18-07 P-F19-05 P-F20-06 the switches for the small window and the volume are on and are saved', async ({
  page,
}) => {
  await start(page);
  for (const name of [REPEAT_SWITCH, VOLUME_SWITCH, ...POPUP_SWITCHES]) {
    await expect(toggle(page, name)).toHaveAttribute('aria-checked', 'true');
    await toggle(page, name).click();
  }
  await reload(page);
  await goto(page, 'Settings');
  for (const name of [REPEAT_SWITCH, VOLUME_SWITCH, ...POPUP_SWITCHES]) {
    await expect(toggle(page, name)).toHaveAttribute('aria-checked', 'false');
  }
});

test('P-F19-05 P-F20-07 each switch is there only with its part of the device', async ({ page }) => {
  await start(page, { popup: false, updates: false });
  await expect(toggle(page, VOLUME_SWITCH)).toBeVisible();
  for (const name of POPUP_SWITCHES) await expect(toggle(page, name)).toHaveCount(0);
  await expect(button(page, 'Check for updates')).toHaveCount(0);
});

test('P-F21-12 data saved without the new settings opens with their defaults', async ({ page }) => {
  await start(page);
  await toggle(page, 'Mute sound').click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('pomodoro.data')!);
    delete data.device;
    for (const key of ['balloon', 'timeUp', 'repeatSound', 'lowerVolume']) delete data.settings[key];
    localStorage.setItem('pomodoro.data', JSON.stringify(data));
  });
  await reload(page);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await goto(page, 'Settings');
  await expect(toggle(page, 'Mute sound')).toHaveAttribute('aria-checked', 'true');
  for (const name of [REPEAT_SWITCH, VOLUME_SWITCH, ...POPUP_SWITCHES]) {
    await expect(toggle(page, name)).toHaveAttribute('aria-checked', 'true');
  }
  await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'false');
});

// Checking and downloading

test('P-F21-01 the part says what happens, and Check for updates shows that it is checking', async ({ page }) => {
  await start(page, { check: 'pending' });
  await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible();
  await expect(page.getByText(/GitHub/).first()).toBeVisible();
  await expect(page.getByText(/internet address/)).toBeVisible();
  await check(page);
  await expect(status(page)).toHaveAttribute('role', 'status');
  await expect(status(page)).toContainText('Checking…');
});

for (const [result, text] of [
  ['none', 'You have the newest version.'],
  ['fail', 'Could not check. Try again later.'],
] as const) {
  test(`P-F21-02 a check that finds "${result}" says so and offers no download`, async ({ page }) => {
    await start(page, { check: result });
    await check(page);
    await expect(status(page)).toContainText(text);
    await expect(button(page, 'Download')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All releases', exact: true })).toBeVisible();
  });
}

test('P-F21-02 a new version shows its notes as text, never as HTML', async ({ page }) => {
  await start(page);
  await check(page);
  await expect(status(page)).toContainText('Version 0.4.0 is available.');
  for (const part of NOTES.split('\n')) await expect(page.getByText(part)).toBeVisible();
  await expect(page.locator('main img, main b')).toHaveCount(0);
  await expect(button(page, 'Download')).toBeVisible();
  await goto(page, 'Timer'); // The line on other pages is for what an automatic check found.
  await expect(line(page)).toHaveCount(0);
});

test('P-F21-03 the download shows its progress while the timer goes on, and can be cancelled', async ({ page }) => {
  await start(page);
  await goto(page, 'Timer');
  await button(page, 'Start').click();
  await goto(page, 'Settings');
  await download(page);
  await expect(status(page)).not.toContainText('%');
  await page.evaluate(() => window.device.progress(0.42));
  await expect(status(page)).toContainText('Downloading… 42%');
  await page.clock.fastForward('01:00');
  await expect(timeLeft(page)).toHaveText('24:00');
  await button(page, 'Cancel').click();
  await expect(status(page)).toContainText('Version 0.4.0 is available.');
  expect(await calls(page, 'updates.cancel')).toBe(1);
  await button(page, 'Download').click();
  await expect(status(page)).toContainText('Downloading…');
});

for (const width of [360, 1280]) {
  test(`P-F21-03 P-F21-09 a double click on Download only starts the download, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const notes of ['- Fixes', '- One more thing\n'.repeat(14)]) {
      await start(page, { notes });
      await check(page);
      await button(page, 'Download').dblclick();
      await expect(status(page)).toContainText('Downloading…');
      expect(await calls(page, 'updates.cancel')).toBe(0);
      await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'false');
      await expect(button(page, 'Cancel')).toBeFocused();
    }
  });
}

test('P-F21-04 a click on Cancel just when the download ends does not install', async ({ page }) => {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await start(page);
    await download(page);
    const box = (await button(page, 'Cancel').boundingBox())!;
    await page.evaluate(() => window.device.finishDownload());
    await expect(button(page, 'Restart and update')).toBeVisible();
    for (const x of [5, box.width / 2, box.width - 5]) {
      for (const y of [3, box.height - 3]) await page.mouse.click(box.x + x, box.y + y);
    }
    await page.keyboard.press('Enter');
    await settle(page);
    expect(await calls(page, 'updates.install'), `at ${width}px`).toBe(0);
  }
});

test('P-F21-03 a failed download can be tried again', async ({ page }) => {
  await start(page);
  await download(page);
  await page.evaluate(() => window.device.failDownload('connection lost'));
  await expect(status(page)).toContainText('The download failed. Try again.');
  await button(page, 'Download').click();
  await page.evaluate(() => window.device.finishDownload());
  await expect(status(page)).toContainText('Version 0.4.0 is ready.');
});

test('P-F21-08 a file that cannot be verified is not installed', async ({ page }) => {
  await start(page);
  await download(page);
  await page.evaluate(() => window.device.failDownload('unverified'));
  await expect(status(page)).toContainText('The update could not be verified, so it was not installed.');
  await expect(button(page, 'Restart and update')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'All releases', exact: true })).toBeVisible();
  expect(await calls(page, 'updates.install')).toBe(0);
});

// Ready and installing

test('P-F21-04 a ready update is offered in Settings and on every other page, and waits for the click', async ({
  page,
}) => {
  await start(page);
  await makeReady(page);
  await expect(button(page, 'Restart and update')).toBeVisible();
  await expect(page.getByText(/Start menu/)).toBeVisible();
  await expect(line(page)).toHaveCount(0);
  for (const name of ['Timer', 'Tasks', 'History'] as const) {
    await goto(page, name);
    await expect(line(page)).toContainText('Version 0.4.0 is ready.');
    await expect(line(page).getByRole('button', { name: 'Restart and update', exact: true })).toBeVisible();
  }
  await goto(page, 'Timer');
  await button(page, 'Compact window').click();
  await expect(line(page)).toHaveCount(0);
  await page.clock.fastForward('30:00');
  await settle(page);
  expect(await calls(page, 'updates.install')).toBe(0);
  expect(await opened(page)).toEqual([]);
  expect((await recorded(page)).notifications).toEqual([]);
});

test('P-F21-05 Restart and update asks first when a block is in progress', async ({ page }) => {
  await start(page);
  await makeReady(page);
  await goto(page, 'Timer');
  await runBlock(page, '10:00');
  const restart = line(page).getByRole('button', { name: 'Restart and update', exact: true });
  await restart.click();
  await expect(dialog(page)).toContainText('End the current block?');
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(button(page, 'Pause')).toBeVisible();
  expect(await calls(page, 'updates.install')).toBe(0);

  await restart.click();
  await dialog(page).getByRole('button', { name: 'End block', exact: true }).click();
  await expect.poll(() => calls(page, 'updates.install')).toBe(1);
  const saved = await page.evaluate(() => JSON.parse(window.device.savedAtInstall!));
  expect(saved.history).toMatchObject([{ status: 'interrupted', actualMs: 600_000 }]);
  expect(saved.timer.status).toBe('idle');
});

test('P-F21-06 the sound stops and the volume is back before the installer starts', async ({ page }) => {
  await start(page);
  await makeReady(page);
  await goto(page, 'Timer');
  await runBlock(page);
  await expect.poll(() => calls(page, 'volume.lower')).toBe(1);
  await goto(page, 'Settings');
  // The clicks to get here already count as reacting; what matters is the order.
  await button(page, 'Restart and update').click();
  await expect.poll(() => calls(page, 'updates.install')).toBe(1);
  const log = await page.evaluate(() => window.device.log);
  expect(log.indexOf('volume.restore')).toBeGreaterThan(-1);
  expect(log.indexOf('volume.restore')).toBeLessThan(log.indexOf('updates.install'));
});

test('P-F21-06 nothing is installed when the data cannot be saved', async ({ page }) => {
  await start(page);
  await makeReady(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('disk full');
    };
  });
  await toggle(page, 'Mute sound').click(); // Something that has to be saved.
  await button(page, 'Restart and update').click();
  await expect(status(page)).toContainText('Your data could not be saved, so the update was not installed.');
  await expect(button(page, 'Restart and update')).toBeVisible();
  expect(await calls(page, 'updates.install')).toBe(0);
});

test('P-F21-07 when Windows does not start the installer the app stays usable', async ({ page }) => {
  await start(page, { install: 'reject' });
  await makeReady(page);
  await button(page, 'Restart and update').click();
  await expect(status(page)).toContainText('Windows did not start the installer.');
  await expect(page.getByRole('link', { name: 'All releases', exact: true })).toBeVisible();
  await button(page, 'Restart and update').click();
  await expect.poll(() => calls(page, 'updates.install')).toBe(2);
  await goto(page, 'Timer');
  await runBlock(page, '01:00');
  await expect(timeLeft(page)).toHaveText('24:00');
});

test('P-F21-07 a failed installation is also said on the other pages, with the way to Settings', async ({ page }) => {
  await start(page, { install: 'reject' });
  await makeReady(page);
  await goto(page, 'Timer');
  await line(page).getByRole('button', { name: 'Restart and update', exact: true }).click();
  await expect(line(page)).toContainText('Windows did not start the installer.');
  await line(page).getByRole('button', { name: 'Show', exact: true }).click();
  await expect(status(page)).toContainText('Windows did not start the installer.');
  await expect(page.getByRole('link', { name: 'All releases', exact: true })).toBeVisible();
});

// Check when the app opens

test('P-F21-09 P-F21-10 with the switch off the app never checks by itself', async ({ page }) => {
  await start(page);
  await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'false');
  await reload(page);
  await settle(page);
  expect(await calls(page, 'updates.check')).toBe(0);
  expect(await calls(page, 'updates.download')).toBe(0);
  await expect(line(page)).toHaveCount(0);
});

test('P-F21-09 an automatic check shows only a line that leads to Settings', async ({ page }) => {
  await start(page);
  await reopenWithCheckOn(page);
  await expect(line(page)).toContainText('Version 0.4.0 is available.');
  await settle(page);
  expect(await calls(page, 'updates.download')).toBe(0);
  expect(await opened(page)).toEqual([]);
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
  await line(page).getByRole('button', { name: 'Show', exact: true }).click();
  await expect(nav(page).getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(status(page)).toContainText('Version 0.4.0 is available.');
  await expect(line(page)).toHaveCount(0);
});

test('P-F21-09 it checks at most once a day', async ({ page }) => {
  await start(page);
  await reopenWithCheckOn(page);
  await expect.poll(() => calls(page, 'updates.check')).toBe(1);
  await page.clock.fastForward('23:00:00');
  await reload(page);
  await settle(page);
  expect(await calls(page, 'updates.check')).toBe(0);
  await page.clock.fastForward('02:00:00');
  await reload(page);
  await expect.poll(() => calls(page, 'updates.check')).toBe(1);
});

test('P-F21-09 a failed automatic check stays silent', async ({ page }) => {
  await start(page, { check: 'fail' });
  await reopenWithCheckOn(page);
  await expect.poll(() => calls(page, 'updates.check')).toBe(1);
  await settle(page);
  await expect(line(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await goto(page, 'Settings');
  await expect(page.getByText('Could not check. Try again later.')).toHaveCount(0);
});

test('P-F21-09 the switch is not in backups and an import does not change it', async ({ page }) => {
  await start(page);
  await checkOnOpen(page).click();
  const pending = page.waitForEvent('download');
  await button(page, 'Export backup (JSON)').click();
  const exported = readFileSync(await (await pending).path(), 'utf8');
  expect(exported).not.toMatch(/checkUpdates|lastUpdateCheckAt|trayHintShown/);
  await importData(page, backup());
  await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'true');
});

// Layout and keyboard

for (const scheme of ['light', 'dark'] as const) {
  test(`N7 P-F21-01 the new parts have AA contrast in the ${scheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page);
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' });
    await check(page);
    await expect(status(page)).toContainText('available');
    expect(await lowContrast(page), 'available').toEqual([]);
    await button(page, 'Download').click();
    await page.evaluate(() => window.device.finishDownload());
    await expect(status(page)).toContainText('ready');
    expect(await lowContrast(page), 'ready').toEqual([]);
    for (const name of PAGES.filter((name) => name !== 'Settings')) {
      await goto(page, name);
      await expect(line(page)).toBeVisible();
      expect(await lowContrast(page), `update line on ${name}`).toEqual([]);
    }
  });
}

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('N7 P-F21-04 no horizontal scroll with long notes, the update line and the dialog', async ({ page }) => {
    await start(page, { notes: `${'n'.repeat(300)}\n${'word '.repeat(100)}` });
    await check(page);
    await expect(status(page)).toContainText('available');
    expect(await overflow(page), 'available').toBeLessThanOrEqual(0);
    await button(page, 'Download').click();
    await page.evaluate(() => window.device.finishDownload());
    await expect(status(page)).toContainText('ready');
    expect(await overflow(page), 'ready').toBeLessThanOrEqual(0);
    await goto(page, 'Timer');
    await runBlock(page, '01:00');
    for (const name of PAGES) {
      await goto(page, name);
      expect(await overflow(page), name).toBeLessThanOrEqual(0);
    }
    await goto(page, 'Timer');
    await line(page).getByRole('button', { name: 'Restart and update', exact: true }).click();
    await expect(dialog(page).getByRole('button', { name: 'End block', exact: true })).toBeInViewport();
    expect(await overflow(page), 'dialog').toBeLessThanOrEqual(0);
  });
});

test('N7 P-F21-01 the new switches and the update work with the keyboard only', async ({ page }) => {
  await stubAlerts(page);
  await injectDevice(page);
  await open(page);
  await press(page, nav(page).getByRole('button', { name: 'Settings', exact: true }));
  for (const name of [REPEAT_SWITCH, VOLUME_SWITCH, ...POPUP_SWITCHES]) {
    await press(page, toggle(page, name));
    await expect(toggle(page, name)).toHaveAttribute('aria-checked', 'false');
  }
  await press(page, checkOnOpen(page));
  await expect(checkOnOpen(page)).toHaveAttribute('aria-checked', 'true');
  await tabTo(page, page.getByRole('link', { name: 'All releases', exact: true }));
  await press(page, button(page, 'Check for updates'));
  await press(page, button(page, 'Download'));
  await press(page, button(page, 'Cancel'));
  await press(page, button(page, 'Download'));
  await page.evaluate(() => window.device.finishDownload());
  await press(page, nav(page).getByRole('button', { name: 'Timer', exact: true }));
  await press(page, line(page).getByRole('button', { name: 'Restart and update', exact: true }));
  await expect.poll(() => calls(page, 'updates.install')).toBe(1);
});
