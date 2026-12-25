import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addTask, backup, button, chooseImport, goto, importData, open, record, s, task, taskItem, timeLeft } from './helpers';

const tricky = 'Read, "then" write';
const data = backup({
  settings: { focusMinutes: 40 },
  tasks: [task('t1', tricky, { estimate: 3 })],
  activeTaskId: 't1',
  history: [record('r1', '2026-03-10T09:00:00', { taskId: 't1', taskName: tricky })],
});

async function download(page: Page, label: string): Promise<{ name: string; text: string }> {
  await goto(page, 'settings');
  const pending = page.waitForEvent('download');
  await button(page, label).click();
  const file = await pending;
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}

const csvLines = (text: string) => text.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
const header = 'start,end,planned_minutes,actual_minutes,task,status';

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F6-01 exports the history as CSV with a header and quoted fields', async ({ page }) => {
  await importData(page, data);
  const file = await download(page, s.settings.exportCsv);
  expect(file.name).toMatch(/\.csv$/);
  expect(csvLines(file.text)).toEqual([
    header,
    '2026-03-10 09:00:00,2026-03-10 09:25:00,25,25,"Read, ""then"" write",completed',
  ]);
});

test('P-F6-01 an empty history exports the header only', async ({ page }) => {
  const file = await download(page, s.settings.exportCsv);
  expect(csvLines(file.text)).toEqual([header]);
});

test('P-F6-02 exports a full backup as versioned JSON', async ({ page }) => {
  await importData(page, data);
  const file = await download(page, s.settings.exportBackup);
  expect(file.name).toMatch(/\.json$/);
  const parsed = JSON.parse(file.text);
  const source = JSON.parse(data);
  expect(parsed).toMatchObject({
    format: 'pomodoro-backup',
    version: 1,
    settings: source.settings,
    tasks: source.tasks,
    activeTaskId: 't1',
    history: source.history,
  });
});

test('P-F6-03 importing a backup restores everything after confirmation', async ({ page }) => {
  await addTask(page, 'Old task');
  await importData(page, data);
  await expect(timeLeft(page)).toHaveText('40:00');
  await page.reload();
  await expect(timeLeft(page)).toHaveText('40:00');
  await expect(taskItem(page, tricky)).toBeVisible();
  await expect(taskItem(page, 'Old task')).toHaveCount(0);
  await goto(page, 'history');
  await expect(page.getByTestId('history-list').getByRole('listitem')).toHaveCount(1);
});

test('P-F6-03 cancelling the confirmation changes nothing', async ({ page }) => {
  await addTask(page, 'Old task');
  await chooseImport(page, data);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(s.settings.importBody(1, 1));
  await dialog.getByRole('button', { name: s.settings.cancel }).click();
  await expect(dialog).toBeHidden();
  await expect(timeLeft(page)).toHaveText('25:00');
  await goto(page, 'tasks');
  await expect(taskItem(page, 'Old task')).toBeVisible();
  await expect(taskItem(page, tricky)).toHaveCount(0);
});

for (const [kind, contents, error] of [
  ['not JSON', 'nonsense {', s.settings.importErrors.notJson],
  ['not a backup', '{"hello": 1}', s.settings.importErrors.notBackup],
  ['of another version', JSON.stringify({ ...JSON.parse(data), version: 99 }), s.settings.importErrors.wrongVersion],
  ['damaged', JSON.stringify({ ...JSON.parse(data), tasks: 'none' }), s.settings.importErrors.invalidData],
] as const) {
  test(`P-F6-04 a file that is ${kind} is refused and data is unchanged`, async ({ page }) => {
    await addTask(page, 'Old task');
    await chooseImport(page, contents);
    await expect(page.getByRole('alert').filter({ hasText: error })).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.reload();
    await expect(timeLeft(page)).toHaveText('25:00');
    await expect(taskItem(page, 'Old task')).toBeVisible();
    await expect(page.getByTestId('open-tasks').getByRole('listitem')).toHaveCount(1);
  });
}
