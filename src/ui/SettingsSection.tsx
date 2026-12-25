import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { App } from '../core/app';
import type { BackupError } from '../core/backup';
import type { FilePort } from '../core/ports';
import { LIMITS, type NumberSetting } from '../core/settings';
import type { Settings, Theme, UserData } from '../core/types';
import { strings } from '../i18n';
import { Dialog } from './Dialog';
import { once } from './once';

const t = strings.settings;
const NUMBERS: NumberSetting[] = ['focusMinutes', 'shortBreakMinutes', 'longBreakMinutes', 'longBreakInterval'];
const THEMES: Theme[] = ['system', 'light', 'dark'];

export function SettingsSection({ app, settings, files }: { app: App; settings: Settings; files: FilePort }) {
  return (
    <>
      <h2>{t.timerHeading}</h2>
      <div class="settings-grid">
        {NUMBERS.map((key) => (
          <NumberField key={key} app={app} setting={key} value={settings[key]} />
        ))}
      </div>
      <Switch label={t.autoStart} on={settings.autoStart} onChange={(autoStart) => app.updateSettings({ autoStart })} />

      <h2>{t.alertsHeading}</h2>
      <Switch label={t.muted} on={settings.muted} onChange={(muted) => app.updateSettings({ muted })} />

      <h2>{t.appearanceHeading}</h2>
      <fieldset>
        <legend>{t.theme}</legend>
        {THEMES.map((theme) => (
          <label key={theme}>
            <input
              type="radio"
              name="theme"
              checked={settings.theme === theme}
              onChange={() => app.updateSettings({ theme })}
            />
            {t.themes[theme]}
          </label>
        ))}
      </fieldset>

      <h2>{t.dataHeading}</h2>
      <DataTools app={app} files={files} />
    </>
  );
}

function NumberField({ app, setting, value }: { app: App; setting: NumberSetting; value: number }) {
  const { min, max } = LIMITS[setting];
  const [refused, setRefused] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  // Not `value={value}`: that would undo what the user is typing at every tick of the clock.
  useLayoutEffect(() => {
    field.current!.value = String(value);
  }, [value]);

  const save = (input: HTMLInputElement) => {
    if (input.value === String(value)) return;
    const accepted = app.updateSettings({ [setting]: Number(input.value) });
    setRefused(!accepted);
    // Shows the value in use: the old one, or for example 5 instead of 05.
    input.value = String(app.state.data.settings[setting]);
  };

  return (
    <div class="field">
      <label for={id}>{t[setting]}</label>
      <input
        ref={field}
        id={id}
        type="number"
        min={min}
        max={max}
        step={1}
        aria-describedby={refused ? `${id}-error` : undefined}
        onChange={(event) => save(event.currentTarget)}
        onKeyDown={(event) => event.key === 'Enter' && save(event.currentTarget)}
      />
      {refused && (
        <p id={`${id}-error`} class="error" role="alert">
          {t.range(min, max)}
        </p>
      )}
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" class="switch" aria-checked={on} onClick={once(() => onChange(!on))}>
      <span class="track" aria-hidden="true" />
      {label}
    </button>
  );
}

type Message = { ok: boolean; text: string };

function DataTools({ app, files }: { app: App; files: FilePort }) {
  const picker = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, setPending] = useState<UserData | null>(null);

  const save = async (name: string, extension: string, contents: string) => {
    setMessage(null);
    try {
      const saved = await files.saveText(`pomodoro-${name}-${localDate()}.${extension}`, contents);
      if (saved) setMessage({ ok: true, text: t.exported });
    } catch {
      setMessage({ ok: false, text: t.exportFailed });
    }
  };

  const refuse = (error: BackupError | 'unreadable') => setMessage({ ok: false, text: t.importErrors[error] });

  const read = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setMessage(null);
    const text = await file.text().catch(() => null);
    input.value = ''; // So that the same file can be chosen again.
    if (text === null) return refuse('unreadable');
    const result = app.readBackup(text);
    if (result.ok) setPending(result.data);
    else refuse(result.error);
  };

  return (
    <>
      <p class="muted">{t.dataHint}</p>
      <div class="button-row">
        <button type="button" onClick={() => save('history', 'csv', app.exportCsv())}>
          {t.exportCsv}
        </button>
        <button type="button" onClick={() => save('backup', 'json', app.exportBackup())}>
          {t.exportBackup}
        </button>
        <button type="button" onClick={() => picker.current?.click()}>
          {t.importBackup}
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="import-file"
          onChange={(event) => read(event.currentTarget)}
        />
      </div>
      {message && (
        <p class={message.ok ? 'success' : 'error'} role={message.ok ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
      {pending && (
        <Dialog heading={t.importHeading} onClose={() => setPending(null)}>
          <p>{t.importBody(pending.tasks.length, pending.history.length)}</p>
          <div class="form-actions">
            <button type="button" onClick={() => setPending(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              class="primary"
              onClick={() => {
                app.restore(pending);
                setPending(null);
                setMessage({ ok: true, text: t.importDone });
              }}
            >
              {t.importConfirm}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
