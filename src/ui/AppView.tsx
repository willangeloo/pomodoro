import { useState } from 'preact/hooks';
import type { App, Notice } from '../core/app';
import type { FilePort } from '../core/ports';
import { strings } from '../i18n';
import { HistorySection } from './HistorySection';
import { useAppState, useSpaceKey, useTouch } from './hooks';
import { PresetsSection } from './PresetsSection';
import { SettingsSection } from './SettingsSection';
import { TimerPanel } from './TimerPanel';
import { UpdateLine } from './UpdatesSection';

const PAGES = ['timer', 'tasks', 'history', 'settings'] as const;

export function AppView({ app, files }: { app: App; files: FilePort }) {
  const state = useAppState(app);
  const [page, setPage] = useState<(typeof PAGES)[number]>('timer');
  useTouch(app);
  useSpaceKey(app);

  document.documentElement.dataset.theme = state.data.settings.theme;

  if (state.compact) {
    return (
      <div class="layout compact">
        <TimerPanel app={app} state={state} view="compact" />
      </div>
    );
  }
  return (
    <div class="layout">
      {state.notice && (
        <div class="notice" role="alert">
          <p>{noticeText(state.notice)}</p>
          {!savingIsOff(state.notice) && (
            <button type="button" onClick={() => app.dismissNotice()}>
              {strings.notice.dismiss}
            </button>
          )}
        </div>
      )}
      {page !== 'settings' && <UpdateLine app={app} update={state.update} onShow={() => setPage('settings')} />}
      <nav aria-label={strings.nav.label}>
        {PAGES.map((name) => (
          <button key={name} type="button" aria-current={page === name ? 'page' : undefined} onClick={() => setPage(name)}>
            {strings.nav[name]}
          </button>
        ))}
      </nav>
      {/* The key makes a new panel, so that nothing of one view is left in the other. */}
      <TimerPanel key={page === 'timer' ? 'full' : 'slim'} app={app} state={state} view={page === 'timer' ? 'full' : 'slim'} />
      {page !== 'timer' && (
        <main>
          {page === 'tasks' && <PresetsSection app={app} data={state.data} onLoaded={() => setPage('timer')} />}
          {page === 'history' && <HistorySection data={state.data} />}
          {page === 'settings' && <SettingsSection app={app} state={state} files={files} />}
        </main>
      )}
    </div>
  );
}

/** Then the notice stays, so that nobody works on without knowing. */
function savingIsOff(notice: Notice): boolean {
  return notice.type === 'copyFailed' || (notice.type === 'dataUnreadable' && notice.copy === null);
}

function noticeText(notice: Notice): string {
  switch (notice.type) {
    case 'saveFailed':
      return strings.notice.saveFailed;
    case 'copyFailed':
      return strings.notice.copyFailed;
    case 'dataUnreadable':
      return notice.copy === null ? strings.notice.unreadableNotMoved : strings.notice.unreadable(notice.copy);
  }
}
