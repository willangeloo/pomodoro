import { describe, expect, it } from 'vitest';
import type { App } from '../../src/core/app';
import { completedBlocks } from '../../src/core/tasks';
import { FakeDevice, MINUTE } from './helpers';

const open = async () => {
  const device = new FakeDevice();
  const app = await device.open();
  return { device, app };
};
const tasks = (app: App) => app.state.data.tasks;
const names = (app: App) => tasks(app).map((t) => t.name);
const add = (app: App, name: string, estimate: number | null = null) => {
  expect(app.addTask(name, estimate)).toBeNull();
  return tasks(app).at(-1)!.id;
};
const count = (app: App, id: string) => completedBlocks(app.state.data.history, id);
const unicode = 'Revisão é ção – 日本語 👩‍💻 "quoted"';

describe('F2 tasks', () => {
  it.each([
    ['a', null],
    ['a'.repeat(200), 1],
    ['b', 20],
  ])('P-F2-01 adds task %# at the limits', async (name, estimate) => {
    const { app } = await open();
    add(app, name, estimate);
    expect(tasks(app)[0]).toMatchObject({ name, estimate, done: false });
  });

  it.each([
    ['', null, 'nameEmpty'],
    ['   ', null, 'nameEmpty'],
    ['a'.repeat(201), null, 'nameTooLong'],
    ['a', 0, 'estimateOutOfRange'],
    ['a', 21, 'estimateOutOfRange'],
    ['a', 1.5, 'estimateOutOfRange'],
  ] as const)('P-F2-01 refuses invalid input %#', async (name, estimate, error) => {
    const { app } = await open();
    expect(app.addTask(name, estimate)).toBe(error);
    expect(tasks(app)).toEqual([]);
  });

  it('P-F2-02 edits, reorders and deletes tasks', async () => {
    const { app } = await open();
    const one = add(app, 'one', 2);
    add(app, 'two');
    const three = add(app, 'three');
    expect(app.editTask(one, 'first', null)).toBeNull();
    expect(tasks(app)[0]).toMatchObject({ id: one, name: 'first', estimate: null });
    app.moveTask(three, -1);
    expect(names(app)).toEqual(['first', 'three', 'two']);
    app.moveTask(one, 1);
    expect(names(app)).toEqual(['three', 'first', 'two']);
    app.deleteTask(one);
    expect(names(app)).toEqual(['three', 'two']);
  });

  it('P-F2-02 moving skips tasks in the other done state and stops at the ends', async () => {
    const { app } = await open();
    const a = add(app, 'a');
    const b = add(app, 'b');
    const c = add(app, 'c');
    app.setTaskDone(b, true);
    app.moveTask(c, -1);
    const open_ = () => tasks(app).filter((t) => !t.done).map((t) => t.name);
    expect(open_()).toEqual(['c', 'a']);
    app.moveTask(c, -1);
    app.moveTask(a, 1);
    expect(open_()).toEqual(['c', 'a']);
  });

  it('P-F2-02 an invalid edit changes nothing', async () => {
    const { app } = await open();
    const id = add(app, 'keep', 3);
    expect(app.editTask(id, '', 3)).toBe('nameEmpty');
    expect(app.editTask(id, 'other', 21)).toBe('estimateOutOfRange');
    expect(tasks(app)[0]).toMatchObject({ name: 'keep', estimate: 3 });
  });

  it('P-F2-03 completed focus blocks are credited to the active task', async () => {
    const { device, app } = await open();
    const id = add(app, 'write', 4);
    app.setActiveTask(id);
    expect(app.state.data.activeTaskId).toBe(id);
    for (const minutes of [25, 5, 25]) device.runBlock(app, minutes);
    expect(count(app, id)).toBe(2);
    expect(app.state.data.history.every((r) => r.taskId === id && r.taskName === 'write')).toBe(true);
  });

  it('P-F2-03 the task active when the block ends gets it', async () => {
    const { device, app } = await open();
    const a = add(app, 'a');
    const b = add(app, 'b');
    app.setActiveTask(a);
    app.start();
    device.jump(app, MINUTE);
    app.setActiveTask(b);
    device.jump(app, 24 * MINUTE);
    expect([count(app, a), count(app, b)]).toEqual([0, 1]);
  });

  it('P-F2-03 interrupted blocks and breaks are not counted', async () => {
    const { device, app } = await open();
    const id = add(app, 'a');
    app.setActiveTask(id);
    app.start();
    device.jump(app, MINUTE);
    app.skip();
    device.runBlock(app, 5);
    expect(count(app, id)).toBe(0);
  });

  it('P-F2-04 done can be set and undone', async () => {
    const { app } = await open();
    const id = add(app, 'a');
    app.setTaskDone(id, true);
    expect(tasks(app)[0]!.done).toBe(true);
    app.setTaskDone(id, false);
    expect(tasks(app)[0]!.done).toBe(false);
  });

  it('P-F2-04 marking the active task done leaves none active', async () => {
    const { app } = await open();
    const id = add(app, 'a');
    app.setActiveTask(id);
    app.setTaskDone(id, true);
    expect(app.state.data.activeTaskId).toBeNull();
  });

  it('P-F2-04 a done task cannot be made active', async () => {
    const { app } = await open();
    const id = add(app, 'a');
    app.setTaskDone(id, true);
    app.setActiveTask(id);
    expect(app.state.data.activeTaskId).toBeNull();
  });

  it('P-F2-05 deleting a task keeps its history with the name', async () => {
    const { device, app } = await open();
    const id = add(app, 'gone');
    app.setActiveTask(id);
    device.runBlock(app, 25);
    app.deleteTask(id);
    expect(app.state.data.activeTaskId).toBeNull();
    expect(app.state.data.history).toHaveLength(1);
    expect(app.state.data.history[0]!.taskName).toBe('gone');
  });

  it('P-F2-05 history follows a rename and keeps the last name after deletion', async () => {
    const { device, app } = await open();
    const id = add(app, 'old');
    app.setActiveTask(id);
    device.runBlock(app, 25);
    app.editTask(id, 'new', null);
    expect(app.state.data.history[0]!.taskName).toBe('new');
    app.deleteTask(id);
    await app.whenSaved();
    expect((await device.open()).state.data.history[0]!.taskName).toBe('new');
  });

  it('P-F2-05 deleting an unknown id leaves tasks and history alone', async () => {
    const { device, app } = await open();
    app.setActiveTask(add(app, 'a'));
    device.runBlock(app, 25);
    app.deleteTask('missing');
    expect(names(app)).toEqual(['a']);
    expect(app.state.data.history[0]!.taskName).toBe('a');
  });

  it('P-F2-06 Unicode names survive saving and reopening', async () => {
    const { device, app } = await open();
    app.setActiveTask(add(app, unicode));
    device.runBlock(app, 25);
    await app.whenSaved();
    const again = await device.open();
    expect(names(again)).toEqual([unicode]);
    expect(again.state.data.history[0]!.taskName).toBe(unicode);
  });

  it('P-F2-06 an edited name with combining marks is kept as typed', async () => {
    const { device, app } = await open();
    const id = add(app, 'a');
    const name = 'Cafe\u0301 🇧🇷';
    app.editTask(id, name, null);
    await app.whenSaved();
    expect(names(await device.open())).toEqual([name]);
  });

  it('P-F2-06 a failed save keeps the Unicode name on screen and reports it', async () => {
    const { device, app } = await open();
    await app.whenSaved();
    device.failSave = true;
    add(app, unicode);
    await app.whenSaved();
    expect(names(app)).toEqual([unicode]);
    expect(app.state.notice).toEqual({ type: 'saveFailed' });
  });
});
