import { useState } from 'preact/hooks';
import type { App, Notice } from '../core/app';
import type { FilePort } from '../core/ports';
import { strings } from '../i18n';
import { HistorySection } from './HistorySection';
import { useAppState, useSpaceKey } from './hooks';
import { SettingsSection } from './SettingsSection';
import { TasksSection } from './TasksSection';
import { TimerPanel } from './TimerPanel';

const SECTIONS = ['tasks', 'history', 'settings'] as const;

export function AppView({ app, files }: { app: App; files: FilePort }) {
  const state = useAppState(app);
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('tasks');
  useSpaceKey(app);

  document.documentElement.dataset.theme = state.data.settings.theme;

  return (
    <div class={state.compact ? 'layout compact' : 'layout'}>
      {state.notice && !state.compact && (
        <div class="notice" role="alert">
          <p>{noticeText(state.notice)}</p>
          {/* Stays while nothing is being saved, so that nobody works on without knowing. */}
          {!(state.notice.type === 'dataUnreadable' && state.notice.copy === null) && (
            <button type="button" onClick={() => app.dismissNotice()}>
              {strings.notice.dismiss}
            </button>
          )}
        </div>
      )}
      <TimerPanel app={app} state={state} />
      {!state.compact && (
        <div class="content">
          <nav aria-label={strings.nav.label}>
            {SECTIONS.map((name) => (
              <button
                key={name}
                type="button"
                aria-current={section === name ? 'page' : undefined}
                onClick={() => setSection(name)}
              >
                {strings.nav[name]}
              </button>
            ))}
          </nav>
          <main>
            {section === 'tasks' && <TasksSection app={app} data={state.data} />}
            {section === 'history' && <HistorySection data={state.data} />}
            {section === 'settings' && <SettingsSection app={app} settings={state.data.settings} files={files} />}
          </main>
        </div>
      )}
    </div>
  );
}

function noticeText(notice: Notice): string {
  if (notice.type === 'saveFailed') return strings.notice.saveFailed;
  return notice.copy === null ? strings.notice.unreadableNotMoved : strings.notice.unreadable(notice.copy);
}
