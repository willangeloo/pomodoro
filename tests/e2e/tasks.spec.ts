import { expect, test } from '@playwright/test';
import {
  addTask,
  button,
  completeFocus,
  currentTask,
  estimateField,
  goto,
  nameField,
  open,
  runBlock,
  s,
  taskItem,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await open(page);
});

test('P-F2-01 adds tasks with a 1 to 200 character name and optional estimate', async ({ page }) => {
  await addTask(page, 'x');
  await addTask(page, 'y'.repeat(200), 20);
  await expect(taskItem(page, 'y'.repeat(200)).getByTestId('progress')).toHaveText(s.tasks.progress(0, 20));
  await expect(page.getByTestId('open-tasks').getByRole('listitem')).toHaveCount(2);
});

test('P-F2-01 refuses a blank or too long name and an estimate out of range', async ({ page }) => {
  for (const [name, estimate, message] of [
    ['   ', '', s.tasks.errors.nameEmpty],
    ['z'.repeat(201), '', s.tasks.errors.nameTooLong],
    ['Report', '21', s.tasks.errors.estimateOutOfRange],
    ['Report', '0', s.tasks.errors.estimateOutOfRange],
  ] as const) {
    await nameField(page).fill(name);
    await estimateField(page).fill(estimate);
    await button(page, s.tasks.add).click();
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(page.getByTestId('open-tasks').getByRole('listitem')).toHaveCount(0);
  }
});

test('P-F2-02 edits, reorders and deletes tasks', async ({ page }) => {
  await addTask(page, 'Alpha');
  await addTask(page, 'Bravo');
  const items = page.getByTestId('open-tasks').getByRole('listitem');

  await button(page, s.tasks.moveDown('Alpha')).click();
  await expect(items).toContainText(['Bravo', 'Alpha']);
  await button(page, s.tasks.moveUp('Alpha')).click();
  await expect(items).toContainText(['Alpha', 'Bravo']);

  await button(page, s.tasks.edit('Alpha')).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(s.tasks.name).fill('Charlie');
  await dialog.getByLabel(s.tasks.estimate).fill('3');
  await dialog.getByRole('button', { name: s.tasks.save }).click();
  await expect(dialog).toBeHidden();
  await expect(taskItem(page, 'Charlie').getByTestId('progress')).toHaveText(s.tasks.progress(0, 3));

  await button(page, s.tasks.remove('Charlie')).click();
  await expect(dialog).toContainText(s.tasks.deleteBody('Charlie'));
  await dialog.getByRole('button', { name: s.tasks.deleteConfirm }).click();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText(['Bravo']);
});

test('P-F2-02 cancelling keeps the task and a blank new name is refused', async ({ page }) => {
  await addTask(page, 'Alpha', 2);
  const dialog = page.getByRole('dialog');
  await button(page, s.tasks.remove('Alpha')).click();
  await dialog.getByRole('button', { name: s.tasks.cancel }).click();
  await expect(taskItem(page, 'Alpha')).toBeVisible();

  await button(page, s.tasks.edit('Alpha')).click();
  await dialog.getByLabel(s.tasks.name).fill('');
  await dialog.getByRole('button', { name: s.tasks.save }).click();
  await expect(dialog.getByRole('alert')).toHaveText(s.tasks.errors.nameEmpty);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(taskItem(page, 'Alpha')).toBeVisible();
});

test('P-F2-03 completed focus blocks are added to the active task only', async ({ page }) => {
  await addTask(page, 'Alpha', 4);
  await addTask(page, 'Bravo', 4);
  await expect(currentTask(page)).toHaveText(s.timer.noTask);
  await button(page, s.tasks.activate('Alpha')).click();
  await expect(currentTask(page)).toHaveText(s.timer.workingOn('Alpha'));
  await completeFocus(page);
  await completeFocus(page);
  const progress = taskItem(page, 'Alpha').getByTestId('progress');
  await expect(progress).toHaveText('2 / 4');

  // An interrupted block and a break add nothing.
  await runBlock(page, '10:00');
  await button(page, s.timer.skip).click();
  await runBlock(page, '05:00');
  await expect(progress).toHaveText('2 / 4');
  await expect(taskItem(page, 'Bravo').getByTestId('progress')).toHaveText('0 / 4');
});

test('P-F2-04 marks a task done and undoes it', async ({ page }) => {
  await addTask(page, 'Alpha');
  await button(page, s.tasks.activate('Alpha')).click();
  await button(page, s.tasks.markDone('Alpha')).click();
  await expect(currentTask(page)).toHaveText(s.timer.noTask);
  await expect(taskItem(page, 'Alpha')).toHaveCount(0);
  const done = taskItem(page, 'Alpha', 'done-tasks');
  await expect(done).toBeHidden();
  await page.getByText(s.tasks.doneHeading(1)).click();
  await expect(done).toBeVisible();
  await done.getByRole('button', { name: s.tasks.markNotDone('Alpha') }).click();
  await expect(taskItem(page, 'Alpha')).toBeVisible();
});

test('P-F2-05 deleting a task keeps its blocks in the history with its name', async ({ page }) => {
  await addTask(page, 'Alpha');
  await button(page, s.tasks.activate('Alpha')).click();
  await completeFocus(page);
  await button(page, s.tasks.remove('Alpha')).click();
  await page.getByRole('dialog').getByRole('button', { name: s.tasks.deleteConfirm }).click();
  await expect(currentTask(page)).toHaveText(s.timer.noTask);
  await goto(page, 'history');
  const rows = page.getByTestId('history-list').getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Alpha');
  await expect(page.getByTestId('today-blocks')).toHaveText('1');
});

test('P-F2-06 Unicode names display and survive a reload', async ({ page }) => {
  const names = ['Revisão do orçamento é ñ', '🍅 Tomatoes 👩‍💻', '日本語 <b>not bold</b> & "quotes"'];
  for (const name of names) await addTask(page, name);
  await button(page, s.tasks.activate(names[1]!)).click();
  await page.reload();
  await expect(currentTask(page)).toHaveText(s.timer.workingOn(names[1]!));
  for (const name of names) await expect(taskItem(page, name)).toBeVisible();
});
