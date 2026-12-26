import { expect, test } from '@playwright/test';
import {
  addPreset,
  blockType,
  button,
  completeFocus,
  currentPreset,
  dialog,
  goto,
  loadPreset,
  nav,
  open,
  openWith,
  preset,
  presetBlocks,
  presetItem,
  presetItems,
  presetName,
  profile,
  profileSelect,
  run,
  runBlock,
  runCount,
  timeLeft,
} from './helpers';

const deep = profile('deep', 'Deep', { focusMinutes: 50 });
const two = {
  profiles: [deep],
  presets: [preset('a', 'Alpha', { blocks: 2, profileId: 'deep' }), preset('b', 'Bravo', { blocks: 6 })],
};
const historyRows = '[data-testid="history-list"] > *';

test('P-F10-01 a preset has 4 blocks and Standard by default; names keep Unicode', async ({ page }) => {
  await open(page);
  await goto(page, 'Tasks');
  await expect(presetBlocks(page)).toHaveValue('4');
  await expect(profileSelect(page).locator('option:checked')).toHaveText('Standard');
  const names = ['x', 'y'.repeat(200), 'Revisão é ñ 🍅 <b>not bold</b> & "quotes"'];
  for (const name of names) await addPreset(page, name);
  await addPreset(page, 'One', 1);
  await addPreset(page, 'Twenty', 20);
  await expect(presetItem(page, 'One')).toContainText('1 block · Standard');
  await expect(presetItem(page, 'Twenty')).toContainText('20 blocks · Standard');
  await page.reload();
  await goto(page, 'Tasks');
  await expect(presetItems(page)).toHaveCount(5);
  for (const name of names) await expect(presetItem(page, name)).toBeVisible();
});

test('P-F10-01 a blank or too long name and blocks out of range are refused', async ({ page }) => {
  await open(page);
  await goto(page, 'Tasks');
  for (const [name, blocks] of [
    ['   ', '4'],
    ['z'.repeat(201), '4'],
    ['Report', '0'],
    ['Report', '21'],
    ['Report', '2.5'],
  ] as const) {
    await page.reload();
    await goto(page, 'Tasks');
    await presetName(page).fill(name);
    await presetBlocks(page).fill(blocks);
    await button(page, 'Add preset').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(presetItems(page)).toHaveCount(0);
  }
});

test('P-F10-02 presets can be edited, reordered and deleted; there is no "done"', async ({ page }) => {
  await openWith(page, two);
  await goto(page, 'Tasks');
  await button(page, 'Move Alpha down').click();
  await expect(presetItems(page)).toContainText(['Bravo', 'Alpha']);
  await button(page, 'Move Alpha up').click();
  await expect(presetItems(page)).toContainText(['Alpha', 'Bravo']);

  await button(page, 'Edit Alpha').click();
  await expect(dialog(page).getByRole('heading', { name: 'Edit preset' })).toBeVisible();
  await presetName(dialog(page)).fill('Charlie');
  await presetBlocks(dialog(page)).fill('3');
  await dialog(page).getByRole('combobox', { name: 'Profile' }).selectOption({ label: 'Standard' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(presetItem(page, 'Charlie')).toContainText('3 blocks · Standard');

  await button(page, 'Delete Charlie').click();
  await expect(dialog(page).getByRole('heading', { name: 'Delete this preset?' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Delete preset' }).click();
  await expect(presetItems(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: /done/i })).toHaveCount(0);
  await expect(page.getByText(/^Done \(/)).toHaveCount(0);
});

test('P-F10-02 cancelling a delete keeps the preset and a blank new name is refused', async ({ page }) => {
  await openWith(page, two);
  await goto(page, 'Tasks');
  await button(page, 'Delete Alpha').click();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await button(page, 'Edit Alpha').click();
  await presetName(dialog(page)).fill('');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(presetItems(page)).toContainText(['Alpha', 'Bravo']);
});

test('P-F10-03 loading a preset opens the Timer page on a fresh start with it', async ({ page }) => {
  await openWith(page, two);
  await completeFocus(page);
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
  await loadPreset(page, 'Alpha');
  await expect(dialog(page)).toBeHidden();
  await expect(nav(page).getByRole('button', { name: 'Timer' })).toHaveAttribute('aria-current', 'page');
  await expect(currentPreset(page)).toHaveText('Alpha');
  await expect(profileSelect(page).locator('option:checked')).toHaveText('Deep');
  await expect(timeLeft(page)).toHaveText('50:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 2));
  await expect(button(page, 'Start')).toBeVisible();
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Alpha')).toContainText('Loaded');
  await expect(presetItem(page, 'Bravo')).not.toContainText('Loaded');
});

test('P-F10-04 loading during a block asks first; Cancel keeps it, End block saves it', async ({ page }) => {
  await openWith(page, two);
  await loadPreset(page, 'Bravo');
  await runBlock(page, '10:00');
  await loadPreset(page, 'Alpha');
  await expect(dialog(page).getByRole('heading', { name: 'End the current block?' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await goto(page, 'Timer');
  await expect(currentPreset(page)).toHaveText('Bravo');
  await expect(timeLeft(page)).toHaveText('15:00');
  await expect(button(page, 'Pause')).toBeVisible();

  await loadPreset(page, 'Alpha');
  await dialog(page).getByRole('button', { name: 'End block' }).click();
  await expect(currentPreset(page)).toHaveText('Alpha');
  await expect(timeLeft(page)).toHaveText('50:00');
  await goto(page, 'History');
  await expect(page.locator(historyRows)).toHaveCount(1);
  await expect(page.locator(historyRows)).toContainText('Bravo');
  await expect(page.locator(historyRows)).toContainText('Interrupted');
});

test('P-F10-04 removing the preset while a focus block waits behind a quick break asks too', async ({ page }) => {
  await openWith(page, two);
  await loadPreset(page, 'Bravo');
  await runBlock(page, '10:00');
  await button(page, 'Quick break').click();
  await button(page, 'No preset').click();
  await expect(dialog(page).getByRole('heading', { name: 'End the current block?' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'End block' }).click();
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await expect(blockType(page)).toHaveText('Focus');
  await goto(page, 'History');
  await expect(page.locator(historyRows)).toContainText('Interrupted');
});

test('P-F10-05 No preset removes the preset on a fresh start', async ({ page }) => {
  await openWith(page, two);
  await expect(button(page, 'No preset')).toHaveAttribute('aria-disabled', 'true');
  await loadPreset(page, 'Bravo');
  await completeFocus(page);
  await button(page, 'No preset').click();
  await expect(dialog(page)).toBeHidden();
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await expect(runCount(page)).toHaveText(run(1, 0, 4));
  await expect(button(page, 'No preset')).toHaveAttribute('aria-disabled', 'true');
});

test('P-F10-06 deleting the loaded preset leaves the timer running; history keeps its name', async ({ page }) => {
  await openWith(page, two);
  await loadPreset(page, 'Bravo');
  await completeFocus(page);
  await runBlock(page, '10:00');
  await goto(page, 'Tasks');
  await button(page, 'Delete Bravo').click();
  await dialog(page).getByRole('button', { name: 'Delete preset' }).click();
  await goto(page, 'Timer');
  await expect(currentPreset(page)).toHaveText('No preset loaded');
  await expect(timeLeft(page)).toHaveText('15:00');
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(runCount(page)).toHaveText(run(1, 1, 4));
  await goto(page, 'History');
  await expect(page.locator(historyRows)).toContainText(['Bravo']);
});

test('P-F10-07 editing the loaded preset changes blocks and profile at once', async ({ page }) => {
  await openWith(page, two);
  await loadPreset(page, 'Bravo');
  await goto(page, 'Tasks');
  await button(page, 'Edit Bravo').click();
  await presetBlocks(dialog(page)).fill('8');
  await dialog(page).getByRole('combobox', { name: 'Profile' }).selectOption({ label: 'Deep' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(runCount(page)).toHaveText(run(1, 0, 8));
  await expect(timeLeft(page)).toHaveText('50:00');
});

test('P-F10-08 the loaded preset and the chosen profile survive a restart', async ({ page }) => {
  await openWith(page, two);
  await loadPreset(page, 'Alpha');
  await profileSelect(page).selectOption({ label: 'Standard' });
  await page.reload();
  await expect(currentPreset(page)).toHaveText('Alpha');
  await expect(profileSelect(page).locator('option:checked')).toHaveText('Standard');
  await expect(timeLeft(page)).toHaveText('25:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 2));
});
