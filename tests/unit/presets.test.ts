import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { addPreset, addProfile, counter, cycles, history, MINUTE, open, profileFields, timer } from './helpers';

const names = (app: App) => app.state.data.presets.map((p) => p.name);
const unicode = 'Revisão é ção – 日本語 👩‍💻 "quoted"';

/** A block of a loaded preset has started, 10 minutes ago. */
const inProgress = async () => {
  const { device, app } = await open();
  const first = addPreset(app, 4, 'first');
  const second = addPreset(app, 2, 'second');
  app.loadPreset(first);
  app.start();
  device.jump(app, 10 * MINUTE);
  return { device, app, first, second };
};

describe('F10 presets', () => {
  it.each([
    ['a', 1],
    ['a'.repeat(200), 20],
    ['👍'.repeat(200), 4],
  ])('P-F10-01 accepts preset %# at the limits', async (name, blocks) => {
    const { app } = await open();
    addPreset(app, blocks, name);
    expect(app.state.data.presets[0]).toMatchObject({ name, blocks, profileId: 'standard' });
  });

  it.each([
    ['', 4, 'nameEmpty'],
    ['   ', 4, 'nameEmpty'],
    ['a'.repeat(201), 4, 'nameTooLong'],
    ['a', 0, 'blocksOutOfRange'],
    ['a', 21, 'blocksOutOfRange'],
    ['a', 1.5, 'blocksOutOfRange'],
    ['a', NaN, 'blocksOutOfRange'],
  ] as const)('P-F10-01 refuses invalid input %#', async (name, blocks, error) => {
    const { app } = await open();
    expect(app.addPreset({ name, blocks, profileId: 'standard' })).toBe(error);
    expect(app.state.data.presets).toEqual([]);
  });

  it('P-F10-02 edits, reorders and deletes presets', async () => {
    const { app } = await open();
    const one = addPreset(app, 2, 'one');
    addPreset(app, 4, 'two');
    const three = addPreset(app, 4, 'three');
    expect(app.editPreset(one, { name: 'first', blocks: 3, profileId: 'standard' })).toBeNull();
    expect(app.state.data.presets[0]).toMatchObject({ id: one, name: 'first', blocks: 3 });
    app.movePreset(three, -1);
    expect(names(app)).toEqual(['first', 'three', 'two']);
    app.movePreset(one, 1);
    expect(names(app)).toEqual(['three', 'first', 'two']);
    app.deletePreset(one);
    expect(names(app)).toEqual(['three', 'two']);
  });

  it('P-F10-02 moving stops at the ends', async () => {
    const { app } = await open();
    const a = addPreset(app, 4, 'a');
    const b = addPreset(app, 4, 'b');
    app.movePreset(a, -1);
    app.movePreset(b, 1);
    expect(names(app)).toEqual(['a', 'b']);
  });

  it('P-F10-02 an invalid edit or an unknown id changes nothing', async () => {
    const { app } = await open();
    const id = addPreset(app, 3, 'keep');
    expect(app.editPreset(id, { name: '', blocks: 3, profileId: 'standard' })).toBe('nameEmpty');
    expect(app.editPreset(id, { name: 'x', blocks: 21, profileId: 'standard' })).toBe('blocksOutOfRange');
    app.deletePreset('missing');
    app.movePreset('missing', 1);
    expect(app.state.data.presets).toEqual([{ id, name: 'keep', blocks: 3, profileId: 'standard' }]);
  });

  it('P-F2-06 Unicode names survive saving and reopening, also in history', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 4, unicode));
    device.runBlock(app, 25);
    await app.whenSaved();
    const again = await device.open();
    expect(names(again)).toEqual([unicode]);
    expect(history(again)[0]!.taskName).toBe(unicode);
  });

  it('P-F2-06 an edited name with combining marks is kept as typed', async () => {
    const { device, app } = await open();
    const id = addPreset(app);
    const name = 'Cafe\u0301 🇧🇷';
    expect(app.editPreset(id, { name, blocks: 4, profileId: 'standard' })).toBeNull();
    await app.whenSaved();
    expect(names(await device.open())).toEqual([name]);
  });

  it('P-F10-03 loading takes name, blocks and profile, on a fresh start, not running', async () => {
    const { device, app } = await open();
    const profile = addProfile(app);
    const id = addPreset(app, 6, 'deep', profile);
    cycles(device, app, 2);
    app.loadPreset(id);
    expect(app.preset).toMatchObject({ name: 'deep' });
    expect(app.state.data.activeProfileId).toBe(profile);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle', fresh: true, completedInCycle: 0 });
    expect(counter(app)).toBe('Run 1 · 0 / 6');
    expect(app.timeLeft).toBe('50:00');
  });

  it('P-F10-03 loading the loaded preset again is also a fresh start', async () => {
    const { device, app } = await open();
    const id = addPreset(app, 2);
    app.loadPreset(id);
    cycles(device, app, 3);
    app.loadPreset(id);
    expect(counter(app)).toBe('Run 1 · 0 / 2');
  });

  it('P-F10-03 an unknown id changes nothing', async () => {
    const { device, app } = await open();
    cycles(device, app, 1);
    app.loadPreset('missing');
    expect(app.preset).toBeNull();
    expect(counter(app)).toBe('Run 1 · 1 / 4');
  });

  it.each(['load', 'remove'])('P-F10-04 %s during a block saves it as interrupted', async (how) => {
    const { app, first, second } = await inProgress();
    expect(app.blockInProgress).toBe(true);
    app.loadPreset(how === 'load' ? second : null);
    expect(history(app)).toMatchObject([{ status: 'interrupted', actualMs: 10 * MINUTE, taskId: first, taskName: 'first' }]);
    expect(timer(app)).toMatchObject({ kind: 'focus', status: 'idle' });
    expect(app.blockInProgress).toBe(false);
  });

  it('P-F10-04 a focus block waiting behind a quick break is in progress and is saved', async () => {
    const { device, app, second } = await inProgress();
    const stopped = device.time;
    app.quickBreak();
    device.jump(app, MINUTE);
    expect(app.blockInProgress).toBe(true);
    app.loadPreset(second);
    expect(history(app)).toMatchObject([{ status: 'interrupted', actualMs: 10 * MINUTE, endedAt: stopped }]);
    expect(timer(app).waitingFocus).toBeNull();
  });

  it('P-F10-04 nothing is in progress before the first start', async () => {
    const { app } = await open();
    app.loadPreset(addPreset(app));
    expect(app.blockInProgress).toBe(false);
    expect(history(app)).toEqual([]);
  });

  it('P-F10-05 No preset removes it, with a fresh start', async () => {
    const { device, app } = await open();
    app.loadPreset(addPreset(app, 6));
    cycles(device, app, 1);
    app.loadPreset(null);
    expect(app.preset).toBeNull();
    expect(app.state.data.loadedPresetId).toBeNull();
    expect(counter(app)).toBe('Run 1 · 0 / 4');
  });

  it('P-F10-06 deleting the loaded preset lets a started block go on; history keeps the name', async () => {
    const { device, app } = await open();
    const id = addPreset(app, 6, 'gone');
    app.loadPreset(id);
    device.runBlock(app, 25);
    device.runBlock(app, 5);
    app.start();
    device.jump(app, MINUTE);
    app.deletePreset(id);
    expect(app.preset).toBeNull();
    expect(app.state.data.loadedPresetId).toBeNull();
    expect(timer(app).status).toBe('running');
    expect(app.timeLeft).toBe('24:00');
    expect(counter(app)).toBe('Run 1 · 1 / 4');
    expect(history(app).map((r) => r.taskName)).toEqual(['gone']);
    device.jump(app, 24 * MINUTE);
    expect(history(app).at(-1)).toMatchObject({ taskId: null, taskName: null });
  });

  it('P-F10-06 deleting another preset leaves the loaded one', async () => {
    const { app } = await open();
    const loaded = addPreset(app, 6, 'loaded');
    const other = addPreset(app, 2, 'other');
    app.loadPreset(loaded);
    app.deletePreset(other);
    expect(app.state.data.loadedPresetId).toBe(loaded);
    expect(app.plannedBlocks).toBe(6);
  });

  it('P-F2-05 history follows a rename and keeps the last name after deletion', async () => {
    const { device, app } = await open();
    const id = addPreset(app, 4, 'old');
    app.loadPreset(id);
    device.runBlock(app, 25);
    app.editPreset(id, { name: 'new', blocks: 4, profileId: 'standard' });
    expect(history(app)[0]!.taskName).toBe('new');
    app.deletePreset(id);
    await app.whenSaved();
    expect(history(await device.open())[0]!.taskName).toBe('new');
  });

  it('P-F10-07 editing the loaded preset changes planned blocks and profile at once', async () => {
    const { app } = await open();
    const profile = addProfile(app);
    const byHand = addProfile(app, { name: 'Hand', focusMinutes: 10 });
    const id = addPreset(app, 4);
    app.loadPreset(id);
    app.selectProfile(byHand);
    app.editPreset(id, { name: 'Write', blocks: 7, profileId: profile });
    expect(app.plannedBlocks).toBe(7);
    expect(app.state.data.activeProfileId).toBe(profile);
    expect(app.timeLeft).toBe('50:00');
  });

  it('P-F10-07 a started block keeps its length when the preset gets another profile', async () => {
    const { device, app } = await open();
    const profile = addProfile(app);
    const id = addPreset(app, 4);
    app.loadPreset(id);
    app.start();
    device.jump(app, MINUTE);
    app.editPreset(id, { name: 'Write', blocks: 4, profileId: profile });
    expect(app.timeLeft).toBe('24:00');
    app.leap();
    expect(app.timeLeft).toBe('10:00');
  });

  it('P-F10-07 editing a preset that is not loaded changes nothing on the timer', async () => {
    const { app } = await open();
    const profile = addProfile(app);
    const id = addPreset(app, 4);
    app.editPreset(id, { name: 'Write', blocks: 7, profileId: profile });
    expect(app.plannedBlocks).toBe(4);
    expect(app.timeLeft).toBe('25:00');
  });

  it('P-F10-08 loaded preset and chosen profile are there after reopening', async () => {
    const { device, app } = await open();
    const profile = addProfile(app);
    const id = addPreset(app, 6);
    app.loadPreset(id);
    app.selectProfile(profile);
    await app.whenSaved();
    const again = await device.open();
    expect(again.state.data.loadedPresetId).toBe(id);
    expect(again.profile).toMatchObject(profileFields());
    expect(again.plannedBlocks).toBe(6);
    expect(again.timeLeft).toBe('50:00');
  });

  it('P-F10-08 a failed save is reported and the choice stays on screen', async () => {
    const { device, app } = await open();
    const id = addPreset(app, 6);
    await app.whenSaved();
    device.failSave = true;
    app.loadPreset(id);
    await app.whenSaved();
    expect(app.state.data.loadedPresetId).toBe(id);
    expect(app.state.notice).toEqual({ type: 'saveFailed' });
  });
});
