import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../core/app';
import { completedBlocks } from '../core/tasks';
import type { AppData, Task } from '../core/types';
import { strings } from '../i18n';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { once } from './once';
import { TaskForm } from './TaskForm';

const t = strings.tasks;

export function TasksSection({ app, data }: { app: App; data: AppData }) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  // After a delete or a move to the other list the focused button is gone, so focus needs a new place.
  // This has to wait until the change is drawn: nothing outside an open dialog can take focus.
  useLayoutEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus({ preventScroll: true });
  });

  const open = data.tasks.filter((task) => !task.done);
  const done = data.tasks.filter((task) => task.done);

  const row = (task: Task, index: number, list: Task[]) => (
    <TaskRow
      key={task.id}
      app={app}
      task={task}
      active={task.id === data.activeTaskId}
      blocks={completedBlocks(data.history, task.id)}
      first={index === 0}
      last={index === list.length - 1}
      onDone={() => {
        focusHeading.current = true;
        app.setTaskDone(task.id, !task.done);
      }}
      onEdit={() => setEditing(task)}
      onDelete={() => setDeleting(task)}
    />
  );

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {t.heading}
      </h2>
      <TaskForm onSubmit={(name, estimate) => app.addTask(name, estimate)}>
        <button type="submit" class="primary">
          {t.add}
        </button>
      </TaskForm>

      {open.length === 0 && <p class="muted">{t.empty}</p>}
      <ul class="tasks" data-testid="open-tasks">
        {open.map(row)}
      </ul>

      {done.length > 0 && (
        <details class="done">
          <summary>{t.doneHeading(done.length)}</summary>
          <ul class="tasks" data-testid="done-tasks">
            {done.map(row)}
          </ul>
        </details>
      )}

      {editing && (
        <Dialog heading={t.editHeading} onClose={() => setEditing(null)}>
          <TaskForm
            task={editing}
            onSubmit={(name, estimate) => {
              const error = app.editTask(editing.id, name, estimate);
              if (!error) setEditing(null);
              return error;
            }}
          >
            <button type="button" onClick={() => setEditing(null)}>
              {t.cancel}
            </button>
            <button type="submit" class="primary">
              {t.save}
            </button>
          </TaskForm>
        </Dialog>
      )}

      {deleting && (
        <Dialog heading={t.deleteHeading} onClose={() => setDeleting(null)}>
          <p class="wrap">{t.deleteBody(deleting.name)}</p>
          <div class="form-actions">
            <button type="button" onClick={() => setDeleting(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => {
                app.deleteTask(deleting.id);
                focusHeading.current = true;
                setDeleting(null);
              }}
            >
              {t.deleteConfirm}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

interface RowProps {
  app: App;
  task: Task;
  active: boolean;
  blocks: number;
  first: boolean;
  last: boolean;
  onDone: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function TaskRow({ app, task, active, blocks, first, last, onDone, onEdit, onDelete }: RowProps) {
  const { id, name, estimate, done } = task;
  const iconButton = (icon: Parameters<typeof Icon>[0]['name'], label: string, onClick: (event: MouseEvent) => void, disabled = false) => (
    // aria-disabled instead of disabled: the button keeps focus when a task reaches the end of the list.
    <button type="button" class="icon-button" aria-label={label} title={label} aria-disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
  const doneLabel = done ? t.markNotDone(name) : t.markDone(name);

  return (
    <li class={active ? 'task active' : 'task'}>
      <button
        type="button"
        class={done ? 'check checked' : 'check'}
        aria-label={doneLabel}
        title={doneLabel}
        onClick={once(onDone)}
      >
        {done && <Icon name="check" />}
      </button>
      <div class="task-text">
        <span class="wrap">{name}</span>
        {active && <span class="badge">{t.active}</span>}
      </div>
      <span class="progress" data-testid="progress" title={t.progressLabel(blocks, estimate)}>
        {t.progress(blocks, estimate)}
      </span>
      <div class="task-actions">
        {!done && (
          <>
            <button
              type="button"
              aria-label={active ? t.deactivate(name) : t.activate(name)}
              onClick={once(() => app.setActiveTask(active ? null : id))}
            >
              {active ? t.deactivateShort : t.activateShort}
            </button>
            {iconButton('up', t.moveUp(name), once(() => app.moveTask(id, -1)), first)}
            {iconButton('down', t.moveDown(name), once(() => app.moveTask(id, 1)), last)}
          </>
        )}
        {iconButton('edit', t.edit(name), onEdit)}
        {iconButton('remove', t.remove(name), onDelete)}
      </div>
    </li>
  );
}
