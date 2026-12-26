import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { App, ProfileError, ProfileFields } from '../core/app';
import { LIMITS, PROFILE_NUMBERS, STANDARD, STANDARD_ID } from '../core/profiles';
import type { AppData, Profile } from '../core/types';
import { strings } from '../i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { IconButton } from './IconButton';
import { readNumber } from './readNumber';

const t = strings.profiles;

export function ProfilesSection({ app, data }: { app: App; data: AppData }) {
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  // As in PresetsSection: the button that was pressed is gone after a delete.
  useLayoutEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus({ preventScroll: true });
  });

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {t.heading}
      </h2>
      <p class="muted">{t.hint}</p>
      <ul class="cards" data-testid="profiles">
        {data.profiles.map((p) => (
          <li key={p.id} class="card">
            <div class="card-main">
              <span class="wrap">{p.name}</span>
              <span class="muted">
                {t.details(p.focusMinutes, p.shortBreakMinutes, p.longBreakMinutes, p.longBreakInterval)}
              </span>
            </div>
            <div class="card-actions">
              <IconButton icon="edit" label={t.edit(p.name)} onClick={() => setEditing(p)} />
              {p.id !== STANDARD_ID && <IconButton icon="remove" label={t.remove(p.name)} onClick={() => setDeleting(p)} />}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setEditing('new')}>
        {t.add}
      </button>

      {editing && (
        <ProfileDialog
          profile={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(fields) => (editing === 'new' ? app.addProfile(fields) : app.editProfile(editing.id, fields))}
        />
      )}
      {deleting && (
        <ConfirmDialog
          heading={t.deleteHeading}
          confirm={t.deleteConfirm}
          cancel={t.cancel}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            app.deleteProfile(deleting.id);
            focusHeading.current = true;
            setDeleting(null);
          }}
        >
          {t.deleteBody(deleting.name, data.presets.filter((p) => p.profileId === deleting.id).length)}
        </ConfirmDialog>
      )}
    </>
  );
}

interface DialogProps {
  /** Null for a new one. */
  profile: Profile | null;
  onClose: () => void;
  onSave: (fields: ProfileFields) => ProfileError | null;
}

function ProfileDialog({ profile, onClose, onSave }: DialogProps) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<ProfileError | null>(null);
  const id = useId();
  const start = profile ?? STANDARD;
  const numberError = PROFILE_NUMBERS.find((key) => key === error);
  const nameError = error === 'nameEmpty' || error === 'nameTooLong' || error === 'nameTaken' ? error : null;

  const field = (name: string) => form.current!.elements.namedItem(name) as HTMLInputElement | null;

  const submit = (event: Event) => {
    event.preventDefault();
    const [focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakInterval] = PROFILE_NUMBERS.map((key) =>
      readNumber(field(key)!),
    ) as [number, number, number, number];
    const name = field('name')?.value ?? start.name;
    const result = onSave({ name, focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakInterval });
    if (result === null) return onClose();
    setError(result);
    field(PROFILE_NUMBERS.find((key) => key === result) ?? 'name')?.focus();
  };

  const message = (text: string) => (
    <p id={`${id}-error`} class="error" role="alert">
      {text}
    </p>
  );
  const invalid = (wrong: boolean) => ({
    'aria-invalid': wrong,
    'aria-describedby': wrong ? `${id}-error` : undefined,
  });

  return (
    <Dialog heading={profile ? t.editHeading : t.addHeading} onClose={onClose}>
      <form ref={form} onSubmit={submit} noValidate>
        <div class="settings-grid">
          {profile?.id !== STANDARD_ID && (
            <div class="field whole-row">
              <label for={`${id}-name`}>{t.name}</label>
              <input
                id={`${id}-name`}
                name="name"
                type="text"
                autocomplete="off"
                defaultValue={profile?.name}
                {...invalid(nameError !== null)}
              />
              {nameError && message(t.errors[nameError])}
            </div>
          )}
          {PROFILE_NUMBERS.map((key) => (
            <div key={key} class="field">
              <label for={`${id}-${key}`}>{t[key]}</label>
              <input
                id={`${id}-${key}`}
                name={key}
                type="number"
                min={LIMITS[key].min}
                max={LIMITS[key].max}
                step={1}
                defaultValue={String(start[key])}
                {...invalid(numberError === key)}
              />
              {numberError === key && message(t.range(LIMITS[key].min, LIMITS[key].max))}
            </div>
          ))}
        </div>
        <div class="form-actions">
          <button type="button" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" class="primary">
            {t.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
