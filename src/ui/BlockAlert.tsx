import type { App, AppState } from '../core/app';
import { formatTime } from '../core/timer';
import { strings } from '../i18n';
import { once } from './once';

const t = strings.alert;

/** Says that a block ended, on every page and in the compact window. */
export function BlockAlert({ app, state }: { app: App; state: AppState }) {
  const { alert, data } = state;
  if (!alert) return null;
  // Another profile may have changed the length of the block that waits.
  const nextMs = data.timer.status === 'idle' ? data.timer.plannedMs : alert.nextMs;
  return (
    <div class="block-alert" role="alert">
      <p>
        <strong>{t.title(strings.block[alert.ended])}</strong>{' '}
        <span>{t.body(strings.block[alert.next], formatTime(nextMs))}</span>
      </p>
      <div class="button-row">
        <button type="button" aria-disabled={!app.canDelayEnded} onClick={once(() => app.delayEnded())}>
          {strings.timer.delay(data.settings.delayMinutes)}
        </button>
        <button type="button" onClick={() => app.dismissAlert()}>
          {t.dismiss}
        </button>
      </div>
    </div>
  );
}
