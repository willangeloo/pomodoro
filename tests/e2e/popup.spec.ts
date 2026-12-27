import { expect, test, type Page } from '@playwright/test';
import type { DeviceEvent, PopupContent } from '../../src/core/popup';
import { lowContrast } from './checks';
import { blockType, button, runCount, timeLeft } from './helpers';

// The page of the small window, fed with made-up content.

test.use({ viewport: { width: 340, height: 210 } });

declare global {
  interface Window {
    popupEvents: (DeviceEvent | 'gone')[];
  }
}

const content = (over: Partial<PopupContent> = {}): PopupContent => ({
  view: 'mini',
  theme: 'system',
  kind: 'focus',
  status: 'running',
  timeLeft: '12:34',
  run: 1,
  doneInRun: 0,
  plannedBlocks: 4,
  delayMinutes: 3,
  canDelay: true,
  canQuickBreak: true,
  alert: null,
  canStartNext: false,
  ...over,
});

const timeUp = (over: Partial<PopupContent> = {}): PopupContent =>
  content({
    view: 'timeUp',
    kind: 'shortBreak',
    status: 'idle',
    timeLeft: '05:00',
    doneInRun: 1,
    alert: { ended: 'focus', next: 'shortBreak', nextMs: 300_000 },
    canStartNext: true,
    canQuickBreak: false,
    ...over,
  });

const root = (page: Page) => page.getByTestId('popup');
const events = (page: Page) => page.evaluate(() => window.popupEvents);
const post = (page: Page, popup: PopupContent | null) =>
  page.evaluate((popup) => window.postMessage({ popup }, '*'), popup);

async function load(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.popupEvents = [];
    window.addEventListener('popup-event', (event) => window.popupEvents.push((event as CustomEvent).detail));
  });
  await page.goto('/popup.html');
}

async function show(page: Page, popup: PopupContent): Promise<void> {
  await load(page);
  await expect(async () => {
    await post(page, popup);
    await expect(root(page)).toHaveAttribute('data-view', popup.view, { timeout: 500 });
  }).toPass();
}

/** Events other than the pointer's, which clicking causes by itself. */
const actions = async (page: Page) => (await events(page)).filter((event) => !event.startsWith('popup'));

test('P-F17-01 the page shows nothing until it has content', async ({ page }) => {
  await load(page);
  await expect(root(page)).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
});

for (const view of ['mini', 'balloon'] as const) {
  test(`${view === 'mini' ? 'P-F17-01' : 'P-F18-04'} the ${view} view has block, time, run and four buttons`, async ({ page }) => {
    await show(page, content({ view }));
    await expect(page.getByRole('region', { name: 'Pomodoro', exact: true })).toBeVisible();
    await expect(blockType(page)).toHaveText('Focus');
    await expect(timeLeft(page)).toHaveText('12:34');
    await expect(runCount(page)).toHaveText('Run 1 · 0 / 4');
    await expect(page.getByRole('button')).toHaveText(['Pause', 'Delay +3 min', 'Quick break', 'Leap']);
    for (const name of ['Pause', 'Delay +3 min', 'Quick break', 'Leap']) await button(page, name).click();
    expect(await actions(page)).toEqual(['toggle', 'delay', 'quickBreak', 'leap']);
  });
}

test('P-F17-04 buttons that are not possible are disabled and report nothing', async ({ page }) => {
  await show(page, content({ status: 'idle', delayMinutes: 5, canDelay: false, canQuickBreak: false }));
  await expect(button(page, 'Start')).toBeVisible();
  for (const name of ['Delay +5 min', 'Quick break']) {
    await expect(button(page, name)).toHaveAttribute('aria-disabled', 'true');
    await button(page, name).click({ force: true });
  }
  expect(await actions(page)).toEqual([]);
  await post(page, content({ status: 'paused', timeLeft: '12:33' }));
  await expect(timeLeft(page)).toHaveText('12:33');
  await button(page, 'Resume').click();
  expect(await actions(page)).toEqual(['toggle']);
});

test('P-F17-02 the pointer entering and leaving is reported', async ({ page }) => {
  await show(page, content());
  await page.mouse.move(170, 105);
  await expect.poll(() => events(page)).toEqual(['popupEnter']);
  await page.mouse.move(-10, -10);
  await expect.poll(() => events(page)).toEqual(['popupEnter', 'popupLeave']);
});

test('P-F17-04 a double click acts once', async ({ page }) => {
  await show(page, content());
  await button(page, 'Leap').dblclick();
  expect(await actions(page)).toEqual(['leap']);
});

test("P-F19-01 Time's up names the ended and the next block", async ({ page }) => {
  await show(page, timeUp());
  await expect(root(page).getByText('Focus finished')).toBeVisible();
  await expect(root(page).getByText('Next: Short break (05:00)')).toBeVisible();
  await expect(page.getByRole('button')).toHaveText(['Start next', 'Delay +3 min', 'Close']);
  for (const name of ['Start next', 'Delay +3 min', 'Close']) await button(page, name).click();
  expect(await actions(page)).toEqual(['startNext', 'delay', 'close']);
});

test("P-F19-02 without something to start Time's up has no Start next", async ({ page }) => {
  await show(page, timeUp({ canStartNext: false, canDelay: false, status: 'running' }));
  await expect(button(page, 'Close')).toBeVisible();
  await expect(button(page, 'Start next')).toHaveCount(0);
  await expect(button(page, 'Delay +3 min')).toHaveAttribute('aria-disabled', 'true');
});

/** Posts to the page and measures how far below its place the panel is on each of the next frames. */
const slide = (page: Page, popup: PopupContent | null) =>
  page.evaluate(async (popup) => {
    const place = 6; // The margin around the panel.
    const positions: number[] = [];
    const observe = () => {
      const panel = document.querySelector('[data-testid=popup]');
      if (panel) positions.push(Math.round(panel.getBoundingClientRect().top) - place);
    };
    window.postMessage({ popup }, '*');
    const end = performance.now() + 350;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      observe();
    }
    return positions;
  }, popup);

/** Posts to the page and counts the animations running just after. */
const animationsAfter = (page: Page, popup: PopupContent | null) =>
  page.evaluate(async (popup) => {
    window.postMessage({ popup }, '*');
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    return document.getAnimations().length;
  }, popup);

test('P-F18-03 the window slides up and down, and says when it is gone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await load(page);
  await page.waitForLoadState('networkidle');
  expect(await animationsAfter(page, content({ view: 'balloon' }))).toBeGreaterThan(0);
  await expect(root(page)).toHaveAttribute('data-view', 'balloon');
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await animationsAfter(page, null)).toBeGreaterThan(0);
  await expect.poll(() => actions(page)).toEqual(['gone']);
  await expect(root(page)).toHaveCount(0);
});

test('P-F18-03 it moves step by step in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await load(page);
  await page.waitForLoadState('networkidle');
  const between = (positions: number[]) => positions.filter((p) => p > 5 && p < 195).length;
  const up = await slide(page, content({ view: 'balloon' }));
  expect(between(up)).toBeGreaterThan(1);
  expect(up.at(-1)).toBe(0);
  const down = await slide(page, null);
  expect(between(down)).toBeGreaterThan(1);
  expect(down[0]).toBeLessThan(100);
});

test('P-F19-01 a message that comes while the window goes away is always drawn', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await show(page, content());
  for (let ms = 190; ms <= 216; ms += 2) {
    await page.evaluate(
      async ([next, ms]) => {
        window.postMessage({ popup: null }, '*');
        await new Promise((resolve) => setTimeout(resolve, ms));
        window.postMessage({ popup: next }, '*');
        await new Promise((resolve) => setTimeout(resolve, 60));
      },
      [timeUp(), ms] as const,
    );
    await expect(root(page), `after ${ms} ms`).toHaveAttribute('data-view', 'timeUp');
  }
});

test('P-F18-06 with reduced motion it appears and disappears without sliding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(page);
  await page.waitForLoadState('networkidle');
  expect(await animationsAfter(page, content({ view: 'balloon' }))).toBe(0);
  await expect(root(page)).toBeVisible();
  expect(await animationsAfter(page, null)).toBe(0);
  await expect.poll(() => actions(page)).toEqual(['gone']);
  await expect(root(page)).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`N7 P-F17-01 P-F19-01 the small window follows the ${theme} theme with AA contrast`, async ({ page }) => {
    // The theme of the app wins over the one of the system.
    await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark', reducedMotion: 'reduce' });
    await show(page, content({ theme }));
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const popup of [
      content({ theme }),
      content({ theme, view: 'balloon', kind: 'longBreak', canDelay: false }),
      content({ theme, kind: 'shortBreak', status: 'paused' }),
      timeUp({ theme }),
    ]) {
      await post(page, popup);
      await expect(root(page)).toHaveAttribute('data-view', popup.view);
      expect(await lowContrast(page), `${popup.view}, ${popup.kind}`).toEqual([]);
    }
  });
}

test('P-F17-03 every view fits 340 x 210 with long texts', async ({ page }) => {
  const long = { run: 12, doneInRun: 19, plannedBlocks: 20, delayMinutes: 5, timeLeft: '180:00' };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await show(page, content(long));
  for (const popup of [
    content({ ...long, kind: 'longBreak', status: 'paused' }),
    content({ ...long, view: 'balloon', kind: 'quickBreak' }),
    timeUp({ ...long, alert: { ended: 'longBreak', next: 'shortStart', nextMs: 10_800_000 } }),
  ]) {
    await post(page, popup);
    await expect(root(page)).toHaveAttribute('data-view', popup.view);
    const over = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return [scrollWidth - innerWidth, scrollHeight - innerHeight];
    });
    expect(over, popup.view).toEqual([0, 0]);
    for (const part of await page.getByRole('button').all()) await expect(part).toBeInViewport({ ratio: 1 });
    const texts =
      popup.view === 'timeUp'
        ? [page.getByText('Long break finished'), page.getByText('Next: Short start (180:00)')]
        : [blockType(page), timeLeft(page), runCount(page)];
    for (const text of texts) await expect(text).toBeInViewport({ ratio: 1 });
  }
});
