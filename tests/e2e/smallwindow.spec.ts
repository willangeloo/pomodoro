import { expect, test, type Page } from '@playwright/test';
import { calls, emit, injectDevice, opened, setInFront, settle, shown, shownView } from './device';
import {
  blockType,
  button,
  endAlert,
  goto,
  open,
  recorded,
  runBlock,
  shortStartBox,
  stubAlerts,
  timeLeft,
  turnOn,
} from './helpers';

// The app with an injected device: what it asks the tray and the small window to do.

async function start(page: Page, options: Parameters<typeof injectDevice>[1] = {}): Promise<void> {
  await stubAlerts(page);
  await injectDevice(page, options);
  await open(page);
}

async function switchOff(page: Page, name: string): Promise<void> {
  await goto(page, 'Settings');
  const toggle = page.getByRole('switch', { name, exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await goto(page, 'Timer');
}

const notifications = async (page: Page) => (await recorded(page)).notifications.length;

// Tray (F16)

test('P-F16-03 Start/Pause and Leap from the tray menu act on the timer', async ({ page }) => {
  await start(page);
  await emit(page, 'toggle');
  await expect(button(page, 'Pause')).toBeVisible();
  await emit(page, 'toggle');
  await expect(button(page, 'Resume')).toBeVisible();
  await emit(page, 'leap');
  await expect(blockType(page)).toHaveText('Short break');
});

test('P-F16-05 the app says where it went only the first time it hides', async ({ page }) => {
  await start(page);
  await emit(page, 'hiddenToTray', 'hiddenToTray');
  await expect.poll(() => notifications(page)).toBe(1);
  await page.reload();
  await expect(timeLeft(page)).toBeVisible();
  await emit(page, 'hiddenToTray');
  await settle(page);
  expect(await notifications(page)).toBe(0);
});

// Mini-player (F17)

test('P-F17-01 pointing at the icon for 0.3 seconds shows the mini-player with a live time', async ({ page }) => {
  await start(page, { inFront: true });
  await emit(page, 'trayEnter');
  await page.clock.runFor(200);
  await settle(page);
  expect(await shown(page)).toBeNull();
  await page.clock.runFor(150);
  await expect.poll(() => shown(page)).toMatchObject({
    view: 'mini',
    theme: 'system',
    kind: 'focus',
    status: 'idle',
    timeLeft: '25:00',
    run: 1,
    doneInRun: 0,
    plannedBlocks: 4,
    delayMinutes: 3,
    canQuickBreak: false,
  });
  await emit(page, 'toggle');
  await page.clock.runFor(1000);
  await expect.poll(() => shown(page)).toMatchObject({ status: 'running', timeLeft: '24:59', canQuickBreak: true });
  await emit(page, 'quickBreak');
  await expect(blockType(page)).toHaveText('Quick break');
});

test('P-F17-02 it stays over the icon or itself and closes 0.5 seconds after leaving both', async ({ page }) => {
  await start(page);
  await emit(page, 'trayEnter');
  await page.clock.runFor(350);
  await expect.poll(() => shownView(page)).toBe('mini');
  await emit(page, 'trayLeave', 'popupEnter');
  await page.clock.runFor(2000);
  await settle(page);
  expect(await shownView(page)).toBe('mini');
  await emit(page, 'popupLeave');
  await page.clock.runFor(600);
  await expect.poll(() => shown(page)).toBeNull();
});

test('P-F17-02 a pointer that passes the icon opens nothing', async ({ page }) => {
  await start(page);
  await emit(page, 'trayEnter');
  await page.clock.runFor(100);
  await emit(page, 'trayLeave');
  await page.clock.runFor(2000);
  await settle(page);
  expect(await opened(page)).toEqual([]);
});

// Balloon (F18)

test('P-F18-01 P-F18-03 a 25 minute block shows the balloon at 1:30 for 10 seconds', async ({ page }) => {
  await start(page);
  await runBlock(page, '23:29');
  await settle(page);
  expect(await opened(page)).toEqual([]);
  await page.clock.runFor(2000);
  await expect.poll(() => shown(page)).toMatchObject({ view: 'balloon', status: 'running', timeLeft: '01:29' });
  await page.clock.runFor(8000);
  await settle(page);
  expect(await shownView(page)).toBe('balloon');
  await page.clock.runFor(3000);
  await expect.poll(() => shown(page)).toBeNull();
});

test('P-F18-02 P-F18-03 a 5 minute break shows it at 0:30 for 5 seconds', async ({ page }) => {
  await start(page);
  await button(page, 'Leap').click(); // Starts the break at once.
  await page.clock.fastForward('04:29');
  await page.clock.runFor(2000);
  await expect.poll(() => shown(page)).toMatchObject({ view: 'balloon', kind: 'shortBreak' });
  await page.clock.runFor(6000);
  await expect.poll(() => shown(page)).toBeNull();
});

test('P-F18-03 the balloon stays while the pointer is on it', async ({ page }) => {
  await start(page);
  await runBlock(page, '23:31');
  await expect.poll(() => shownView(page)).toBe('balloon');
  await emit(page, 'popupEnter');
  await page.clock.runFor(20_000);
  await settle(page);
  expect(await shownView(page)).toBe('balloon');
  await emit(page, 'popupLeave');
  await page.clock.runFor(600);
  await expect.poll(() => shown(page)).toBeNull();
});

test('P-F18-02 no balloon when the app is in front at that moment, not even later', async ({ page }) => {
  await start(page, { inFront: true });
  await runBlock(page, '23:35');
  await settle(page);
  await setInFront(page, false);
  await page.clock.runFor(3000);
  await settle(page);
  expect(await opened(page)).toEqual([]);
});

test('P-F18-07 the balloon can be turned off', async ({ page }) => {
  await start(page);
  await switchOff(page, 'Show a balloon shortly before a block ends');
  await runBlock(page, '23:31');
  await settle(page);
  expect(await opened(page)).toEqual([]);
});

// Time's up (F19)

test("P-F19-01 P-F19-03 the end of a block opens Time's up in place of the notification", async ({ page }) => {
  await start(page);
  await runBlock(page, '23:31');
  await expect.poll(() => shownView(page)).toBe('balloon');
  await page.clock.fastForward('01:30');
  await expect.poll(() => shown(page)).toMatchObject({
    view: 'timeUp',
    alert: { ended: 'focus', next: 'shortBreak', nextMs: 300_000 },
    canStartNext: true,
    canDelay: true,
    delayMinutes: 3,
  });
  expect(await opened(page)).toEqual(['balloon', 'timeUp']);
  await expect(endAlert(page)).toContainText('Focus finished');
  expect(await notifications(page)).toBe(0);
  await page.clock.fastForward('05:00');
  await settle(page);
  expect(await shownView(page), 'stays until the user acts').toBe('timeUp');
  await emit(page, 'startNext');
  await expect(blockType(page)).toHaveText('Short break');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect.poll(() => shown(page)).toBeNull();
});

test("P-F19-01 Delay in Time's up goes on with the block that ended", async ({ page }) => {
  await start(page);
  await runBlock(page);
  await expect.poll(() => shownView(page)).toBe('timeUp');
  await emit(page, 'delay');
  await expect(blockType(page)).toHaveText('Focus');
  await expect(timeLeft(page)).toHaveText('03:00');
  await expect.poll(() => shown(page)).toBeNull();
});

for (const [how, act] of [
  ['Close', (page: Page) => emit(page, 'close')],
  ['dismissing the alert', (page: Page) => endAlert(page).getByRole('button', { name: 'Dismiss' }).click()],
  ['the window coming to the front', (page: Page) => setInFront(page, true)],
] as const) {
  test(`P-F19-02 Time's up closes by ${how}`, async ({ page }) => {
    await start(page);
    await runBlock(page);
    await expect.poll(() => shownView(page)).toBe('timeUp');
    await act(page);
    await expect.poll(() => shown(page)).toBeNull();
    await expect(blockType(page)).toHaveText('Short break');
  });
}

test("P-F19-02 with auto-start Time's up has no Start next and closes after 10 seconds", async ({ page }) => {
  await start(page);
  await turnOn(page, 'Start the next block automatically');
  await runBlock(page);
  await expect.poll(() => shown(page)).toMatchObject({ view: 'timeUp', canStartNext: false });
  await page.clock.runFor(9000);
  await settle(page);
  expect(await shownView(page)).toBe('timeUp');
  await page.clock.runFor(2000);
  await expect.poll(() => shown(page)).toBeNull();

  await page.clock.fastForward('05:00');
  await expect.poll(() => shownView(page)).toBe('timeUp');
  await emit(page, 'popupEnter');
  await page.clock.runFor(15_000);
  await settle(page);
  expect(await shownView(page), 'pointer on it').toBe('timeUp');
  await emit(page, 'popupLeave');
  await page.clock.runFor(1000);
  await expect.poll(() => shown(page)).toBeNull();
});

test('P-F19-01 P-F11-06 a short start ends without a window, a notification or a sound', async ({ page }) => {
  await start(page);
  await shortStartBox(page).click();
  await runBlock(page, '05:00');
  await expect(blockType(page)).toHaveText('Focus');
  await settle(page);
  expect(await opened(page)).not.toContain('timeUp');
  expect(await recorded(page)).toEqual({ notifications: [], sounds: 0 });
});

test('P-F19-01 in front there is no window and no notification, only the alert and the sound', async ({ page }) => {
  await start(page, { inFront: true });
  await runBlock(page);
  await expect(endAlert(page)).toContainText('Focus finished');
  await expect.poll(async () => (await recorded(page)).sounds).toBeGreaterThan(0);
  await settle(page);
  expect(await opened(page)).toEqual([]);
  expect(await notifications(page)).toBe(0);
});

test('P-F19-04 the notification is used when the small window cannot be shown', async ({ page }) => {
  await start(page, { openFails: true });
  await runBlock(page);
  await expect.poll(() => notifications(page)).toBe(1);
  expect((await recorded(page)).notifications[0]!.title).toBe('Focus finished');
  await expect(endAlert(page)).toContainText('Focus finished');
});

test("P-F19-05 with Time's up off there is only the alert in the app", async ({ page }) => {
  await start(page);
  await switchOff(page, 'Show a window when the time is up');
  await runBlock(page);
  await expect(endAlert(page)).toContainText('Focus finished');
  await settle(page);
  expect(await opened(page)).not.toContain('timeUp');
  expect(await notifications(page)).toBe(0);
  expect(await calls(page, 'volume.lower'), 'the sound is not part of the window').toBe(1);
});
