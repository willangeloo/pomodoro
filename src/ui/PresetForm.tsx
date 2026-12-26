import type { ComponentChildren } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import type { PresetError, PresetFields } from '../core/app';
import { BLOCKS } from '../core/presets';
import { STANDARD_ID } from '../core/profiles';
import type { Preset, Profile } from '../core/types';
import { strings } from '../i18n';
import { readNumber } from './readNumber';

const t = strings.presets;
const DOUBLE_CLICK_MS = 500;

interface Props {
  preset?: Preset;
  profiles: Profile[];
  /** Returns the reason when the values are refused. */
  onSubmit: (fields: PresetFields) => PresetError | null;
  children: ComponentChildren;
}

/** The fields of a preset, for adding and editing. Clears itself after adding. */
export function PresetForm({ preset, profiles, onSubmit, children }: Props) {
  const nameRef = useRef<HTMLInputElement>(null);
  const blocksRef = useRef<HTMLInputElement>(null);
  const profileRef = useRef<HTMLSelectElement>(null);
  const [error, setError] = useState<PresetError | null>(null);
  const addedAt = useRef(-Infinity);
  const id = useId();
  const blocksError = error === 'blocksOutOfRange';
  const nameError = error !== null && !blocksError;

  const submit = (event: Event) => {
    event.preventDefault();
    const name = nameRef.current!;
    const blocks = blocksRef.current!;
    const profile = profileRef.current!;
    // The second click of a double click, on the form that was just cleared.
    if (name.value === '' && event.timeStamp - addedAt.current < DOUBLE_CLICK_MS) return;
    const result = onSubmit({ name: name.value, blocks: readNumber(blocks), profileId: profile.value });
    setError(result);
    if (result === null) {
      addedAt.current = event.timeStamp;
      name.value = '';
      blocks.value = String(BLOCKS.default);
      profile.value = STANDARD_ID;
    }
    (result === 'blocksOutOfRange' ? blocks : name).focus();
  };

  const message = error && (
    <p id={`${id}-error`} class="error" role="alert">
      {t.errors[error]}
    </p>
  );

  return (
    <form class="preset-form" onSubmit={submit} noValidate>
      <div class="field grow">
        <label for={`${id}-name`}>{t.name}</label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          type="text"
          autocomplete="off"
          defaultValue={preset?.name}
          aria-invalid={nameError}
          aria-describedby={nameError ? `${id}-error` : undefined}
        />
        {nameError && message}
      </div>
      <div class="field">
        <label for={`${id}-blocks`}>{t.blocks}</label>
        <input
          ref={blocksRef}
          id={`${id}-blocks`}
          type="number"
          min={BLOCKS.min}
          max={BLOCKS.max}
          step={1}
          defaultValue={String(preset?.blocks ?? BLOCKS.default)}
          aria-invalid={blocksError}
          aria-describedby={blocksError ? `${id}-error` : undefined}
        />
        {blocksError && message}
      </div>
      <div class="field">
        <label for={`${id}-profile`}>{t.profile}</label>
        <select ref={profileRef} id={`${id}-profile`}>
          {profiles.map((p) => (
            <option key={p.id} value={p.id} selected={p.id === (preset?.profileId ?? STANDARD_ID)}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div class="form-actions">{children}</div>
    </form>
  );
}
