import type { ComponentChildren } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import type { TaskError } from '../core/app';
import { ESTIMATE_MAX, ESTIMATE_MIN } from '../core/tasks';
import type { Task } from '../core/types';
import { strings } from '../i18n';

const t = strings.tasks;
const DOUBLE_CLICK_MS = 500;

interface Props {
  task?: Task;
  /** Returns the reason when the values are refused. */
  onSubmit: (name: string, estimate: number | null) => TaskError | null;
  children: ComponentChildren;
}

/** The fields of a task, for adding and editing. Clears itself after adding. */
export function TaskForm({ task, onSubmit, children }: Props) {
  const nameRef = useRef<HTMLInputElement>(null);
  const estimateRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<TaskError | null>(null);
  const addedAt = useRef(-Infinity);
  const id = useId();
  const nameError = error === 'nameEmpty' || error === 'nameTooLong';

  const submit = (event: Event) => {
    event.preventDefault();
    const name = nameRef.current!;
    const estimate = estimateRef.current!;
    // The second click of a double click, on the form that was just cleared.
    if (name.value === '' && event.timeStamp - addedAt.current < DOUBLE_CLICK_MS) return;
    const result = onSubmit(name.value, readEstimate(estimate));
    setError(result);
    if (result === null) {
      addedAt.current = event.timeStamp;
      name.value = '';
      estimate.value = '';
    }
    (result === 'estimateOutOfRange' ? estimate : name).focus();
  };

  const message = error && (
    <p id={`${id}-error`} class="error" role="alert">
      {t.errors[error]}
    </p>
  );

  return (
    <form class="task-form" onSubmit={submit} noValidate>
      <div class="field grow">
        <label for={`${id}-name`}>{t.name}</label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          type="text"
          autocomplete="off"
          defaultValue={task?.name}
          aria-invalid={nameError}
          aria-describedby={nameError ? `${id}-error` : undefined}
        />
        {nameError && message}
      </div>
      <div class="field estimate">
        <label for={`${id}-estimate`}>
          {t.estimate} <span class="muted">({t.optional})</span>
        </label>
        <input
          ref={estimateRef}
          id={`${id}-estimate`}
          type="number"
          min={ESTIMATE_MIN}
          max={ESTIMATE_MAX}
          step={1}
          defaultValue={task?.estimate?.toString()}
          aria-invalid={error === 'estimateOutOfRange'}
          aria-describedby={error === 'estimateOutOfRange' ? `${id}-error` : undefined}
        />
        {!nameError && message}
      </div>
      <div class="form-actions">{children}</div>
    </form>
  );
}

function readEstimate(input: HTMLInputElement): number | null {
  // The browser reports text that is not a number as an empty value.
  if (input.validity.badInput) return NaN;
  return input.value === '' ? null : Number(input.value);
}
