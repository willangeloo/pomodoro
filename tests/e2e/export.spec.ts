import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
  addPreset,
  backup,
  button,
  chooseImport,
  currentPreset,
  dialog,
  goto,
  importData,
  MIN,
  open,
  preset,
  presetItem,
  presetItems,
  profile,
  record,
  runBlock,
  runCount,
  run,
  timeLeft,
} from './helpers';

const tricky = 'Read, "then" write';
const data = backup({
  settings: { delayMinutes: 5 },
  profiles: [profile('deep', 'Deep', { focusMinutes: 40 })],
  activeProfileId: 'deep',
  presets: [preset('a', tricky, { blocks: 3, profileId: 'deep' })],
  loadedPresetId: 'a',
  history: [
    record('r1', '2026-03-10T09:00:00', { taskId: 'a', taskName: tricky }),
    record('r2', '2026-03-10T10:00:00', { kind: 'shortStart', plannedMs: 5 * MIN, actualMs: 5 * MIN }),
  ],
});

// A backup made by version 1.0.0.
const { kind, ...oldRecord } = record('r1', '2026-03-10T09:00:00', { taskId: 't1', taskName: 'Alpha' });
void kind; // Version 1 had none.
const oldBackup = JSON.stringify({
  format: 'pomodoro-backup',
  version: 1,
  exportedAt: '2026-03-10T12:00:00.000Z',
  settings: {
    focusMinutes: 45,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoStart: false,
    muted: false,
    theme: 'system',
  },
  tasks: [{ id: 't1', name: 'Alpha', estimate: 2, done: true }],
  activeTaskId: 't1',
  history: [oldRecord],
});

async function download(page: Page, label: string): Promise<{ name: string; text: string }> {
  await goto(page, 'Settings');
  const pending = page.waitForEvent('download');
  await button(page, label).click();
  const file = await pending;
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}

const csvLines = (text: string) => text.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
const header = 'start,end,planned_minutes,actual_minutes,task,status,kind';

async function oldPreset(page: Page): Promise<void> {
  await goto(page, 'Tasks');
  await addPreset(page, 'Old preset');
}

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F6-01 P-F15-04 exports the history as CSV with quoted fields and a last column kind', async ({ page }) => {
  await importData(page, data);
  const file = await download(page, 'Export history (CSV)');
  expect(file.name).toMatch(/\.csv$/);
  expect(csvLines(file.text)).toEqual([
    header,
    '2026-03-10 09:00:00,2026-03-10 09:25:00,25,25,"Read, ""then"" write",completed,focus',
    '2026-03-10 10:00:00,2026-03-10 10:05:00,5,5,,completed,short_start',
  ]);
});

test('P-F6-01 P-F15-04 an empty history exports the header only', async ({ page }) => {
  const file = await download(page, 'Export history (CSV)');
  expect(csvLines(file.text)).toEqual([header]);
});

test('P-F6-02 P-F15-03 exports a full version 2 backup', async ({ page }) => {
  await importData(page, data);
  const file = await download(page, 'Export backup (JSON)');
  expect(file.name).toMatch(/\.json$/);
  const source = JSON.parse(data);
  delete source.exportedAt;
  expect(JSON.parse(file.text)).toMatchObject(source);
});

test('P-F6-03 P-F15-03 importing a backup restores everything on a fresh start', async ({ page }) => {
  await oldPreset(page);
  await runBlock(page, '10:00');
  await chooseImport(page, data);
  await expect(dialog(page)).toContainText(/in progress/i);
  await dialog(page).getByRole('button', { name: 'Replace my data' }).click();
  await expect(timeLeft(page)).toHaveText('40:00');
  await expect(button(page, 'Start')).toBeVisible();
  await expect(runCount(page)).toHaveText(run(1, 0, 3));
  await page.reload();
  await expect(currentPreset(page)).toHaveText(tricky);
  await expect(timeLeft(page)).toHaveText('40:00');
  await goto(page, 'Tasks');
  await expect(presetItems(page)).toHaveCount(1);
  await goto(page, 'History');
  // The block that was in progress is discarded.
  await expect(page.getByTestId('history-list').getByRole('listitem')).toHaveCount(2);
});

test('P-F15-03 a version 1 backup is converted on import', async ({ page }) => {
  await importData(page, oldBackup);
  await expect(timeLeft(page)).toHaveText('45:00');
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Alpha')).toContainText('2 blocks · Standard');
  await expect(presetItem(page, 'Alpha')).toContainText('Loaded');
  await goto(page, 'History');
  await expect(page.getByTestId('history-list').getByRole('listitem')).toHaveCount(1);
});

test('P-F6-03 cancelling the confirmation changes nothing', async ({ page }) => {
  await oldPreset(page);
  await chooseImport(page, data);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(timeLeft(page)).toHaveText('25:00');
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Old preset')).toBeVisible();
  await expect(presetItem(page, tricky)).toHaveCount(0);
});

for (const [kind, contents, error] of [
  ['not JSON', 'nonsense {', 'This file is not valid JSON.'],
  ['not a backup', '{"hello": 1}', 'This file is not a Pomodoro backup.'],
  ['of another version', JSON.stringify({ ...JSON.parse(data), version: 99 }), 'different version'],
  ['damaged', JSON.stringify({ ...JSON.parse(data), presets: 'none' }), 'damaged or incomplete'],
] as const) {
  test(`P-F6-04 a file that is ${kind} is refused and data is unchanged`, async ({ page }) => {
    await oldPreset(page);
    await chooseImport(page, contents);
    await expect(page.getByRole('alert').filter({ hasText: error })).toBeVisible();
    await expect(dialog(page)).toBeHidden();
    await page.reload();
    await expect(timeLeft(page)).toHaveText('25:00');
    await goto(page, 'Tasks');
    await expect(presetItems(page)).toHaveCount(1);
  });
}
