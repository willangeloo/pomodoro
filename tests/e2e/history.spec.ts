import { expect, test, type Page } from '@playwright/test';
import { backup, button, goto, importData, MIN, open, preset, record, runBlock } from './helpers';

// NOW is Wednesday 2026-03-11; the week began on Monday the 9th.
const data = backup({
  presets: [preset('t1', 'Alpha'), preset('t2', 'Bravo')],
  history: [
    record('before-week', '2026-03-08T10:00:00'),
    record('mon', '2026-03-09T09:00:00', { taskId: 't1', taskName: 'Alpha' }),
    record('tue', '2026-03-10T09:00:00', { taskId: 't2', taskName: 'Bravo' }),
    record('wed-1', '2026-03-11T08:00:00', { taskId: 't1', taskName: 'Alpha' }),
    record('wed-2', '2026-03-11T08:30:00'),
    record('wed-cut', '2026-03-11T09:00:00', { status: 'interrupted', actualMs: 10 * MIN }),
  ],
});

const rows = (page: Page) => page.getByTestId('history-list').getByRole('listitem');

async function openHistory(page: Page, contents?: string): Promise<void> {
  await open(page);
  if (contents) await importData(page, contents);
  await goto(page, 'History');
}

test('P-F4-03 today shows completed blocks and focused minutes only', async ({ page }) => {
  await openHistory(page);
  await expect(page.getByTestId('today-blocks')).toHaveText('0');
  await expect(page.getByTestId('today-minutes')).toHaveText('0');
  await runBlock(page);
  await expect(page.getByTestId('today-blocks')).toHaveText('1');
  await expect(page.getByTestId('today-minutes')).toHaveText('25');
  await goto(page, 'Timer');
  await button(page, 'Leap').click(); // leaves the break; the next focus block runs
  await page.clock.fastForward('10:00');
  await button(page, 'Reset').click(); // interrupted
  await goto(page, 'History');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId('today-blocks')).toHaveText('1');
  await expect(page.getByTestId('today-minutes')).toHaveText('25');
});

test('P-F4-04 this week lists Monday to Sunday and a total', async ({ page }) => {
  await openHistory(page, data);
  const table = page.getByRole('table', { name: 'This week' });
  const bodyRows = table.getByRole('row').filter({ hasNot: page.getByRole('columnheader', { name: 'Focused minutes' }) });
  await expect(bodyRows).toHaveCount(8);
  const expected = [
    ['1', '25'],
    ['1', '25'],
    ['2', '50'],
    ['0', '0'],
    ['0', '0'],
    ['0', '0'],
    ['0', '0'],
    ['4', '100'],
  ];
  for (const [index, [blocks, minutes]] of expected.entries()) {
    // The first cell of a row is the day; it may be a header cell.
    const cells = bodyRows.nth(index).locator('th, td');
    await expect(cells.nth(1)).toHaveText(blocks!);
    await expect(cells.nth(2)).toHaveText(minutes!);
  }
  await expect(bodyRows.last()).toContainText('Total');
});

test('P-F4-05 the chart has a bar for each of the last 7 days, zeros included', async ({ page }) => {
  await openHistory(page, data);
  const bars = page.getByTestId('chart').getByTestId('bar');
  await expect(bars).toHaveCount(7);
  // Thursday the 5th to Wednesday the 11th.
  const minutes = ['0', '0', '0', '25', '25', '25', '50'];
  for (const [index, value] of minutes.entries()) {
    await expect(bars.nth(index)).toHaveAttribute('data-minutes', value);
  }
});

test('P-F4-05 an empty history still has 7 bars', async ({ page }) => {
  await openHistory(page);
  const bars = page.getByTestId('chart').getByTestId('bar');
  await expect(bars).toHaveCount(7);
  for (let index = 0; index < 7; index++) await expect(bars.nth(index)).toHaveAttribute('data-minutes', '0');
});

test('P-F4-07 lists the most recent first and filters by preset', async ({ page }) => {
  await openHistory(page, data);
  await expect(rows(page)).toHaveCount(6);
  await expect(rows(page).first()).toContainText('Interrupted');
  await expect(rows(page).nth(2)).toContainText('Alpha');
  await expect(rows(page).nth(3)).toContainText('Bravo');

  const filter = page.getByRole('combobox', { name: 'Show' });
  await filter.selectOption({ label: 'Alpha' });
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page)).toContainText(['Alpha', 'Alpha']);
  await filter.selectOption({ label: 'No preset' });
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText('No preset');
  await filter.selectOption({ label: 'All focus blocks' });
  await expect(rows(page)).toHaveCount(6);
});

test('P-F4-07 an empty history says so', async ({ page }) => {
  await openHistory(page);
  await expect(page.getByText('No focus blocks here yet.')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});
