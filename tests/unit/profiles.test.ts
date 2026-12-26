import { describe, expect, it } from 'vitest';
import { STANDARD_ID } from '../../src/core/profiles';
import { addPreset, addProfile, counter, cycles, MINUTE, open, profileFields, standard, timer } from './helpers';

describe('F9 profiles', () => {
  it.each(['a', 'a'.repeat(40), '👍'.repeat(40)])('P-F9-01 accepts the name %j', async (name) => {
    const { app } = await open();
    addProfile(app, { name });
    expect(app.state.data.profiles.at(-1)).toMatchObject(profileFields({ name }));
  });

  it.each([
    [{ name: '' }, 'nameEmpty'],
    [{ name: '   ' }, 'nameEmpty'],
    [{ name: 'a'.repeat(41) }, 'nameTooLong'],
    [{ name: 'standard' }, 'nameTaken'],
    [{ name: 'STANDARD' }, 'nameTaken'],
    [{ focusMinutes: 0 }, 'focusMinutes'],
    [{ focusMinutes: 91 }, 'focusMinutes'],
    [{ shortBreakMinutes: 2.5 }, 'shortBreakMinutes'],
    [{ longBreakMinutes: NaN }, 'longBreakMinutes'],
    [{ longBreakInterval: 1 }, 'longBreakInterval'],
    [{ longBreakInterval: 11 }, 'longBreakInterval'],
  ] as const)('P-F9-01 refuses %o with %s', async (over, error) => {
    const { app } = await open();
    expect(app.addProfile(profileFields(over))).toBe(error);
    expect(app.state.data.profiles).toHaveLength(1);
  });

  it('P-F9-01 no two names are alike, but a profile may change the capitals of its own', async () => {
    const { app } = await open();
    const deep = addProfile(app, { name: 'Deep' });
    const other = addProfile(app, { name: 'Other' });
    expect(app.editProfile(other, profileFields({ name: 'dEEp' }))).toBe('nameTaken');
    expect(app.state.data.profiles.at(-1)!.name).toBe('Other');
    expect(app.editProfile(deep, profileFields({ name: 'DEEP' }))).toBeNull();
  });

  it('P-F9-02 a new install has only Standard: 25 / 5 / 15 / 4', async () => {
    const { app } = await open();
    expect(STANDARD_ID).toBe('standard');
    expect(app.state.data.profiles).toEqual([{ id: STANDARD_ID, ...standard() }]);
    expect(app.state.data.activeProfileId).toBe(STANDARD_ID);
    expect(app.profile).toEqual(app.state.data.profiles[0]);
    expect(app.plannedBlocks).toBe(4);
  });

  it('P-F9-03 profiles are added at the end, edited and deleted, and saved', async () => {
    const { device, app } = await open();
    const a = addProfile(app, { name: 'A' });
    const b = addProfile(app, { name: 'B' });
    expect(app.editProfile(a, profileFields({ name: 'A2', focusMinutes: 40 }))).toBeNull();
    app.deleteProfile(b);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.data.profiles.map((p) => [p.name, p.focusMinutes])).toEqual([['Standard', 25], ['A2', 40]]);
  });

  it('P-F9-03 Standard can be edited but not renamed', async () => {
    const { app } = await open();
    expect(app.editProfile(STANDARD_ID, standard({ name: 'Mine', focusMinutes: 30 }))).toBeNull();
    expect(app.state.data.profiles[0]).toMatchObject({ name: 'Standard', focusMinutes: 30 });
  });

  it('P-F9-03 Standard cannot be deleted, and an unknown id changes nothing', async () => {
    const { app } = await open();
    app.deleteProfile(STANDARD_ID);
    app.deleteProfile('missing');
    expect(app.state.data.profiles).toHaveLength(1);
  });

  it('P-F9-04 deleting moves its presets and the timer to Standard', async () => {
    const { app } = await open();
    const id = addProfile(app);
    const other = addProfile(app, { name: 'Other' });
    addPreset(app, 2, 'uses it', id);
    addPreset(app, 2, 'uses other', other);
    app.selectProfile(id);
    app.deleteProfile(id);
    expect(app.state.data.presets.map((p) => p.profileId)).toEqual([STANDARD_ID, other]);
    expect(app.state.data.activeProfileId).toBe(STANDARD_ID);
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F9-04 deleting the profile in use leaves a started block its length', async () => {
    const { device, app } = await open();
    const id = addProfile(app);
    app.selectProfile(id);
    app.start();
    device.jump(app, MINUTE);
    app.deleteProfile(id);
    expect(app.timeLeft).toBe('49:00');
    app.reset();
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F9-05 choosing or editing a profile changes a block that has not started', async () => {
    const { app } = await open();
    const id = addProfile(app);
    app.selectProfile(id);
    expect(app.timeLeft).toBe('50:00');
    expect(app.plannedBlocks).toBe(3);
    app.editProfile(id, profileFields({ focusMinutes: 45 }));
    expect(app.timeLeft).toBe('45:00');
  });

  it.each(['running', 'paused'])('P-F9-05 a %s block keeps its length; the next one uses the new profile', async (status) => {
    const { device, app } = await open();
    const id = addProfile(app);
    app.start();
    device.jump(app, MINUTE);
    if (status === 'paused') app.pause();
    app.selectProfile(id);
    expect(app.timeLeft).toBe('24:00');
    app.leap();
    expect(app.timeLeft).toBe('10:00');
  });

  it('P-F9-05 a shorter interval lowers the progress so the long break is still ahead', async () => {
    const { device, app } = await open();
    cycles(device, app, 3);
    app.editProfile(STANDARD_ID, standard({ longBreakInterval: 2 }));
    expect(timer(app).completedInCycle).toBe(1);
    expect(counter(app)).toBe('Run 2 · 0 / 2');
    device.runBlock(app, 25);
    expect(timer(app).kind).toBe('longBreak');
  });

  it('P-F9-05 selecting an unknown profile changes nothing', async () => {
    const { app } = await open();
    app.selectProfile('missing');
    expect(app.state.data.activeProfileId).toBe(STANDARD_ID);
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F9-06 choosing another profile leaves the loaded preset as it was', async () => {
    const { app } = await open();
    const id = addProfile(app);
    const preset = addPreset(app, 6);
    app.loadPreset(preset);
    app.selectProfile(id);
    expect(app.preset).toEqual({ id: preset, name: 'Write', blocks: 6, profileId: STANDARD_ID });
    expect(app.state.data.loadedPresetId).toBe(preset);
    expect(app.plannedBlocks).toBe(6);
    expect(app.timeLeft).toBe('50:00');
  });
});
