import { version as installedVersion } from '../../package.json';
import type { App, AppState } from '../core/app';
import type { UpdateState } from '../core/updates';
import { strings } from '../i18n';
import { once } from './once';
import { Switch } from './Switch';
import { useEndBlock } from './useEndBlock';

const t = strings.updates;

/** Also in open_releases of src-tauri/src/device.rs. */
const RELEASES_URL = 'https://github.com/willangeloo/pomodoro/releases';

export function UpdatesSection({ app, state }: { app: App; state: AppState }) {
  const { phase } = state.update;
  const canCheck = ['idle', 'latest', 'checkFailed', 'available', 'downloadFailed', 'unverified'].includes(phase);
  return (
    <>
      <h2>{t.heading}</h2>
      <p>{t.version(installedVersion)}</p>
      {app.canUpdate && (
        <>
          <p class="muted">{t.privacy}</p>
          <div class="button-row">
            <button type="button" aria-disabled={!canCheck} onClick={once(() => canCheck && void app.checkForUpdates())}>
              {t.check}
            </button>
          </div>
          <Status app={app} update={state.update} />
          <Switch label={t.automatic} on={state.data.device.checkUpdates} onChange={(on) => app.setCheckUpdates(on)} />
        </>
      )}
      <p>
        <a href={RELEASES_URL} target="_blank" rel="noreferrer">
          {t.releases}
        </a>
      </p>
    </>
  );
}

function Status({ app, update }: { app: App; update: UpdateState }) {
  const download = (
    <button type="button" class="primary" onClick={once(() => void app.downloadUpdate())}>
      {t.download}
    </button>
  );
  const text = statusText(update);
  return (
    <div class="update-status">
      {/* Always there, so that screen readers announce a change. */}
      <div role="status" data-testid="update-status">
        {text && <p>{text}</p>}
        {update.phase === 'available' && update.notes && <p class="release-notes">{update.notes}</p>}
        {update.phase === 'ready' && <p class="muted">{t.ifNotReopened}</p>}
        {(update.phase === 'available' || update.phase === 'downloadFailed') && download}
        {update.phase === 'downloading' && (
          <button type="button" onClick={once(() => app.cancelDownload())}>
            {t.cancel}
          </button>
        )}
        {(update.phase === 'ready' || update.phase === 'saveFailed' || update.phase === 'installFailed') && (
          <InstallButton app={app} />
        )}
      </div>
    </div>
  );
}

function InstallButton({ app }: { app: App }) {
  const endBlock = useEndBlock(app, t.endBlock);
  return (
    <>
      <button type="button" class="primary" onClick={once(() => endBlock.ask(() => void app.installUpdate()))}>
        {t.install}
      </button>
      {endBlock.dialog}
    </>
  );
}

function statusText(update: UpdateState): string | null {
  switch (update.phase) {
    case 'idle':
      return null;
    case 'checking':
    case 'latest':
    case 'checkFailed':
    case 'downloadFailed':
    case 'unverified':
    case 'installing':
    case 'saveFailed':
    case 'installFailed':
      return t[update.phase];
    case 'available':
    case 'ready':
      return t[update.phase](update.version);
    case 'downloading':
      return t.downloading(update.progress === null ? null : Math.floor(update.progress * 100));
  }
}

/** One line on the other pages. */
export function UpdateLine({ app, update, onShow }: { app: App; update: UpdateState; onShow: () => void }) {
  if (update.phase !== 'ready' && !(update.phase === 'available' && update.automatic)) return null;
  return (
    <div class="update-line" role="status" data-testid="update-line">
      <p>{t[update.phase](update.version)}</p>
      {update.phase === 'ready' ? (
        <InstallButton app={app} />
      ) : (
        <button type="button" onClick={onShow}>
          {t.show}
        </button>
      )}
    </div>
  );
}
