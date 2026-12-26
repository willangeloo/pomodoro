import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../core/app';
import type { AppData, Preset } from '../core/types';
import { strings } from '../i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { IconButton } from './IconButton';
import { once } from './once';
import { PresetForm } from './PresetForm';
import { useEndBlock } from './useEndBlock';

const t = strings.presets;

/** `onLoaded` is called when a preset is on the timer. */
export function PresetsSection({ app, data, onLoaded }: { app: App; data: AppData; onLoaded: () => void }) {
  const [editing, setEditing] = useState<Preset | null>(null);
  const [deleting, setDeleting] = useState<Preset | null>(null);
  const endBlock = useEndBlock(app);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  // After a delete the focused button is gone, so focus needs a new place.
  // This has to wait until the change is drawn: nothing outside an open dialog can take focus.
  useLayoutEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    heading.current?.focus({ preventScroll: true });
  });

  const load = (id: string) =>
    endBlock.ask(() => {
      app.loadPreset(id);
      onLoaded();
    });

  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        {t.heading}
      </h2>
      <PresetForm profiles={data.profiles} onSubmit={(fields) => app.addPreset(fields)}>
        <button type="submit" class="primary">
          {t.add}
        </button>
      </PresetForm>

      {data.presets.length === 0 && <p class="muted">{t.empty}</p>}
      <ul class="cards" data-testid="presets">
        {data.presets.map((preset, i) => {
          const { id, name, blocks, profileId } = preset;
          const loaded = id === data.loadedPresetId;
          return (
            <li key={id} class={loaded ? 'card active' : 'card'}>
              <button type="button" class="card-main" aria-label={t.load(name)} onClick={once(() => load(id))}>
                <span class="wrap">{name}</span>
                <span class="muted">
                  {t.details(blocks, data.profiles.find((p) => p.id === profileId)?.name ?? '')}
                </span>
                {loaded && <span class="badge">{t.loaded}</span>}
              </button>
              <div class="card-actions">
                <IconButton icon="up" label={t.moveUp(name)} onClick={once(() => app.movePreset(id, -1))} disabled={i === 0} />
                <IconButton
                  icon="down"
                  label={t.moveDown(name)}
                  onClick={once(() => app.movePreset(id, 1))}
                  disabled={i === data.presets.length - 1}
                />
                <IconButton icon="edit" label={t.edit(name)} onClick={() => setEditing(preset)} />
                <IconButton icon="remove" label={t.remove(name)} onClick={() => setDeleting(preset)} />
              </div>
            </li>
          );
        })}
      </ul>

      {editing && (
        <Dialog heading={t.editHeading} onClose={() => setEditing(null)}>
          <PresetForm
            preset={editing}
            profiles={data.profiles}
            onSubmit={(fields) => {
              const error = app.editPreset(editing.id, fields);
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
          </PresetForm>
        </Dialog>
      )}

      {deleting && (
        <ConfirmDialog
          heading={t.deleteHeading}
          confirm={t.deleteConfirm}
          cancel={t.cancel}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            app.deletePreset(deleting.id);
            focusHeading.current = true;
            setDeleting(null);
          }}
        >
          {t.deleteBody(deleting.name)}
        </ConfirmDialog>
      )}
      {endBlock.dialog}
    </>
  );
}
