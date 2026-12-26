import { expect, test } from '@playwright/test';
import {
  blockType,
  button,
  completeFocus,
  dialog,
  dots,
  editProfile,
  fillProfile,
  goto,
  loadPreset,
  open,
  openWith,
  preset,
  presetItem,
  profile,
  profileFields,
  profileItems,
  profileSelect,
  run,
  runBlock,
  runCount,
  saveProfile,
  timeLeft,
} from './helpers';

const deep = profile('deep', 'Deep', { focusMinutes: 50, shortBreakMinutes: 10 });

test('P-F9-01 adds a profile with the limit values and uses it', async ({ page }) => {
  await open(page);
  await goto(page, 'Settings');
  await button(page, 'Add profile').click();
  await fillProfile(page, { name: 'n'.repeat(40), focus: '90', short: '1', long: '90', interval: '10' });
  await saveProfile(page);
  await expect(profileItems(page)).toHaveCount(2);
  await goto(page, 'Timer');
  await profileSelect(page).selectOption({ label: 'n'.repeat(40) });
  await expect(timeLeft(page)).toHaveText('90:00');
  await expect(runCount(page)).toHaveText(run(1, 0, 10));
});

for (const [what, input, message] of [
  ['an empty name', { name: '   ' }, /name/i],
  ['a name of 41 characters', { name: 'n'.repeat(41) }, /40/],
  ['a name already used, in other capitals', { name: 'sTANDARD' }, /name/i],
  ['focus 0', { name: 'A', focus: '0' }, /1 to 90/],
  ['focus 2.5', { name: 'A', focus: '2.5' }, /1 to 90/],
  ['short break 91', { name: 'A', short: '91' }, /1 to 90/],
  ['long break 0', { name: 'A', long: '0' }, /1 to 90/],
  ['1 block before a long break', { name: 'A', interval: '1' }, /2 to 10/],
  ['11 blocks before a long break', { name: 'A', interval: '11' }, /2 to 10/],
] as const) {
  test(`P-F9-01 ${what} is refused with a message`, async ({ page }) => {
    await open(page);
    await goto(page, 'Settings');
    await button(page, 'Add profile').click();
    await fillProfile(page, { focus: '25', short: '5', long: '15', interval: '4', ...input });
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page).getByRole('alert')).toContainText(message);
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(profileItems(page)).toHaveCount(1);
  });
}

test('P-F9-02 a new install has one profile, Standard 25 / 5 / 15 / 4', async ({ page }) => {
  await open(page);
  await goto(page, 'Settings');
  await expect(profileItems(page)).toHaveCount(1);
  await expect(profileItems(page)).toContainText('Standard');
  await button(page, 'Edit Standard').click();
  const fields = profileFields(page);
  await expect(fields.focus).toHaveValue('25');
  await expect(fields.short).toHaveValue('5');
  await expect(fields.long).toHaveValue('15');
  await expect(fields.interval).toHaveValue('4');
});

test('P-F9-03 Standard can be edited but not renamed or deleted; others can', async ({ page }) => {
  await openWith(page, { profiles: [deep] });
  await goto(page, 'Settings');
  await expect(button(page, 'Delete Standard')).toHaveCount(0);
  await button(page, 'Edit Standard').click();
  await expect(profileFields(page).name).toHaveCount(0);
  await profileFields(page).focus.fill('30');
  await saveProfile(page);
  await expect(timeLeft(page)).toHaveText('30:00');
  await editProfile(page, 'Deep', { name: 'Deeper' });
  await expect(profileItems(page).filter({ hasText: 'Deeper' })).toBeVisible();
  await button(page, 'Delete Deeper').click();
  await dialog(page).getByRole('button', { name: 'Delete profile' }).click();
  await expect(profileItems(page)).toHaveCount(1);
});

test('P-F9-04 deleting says how many presets use it; they and the timer change to Standard', async ({ page }) => {
  await openWith(page, {
    profiles: [deep],
    activeProfileId: 'deep',
    presets: [preset('a', 'Alpha', { profileId: 'deep' }), preset('b', 'Bravo', { profileId: 'deep' })],
  });
  await expect(timeLeft(page)).toHaveText('50:00');
  await goto(page, 'Settings');
  await button(page, 'Delete Deep').click();
  await expect(dialog(page).getByRole('heading', { name: 'Delete this profile?' })).toBeVisible();
  await expect(dialog(page)).toContainText('2 presets use it');
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(profileItems(page)).toHaveCount(2);

  await button(page, 'Delete Deep').click();
  await dialog(page).getByRole('button', { name: 'Delete profile' }).click();
  await expect(timeLeft(page)).toHaveText('25:00');
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Alpha')).toContainText('4 blocks · Standard');
  await expect(presetItem(page, 'Bravo')).toContainText('4 blocks · Standard');
});

for (const [presets, text] of [
  [[], 'No preset uses it'],
  [[preset('a', 'Alpha', { profileId: 'deep' })], '1 preset uses it'],
] as const) {
  test(`P-F9-04 the confirmation says "${text}"`, async ({ page }) => {
    await openWith(page, { profiles: [deep], presets: [...presets] });
    await goto(page, 'Settings');
    await button(page, 'Delete Deep').click();
    await expect(dialog(page)).toContainText(text);
  });
}

test('P-F9-05 editing the profile changes a block not started at once, a started one keeps its length', async ({
  page,
}) => {
  await open(page);
  await goto(page, 'Settings');
  await editProfile(page, 'Standard', { focus: '40' });
  await expect(timeLeft(page)).toHaveText('40:00');
  await runBlock(page, '10:00');
  await editProfile(page, 'Standard', { focus: '20' });
  await expect(timeLeft(page)).toHaveText('30:00');
  await goto(page, 'Timer');
  await button(page, 'Reset').click();
  await expect(timeLeft(page)).toHaveText('20:00');
});

test('P-F9-05 fewer blocks before a long break keeps the long break ahead', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i++) await completeFocus(page);
  await expect(dots(page)).toHaveAttribute('title', '3 of 4 focus blocks towards the long break');
  await goto(page, 'Settings');
  await editProfile(page, 'Standard', { interval: '2' });
  await goto(page, 'Timer');
  await expect(dots(page)).toHaveAttribute('title', '1 of 2 focus blocks towards the long break');
  await runBlock(page);
  await expect(blockType(page)).toHaveText('Long break');
});

test('P-F9-06 choosing another profile does not change the loaded preset', async ({ page }) => {
  await openWith(page, { profiles: [deep], presets: [preset('a', 'Alpha')] });
  await loadPreset(page, 'Alpha');
  await profileSelect(page).selectOption({ label: 'Deep' });
  await expect(timeLeft(page)).toHaveText('50:00');
  await expect(page.getByTestId('current-preset')).toHaveText('Alpha');
  await goto(page, 'Tasks');
  await expect(presetItem(page, 'Alpha')).toContainText('4 blocks · Standard');
  await button(page, 'Load Alpha').click();
  await expect(timeLeft(page)).toHaveText('25:00');
});
