import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addPreset,
  backup,
  button,
  chooseImport,
  completeFocus,
  currentPreset,
  dialog,
  endAlert,
  goto,
  importData,
  loadPreset,
  nav,
  open,
  openWith,
  PAGES,
  preset,
  presetItem,
  presetName,
  profile,
  profileFields,
  profileItems,
  record,
  runBlock,
  shortStartBox,
  stubAlerts,
  timeLeft,
} from './helpers';

const content = {
  profiles: [profile('deep', 'Deep', { focusMinutes: 50 })],
  presets: [preset('a', 'Alpha'), preset('b', 'Bravo', { profileId: 'deep' })],
  history: [
    record('r1', '2026-03-10T09:00:00', { taskId: 'a', taskName: 'Alpha' }),
    record('r2', '2026-03-11T09:00:00', { status: 'interrupted', actualMs: 60_000 }),
    record('r3', '2026-03-11T09:30:00', { kind: 'shortStart', actualMs: 300_000, plannedMs: 300_000 }),
  ],
};

test('N5 a full session makes no request outside the app', async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  context.on('request', (request) => urls.push(request.url()));
  page.on('websocket', (socket) => urls.push(socket.url()));
  await stubAlerts(page);
  await open(page);
  await importData(page, backup(content));
  await goto(page, 'Tasks');
  await addPreset(page, 'See https://example.com/x.png');
  await loadPreset(page, 'Alpha');
  await completeFocus(page);
  await goto(page, 'History');
  await goto(page, 'Settings');
  for (const label of ['Export history (CSV)', 'Export backup (JSON)']) {
    const pending = page.waitForEvent('download');
    await button(page, label).click();
    await pending;
  }
  await page.reload();
  await expect(timeLeft(page)).toBeVisible();

  const origin = new URL(baseURL!).origin;
  expect(urls.length).toBeGreaterThan(0);
  expect(urls.filter((url) => !url.startsWith(`${origin}/`) && !/^(blob|data):/.test(url))).toEqual([]);
});

/** Visible texts whose WCAG contrast against their background is too low. */
const lowContrast = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    // Painting the colour turns any CSS colour syntax into RGBA.
    const rgba = (color: string): number[] => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: number[], bottom: number[]) =>
      [0, 1, 2].map((i) => top[i]! * top[3]! + bottom[i]! * (1 - top[3]!)).concat(1);
    const background = (element: Element): number[] => {
      const layers: number[][] = [];
      for (let e: Element | null = element; e; e = e.parentElement) {
        const color = rgba(getComputedStyle(e).backgroundColor);
        if (color[3]! > 0) layers.push(color);
        if (color[3] === 1) break;
      }
      // With no opaque ancestor the browser's white canvas shows through.
      return layers.reverse().reduce((below, layer) => over(layer, below), [255, 255, 255, 1]);
    };
    const luminance = (color: number[]) => {
      const [r, g, b] = color.slice(0, 3).map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const failures: string[] = [];
    let checked = 0;
    for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
      const field = element instanceof HTMLInputElement || element instanceof HTMLSelectElement;
      const text = field
        ? element.value
        : [...element.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join('')
            .trim();
      const box = element.getBoundingClientRect();
      if (!text || element.tagName === 'OPTION') continue;
      if (element instanceof HTMLInputElement && ['radio', 'checkbox', 'file'].includes(element.type)) continue;
      if (!element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // Screen-reader-only text, and disabled controls (exempt in WCAG).
      if (box.width <= 1 || box.height <= 1 || element.closest(':disabled, [aria-disabled="true"]')) continue;
      // The label of a disabled control is exempt too.
      if (element.closest('label')?.querySelector(':disabled, [aria-disabled="true"]')) continue;
      checked++;
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const behind = background(element);
      const a = luminance(over(rgba(style.color), behind));
      const b = luminance(behind);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < (large ? 3 : 4.5)) failures.push(`"${text.slice(0, 40)}" ${ratio.toFixed(2)}`);
    }
    if (checked === 0) failures.push('no text found');
    return failures;
  });

async function checkContrast(page: Page, state: string): Promise<void> {
  for (const name of PAGES) {
    await goto(page, name);
    expect(await lowContrast(page), `${name}, ${state}`).toEqual([]);
  }
  await goto(page, 'Timer');
}

async function checkDialog(page: Page, opener: Locator, name: string): Promise<void> {
  await opener.click();
  await expect(dialog(page)).toBeVisible();
  expect(await lowContrast(page), name).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
}

for (const scheme of ['light', 'dark'] as const) {
  test(`N7 text contrast meets AA in the ${scheme} theme`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await openWith(page, { ...content, settings: { theme: scheme } });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' });
    await checkContrast(page, 'idle');
    await runBlock(page, '01:00');
    await checkContrast(page, 'focus running');
    await checkDialog(page, button(page, 'New run'), 'end block dialog');
    await button(page, 'Quick break').click();
    await checkContrast(page, 'quick break');
    await button(page, 'Leap').click();
    await page.clock.fastForward('24:00');
    await expect(endAlert(page)).toBeVisible();
    await checkContrast(page, 'break with alert');
    await button(page, 'Compact window').click();
    expect(await lowContrast(page), 'compact').toEqual([]);
    await button(page, 'Full window').click();
    await goto(page, 'Tasks');
    await checkDialog(page, button(page, 'Edit Alpha'), 'edit preset dialog');
    await checkDialog(page, button(page, 'Delete Alpha'), 'delete preset dialog');
    await goto(page, 'Settings');
    await checkDialog(page, button(page, 'Add profile'), 'add profile dialog');
    await checkDialog(page, button(page, 'Delete Deep'), 'delete profile dialog');
  });
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [width, height, deviceScaleFactor] of [
  [360, 640, 1],
  [768, 900, 1],
  [1920, 1080, 1],
  [1536, 864, 1.25],
  [1280, 720, 1.5],
] as const) {
  test.describe(`at ${width}px, scale ${deviceScaleFactor}`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor });

    test(`N7 no horizontal scroll at ${width}px, scale ${deviceScaleFactor}`, async ({ page }) => {
      test.slow();
      const long = 'm'.repeat(200);
      const wide = 'W'.repeat(40);
      await openWith(page, {
        profiles: [profile('w', wide)],
        activeProfileId: 'w',
        presets: [preset('a', long, { blocks: 20, profileId: 'w' })],
      });
      const checkDialog = async (opener: Locator, confirm: string) => {
        await opener.click();
        await expect(dialog(page).getByRole('button', { name: confirm, exact: true })).toBeVisible();
        await dialog(page).getByRole('button', { name: confirm, exact: true }).scrollIntoViewIfNeeded();
        await expect(dialog(page).getByRole('button', { name: confirm, exact: true })).toBeInViewport();
        expect(await overflow(page), `dialog ${confirm}`).toBeLessThanOrEqual(0);
        await page.keyboard.press('Escape');
        await expect(dialog(page)).toBeHidden();
      };
      await loadPreset(page, long);
      await expect(currentPreset(page)).toHaveText(long);
      expect(await overflow(page), 'timer').toBeLessThanOrEqual(0);
      await runBlock(page, '01:00');
      await checkDialog(button(page, 'New run'), 'End block');
      await page.clock.fastForward('24:00');
      for (const name of PAGES) {
        await goto(page, name);
        await expect(endAlert(page)).toBeVisible();
        expect(await overflow(page), name).toBeLessThanOrEqual(0);
      }
      await goto(page, 'Tasks');
      await checkDialog(button(page, `Edit ${long}`), 'Save');
      await checkDialog(button(page, `Delete ${long}`), 'Delete preset');
      await goto(page, 'Settings');
      await checkDialog(button(page, 'Add profile'), 'Save');
      await checkDialog(button(page, `Edit ${wide}`), 'Save');
      await checkDialog(button(page, `Delete ${wide}`), 'Delete profile');
    });
  });
}

/** Presses Tab until the element has focus, then checks the focus can be seen. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const focused = () => target.evaluate((element) => element === document.activeElement);
  for (let presses = 0; presses < 80 && !(await focused()); presses++) await page.keyboard.press('Tab');
  await expect(target).toBeFocused();
  const visible = await target.evaluate((element) => {
    const style = getComputedStyle(element);
    return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none';
  });
  expect(visible, 'focus is visible').toBe(true);
}

async function press(page: Page, target: Locator): Promise<void> {
  await tabTo(page, target);
  await page.keyboard.press('Enter');
}
const tabButton = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

test('N7 the Timer page works with the keyboard only', async ({ page }) => {
  await openWith(page, content);
  await loadPreset(page, 'Alpha');
  await press(page, shortStartBox(page));
  await expect(shortStartBox(page)).toBeChecked();
  const select = page.getByRole('combobox', { name: 'Profile' });
  await tabTo(page, select);
  await page.keyboard.press('ArrowDown');
  await expect(select.locator('option:checked')).toHaveText('Deep');
  await press(page, button(page, 'Start'));
  await expect(button(page, 'Pause')).toBeVisible();
  await press(page, button(page, 'Delay +3 min'));
  await expect(timeLeft(page)).toHaveText('08:00');
  await press(page, button(page, 'Leap'));
  await press(page, button(page, 'Quick break'));
  await expect(timeLeft(page)).toHaveText('03:00');
  await press(page, button(page, 'Reset'));
  await press(page, button(page, 'New run'));
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await press(page, button(page, 'New run'));
  await press(page, dialog(page).getByRole('button', { name: 'End block' }));
  await press(page, button(page, 'No preset'));
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await press(page, button(page, 'Compact window'));
  await press(page, button(page, 'Full window'));
  await expect(nav(page)).toBeVisible();
});

test('N7 presets can be added, edited, moved, loaded and deleted with the keyboard only', async ({ page }) => {
  await open(page);
  await press(page, tabButton(page, 'Tasks'));
  await tabTo(page, presetName(page));
  for (const name of ['Alpha', 'Bravo']) {
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await expect(presetItem(page, name)).toBeVisible();
  }
  await press(page, button(page, 'Move Bravo up'));
  await expect(page.getByTestId('presets').getByRole('listitem').first()).toContainText('Bravo');
  await press(page, button(page, 'Edit Alpha'));
  await tabTo(page, presetName(dialog(page)));
  await page.keyboard.press('End');
  await page.keyboard.type(' two');
  await page.keyboard.press('Enter');
  await expect(presetItem(page, 'Alpha two')).toBeVisible();
  await press(page, button(page, 'Delete Bravo'));
  await press(page, dialog(page).getByRole('button', { name: 'Delete preset' }));
  await expect(presetItem(page, 'Bravo')).toHaveCount(0);
  await press(page, button(page, 'Load Alpha two'));
  await expect(currentPreset(page)).toHaveText('Alpha two');
});

test('N7 profiles, settings, history filter and import work with the keyboard only', async ({ page }) => {
  await openWith(page, content);
  await press(page, tabButton(page, 'Settings'));
  await press(page, button(page, 'Add profile'));
  await tabTo(page, profileFields(page).name);
  await page.keyboard.type('Keys');
  await page.keyboard.press('Enter');
  await expect(profileItems(page)).toHaveCount(3);
  await press(page, button(page, 'Delete Keys'));
  await press(page, dialog(page).getByRole('button', { name: 'Delete profile' }));
  await expect(profileItems(page)).toHaveCount(2);
  const delay = page.getByRole('combobox', { name: 'Delay', exact: true });
  await tabTo(page, delay);
  await page.keyboard.press('ArrowDown');
  await expect(delay.locator('option:checked')).toHaveText('4 minutes');
  await press(page, page.getByRole('switch', { name: 'Mute sound' }));
  await expect(page.getByRole('switch', { name: 'Mute sound' })).toHaveAttribute('aria-checked', 'true');
  await tabTo(page, page.getByRole('radio', { name: 'Follow system' }));
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const picker = page.waitForEvent('filechooser');
  await press(page, button(page, 'Import backup'));
  await picker;

  await press(page, tabButton(page, 'History'));
  const filter = page.getByRole('combobox', { name: 'Show' });
  await tabTo(page, filter);
  await page.keyboard.press('ArrowDown');
  await expect(filter.locator('option:checked')).toHaveText('No preset');
});

test('N7 replacing data asks for confirmation and Escape refuses it', async ({ page }) => {
  await open(page);
  await goto(page, 'Tasks');
  await addPreset(page, 'Keep me');
  await chooseImport(page, backup(content));
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Keep me')).toBeVisible();
});
