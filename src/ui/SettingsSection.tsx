import { useId, useRef, useState } from 'preact/hooks';
import type { App, AppState } from '../core/app';
import type { BackupError } from '../core/backup';
import type { FilePort } from '../core/ports';
import { EXTRA_MINUTES } from '../core/settings';
import type { ExtraMinutes, Theme, UserData } from '../core/types';
import { strings } from '../i18n';
import { ConfirmDialog } from './ConfirmDialog';
import { ProfilesSection } from './ProfilesSection';
import { Switch } from './Switch';
import { UpdatesSection } from './UpdatesSection';

const t = strings.settings;
const THEMES: Theme[] = ['system', 'light', 'dark'];

export function SettingsSection({ app, state, files }: { app: App; state: AppState; files: FilePort }) {
  const { data } = state;
  const { settings } = data;
  return (
    <>
      <ProfilesSection app={app} data={data} />

      <h2>{t.blocksHeading}</h2>
      <div class="settings-grid">
        <MinutesField
          label={t.delayMinutes}
          value={settings.delayMinutes}
          onChange={(delayMinutes) => app.updateSettings({ delayMinutes })}
        />
        <MinutesField
          label={t.quickBreakMinutes}
          value={settings.quickBreakMinutes}
          onChange={(quickBreakMinutes) => app.updateSettings({ quickBreakMinutes })}
        />
      </div>
      <Switch label={t.autoStart} on={settings.autoStart} onChange={(autoStart) => app.updateSettings({ autoStart })} />

      <h2>{t.alertsHeading}</h2>
      <div class="switches">
        <Switch label={t.muted} on={settings.muted} onChange={(muted) => app.updateSettings({ muted })} />
        <Switch
          label={t.repeatSound}
          on={settings.repeatSound}
          onChange={(repeatSound) => app.updateSettings({ repeatSound })}
        />
        {app.canLowerVolume && (
          <Switch
            label={t.lowerVolume}
            on={settings.lowerVolume}
            onChange={(lowerVolume) => app.updateSettings({ lowerVolume })}
          />
        )}
        {app.hasSmallWindow && (
          <>
            <Switch label={t.balloon} on={settings.balloon} onChange={(balloon) => app.updateSettings({ balloon })} />
            <Switch label={t.timeUp} on={settings.timeUp} onChange={(timeUp) => app.updateSettings({ timeUp })} />
          </>
        )}
      </div>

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

      <UpdatesSection app={app} state={state} />
    </>
  );
}

interface MinutesProps {
  label: string;
  value: ExtraMinutes;
  onChange: (minutes: ExtraMinutes) => void;
}

function MinutesField({ label, value, onChange }: MinutesProps) {
  const id = useId();
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(EXTRA_MINUTES[event.currentTarget.selectedIndex]!)}>
        {EXTRA_MINUTES.map((minutes) => (
          <option key={minutes} value={minutes}>
            {t.minutes(minutes)}
          </option>
        ))}
      </select>
    </div>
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
        <ConfirmDialog
          heading={t.importHeading}
          confirm={t.importConfirm}
          cancel={t.cancel}
          onClose={() => setPending(null)}
          onConfirm={() => {
            app.restore(pending);
            setPending(null);
            setMessage({ ok: true, text: t.importDone });
          }}
        >
          {t.importBody(pending.presets.length, pending.history.length)}
        </ConfirmDialog>
      )}
    </>
  );
}

function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
