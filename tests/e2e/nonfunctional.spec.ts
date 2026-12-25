import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addTask,
  backup,
  button,
  chooseImport,
  completeFocus,
  currentTask,
  goto,
  importData,
  nameField,
  open,
  record,
  runBlock,
  s,
  stubAlerts,
  task,
  taskItem,
  timeLeft,
} from './helpers';

const data = backup({
  tasks: [task('t1', 'Alpha', { estimate: 4 }), task('t2', 'Bravo', { done: true })],
  activeTaskId: 't1',
  history: [
    record('r1', '2026-03-10T09:00:00', { taskId: 't1', taskName: 'Alpha' }),
    record('r2', '2026-03-11T09:00:00', { status: 'interrupted', actualMs: 60_000 }),
  ],
});

test('N5 a full session makes no request outside the app', async ({ page, context, baseURL }) => {
  const urls: string[] = [];
  context.on('request', (request) => urls.push(request.url()));
  page.on('websocket', (socket) => urls.push(socket.url()));
  await stubAlerts(page);
  await open(page);
  await importData(page, data);
  await goto(page, 'tasks');
  await addTask(page, 'See https://example.com/x.png');
  await completeFocus(page);
  await goto(page, 'history');
  await goto(page, 'settings');
  for (const label of [s.settings.exportCsv, s.settings.exportBackup]) {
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

for (const scheme of ['light', 'dark'] as const) {
  test(`N7 text contrast meets AA in the ${scheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page);
    await importData(page, backup({ ...JSON.parse(data), settings: { theme: scheme } }));
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' });
    const checkSections = async () => {
      for (const section of ['tasks', 'history', 'settings'] as const) {
        await goto(page, section);
        expect(await lowContrast(page), section).toEqual([]);
      }
    };
    await checkSections();
    await runBlock(page);
    await expect(page.getByTestId('block-type')).toHaveText(s.block.shortBreak);
    await checkSections();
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
      const long = 'm'.repeat(200);
      await open(page);
      await addTask(page, long, 20);
      await button(page, s.tasks.activate(long)).click();
      await expect(currentTask(page)).toContainText(long);
      expect(await overflow(page), 'tasks').toBeLessThanOrEqual(0);
      await expect(button(page, s.tasks.remove(long))).toBeInViewport();
      await completeFocus(page);
      await goto(page, 'history');
      expect(await overflow(page), 'history').toBeLessThanOrEqual(0);
      await goto(page, 'settings');
      expect(await overflow(page), 'settings').toBeLessThanOrEqual(0);
      await goto(page, 'tasks');
      await button(page, s.tasks.remove(long)).click();
      await expect(page.getByRole('dialog').getByRole('button', { name: s.tasks.deleteConfirm })).toBeInViewport();
      expect(await overflow(page), 'dialog').toBeLessThanOrEqual(0);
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

test('N7 a task can be added, used and deleted with the keyboard only', async ({ page }) => {
  await open(page);
  await tabTo(page, nameField(page));
  await page.keyboard.type('Alpha task');
  await page.keyboard.press('Enter');
  await expect(taskItem(page, 'Alpha task')).toBeVisible();

  await tabTo(page, button(page, s.tasks.activate('Alpha task')));
  await page.keyboard.press('Enter');
  await expect(currentTask(page)).toHaveText(s.timer.workingOn('Alpha task'));

  await tabTo(page, button(page, s.timer.start));
  await page.keyboard.press('Enter');
  await expect(button(page, s.timer.pause)).toBeVisible();

  const dialog = page.getByRole('dialog');
  await tabTo(page, button(page, s.tasks.remove('Alpha task')));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(taskItem(page, 'Alpha task')).toBeVisible();

  await tabTo(page, button(page, s.tasks.remove('Alpha task')));
  await page.keyboard.press('Enter');
  await tabTo(page, dialog.getByRole('button', { name: s.tasks.deleteConfirm }));
  await page.keyboard.press('Enter');
  await expect(taskItem(page, 'Alpha task')).toHaveCount(0);

  const nav = page.getByRole('navigation', { name: s.nav.label });
  await tabTo(page, nav.getByRole('button', { name: s.nav.settings }));
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('switch', { name: s.settings.muted }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('switch', { name: s.settings.muted })).toHaveAttribute('aria-checked', 'true');
});

test('N7 editing, reordering, settings, history filter, import and compact work with the keyboard only', async ({ page }) => {
  await open(page);
  const press = async (target: Locator) => {
    await tabTo(page, target);
    await page.keyboard.press('Enter');
  };
  const nav = page.getByRole('navigation', { name: s.nav.label });
  await tabTo(page, nameField(page));
  for (const name of ['Alpha', 'Bravo']) {
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  }
  await press(button(page, s.tasks.moveUp('Bravo')));
  await expect(page.getByTestId('open-tasks').getByRole('listitem').first()).toContainText('Bravo');
  await press(button(page, s.tasks.edit('Alpha')));
  await page.keyboard.press('End');
  await page.keyboard.type(' two');
  await page.keyboard.press('Enter');
  await expect(taskItem(page, 'Alpha two')).toBeVisible();
  await press(button(page, s.tasks.markDone('Alpha two')));
  await press(page.locator('summary'));
  await press(button(page, s.tasks.markNotDone('Alpha two')));
  await expect(taskItem(page, 'Alpha two')).toBeVisible();

  await press(nav.getByRole('button', { name: s.nav.settings }));
  await tabTo(page, page.getByLabel(s.settings.focusMinutes));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(timeLeft(page)).toHaveText('26:00');
  await tabTo(page, page.getByRole('radio', { name: s.settings.themes.system }));
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const picker = page.waitForEvent('filechooser');
  await press(button(page, s.settings.importBackup));
  await picker;

  await press(nav.getByRole('button', { name: s.nav.history }));
  const filter = page.getByRole('combobox', { name: s.history.filter });
  await tabTo(page, filter);
  await page.keyboard.press('ArrowDown');
  await expect(filter).toHaveValue('none');
  await press(button(page, s.timer.compact));
  await press(button(page, s.timer.exitCompact));
  await expect(nav).toBeVisible();
});

test('N7 replacing data asks for confirmation and Escape refuses it', async ({ page }) => {
  await open(page);
  await addTask(page, 'Keep me');
  await chooseImport(page, data);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await goto(page, 'tasks');
  await expect(taskItem(page, 'Keep me')).toBeVisible();
});
