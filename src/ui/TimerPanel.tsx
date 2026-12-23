import type { App, AppState } from '../core/app';
import { formatTime } from '../core/timer';
import { strings } from '../i18n';

const t = strings.timer;

/** Ignores the second click of a double click, which would pause at once or skip two blocks. */
const once = (action: () => void) => (event: MouseEvent) => {
  if (event.detail <= 1) action();
};

export function TimerPanel({ app, state }: { app: App; state: AppState }) {
  const { timer, settings, tasks, activeTaskId } = state.data;
  const task = tasks.find((candidate) => candidate.id === activeTaskId);
  const total = settings.longBreakInterval;
  const done = timer.completedInCycle;
  const mainAction = { idle: t.start, running: t.pause, paused: t.resume }[timer.status];

  return (
    <section class="timer" data-kind={timer.kind} aria-label={t.region}>
      <header class="timer-strip">
        <h1 data-testid="block-type">{strings.block[timer.kind]}</h1>
        <p class="cycle">
          <span class="dots" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} class={i < done ? 'dot filled' : 'dot'} />
            ))}
          </span>
          <span data-testid="cycle-count" title={t.cycleLabel(done, total)}>
            {t.cycle(done, total)}
          </span>
        </p>
      </header>

      <div class="timer-body">
        <p class="time" role="timer" aria-label={t.timeLeft} data-testid="time">
          {app.timeLeft}
        </p>
        <p class="current-task" data-testid="current-task">
          {task ? t.workingOn(task.name) : t.noTask}
        </p>
        <div class="timer-actions">
          <button type="button" class="main-action" onClick={once(() => app.toggle())}>
            {mainAction}
          </button>
          {!state.compact && (
            <>
              <button type="button" onClick={once(() => app.skip())}>
                {t.skip}
              </button>
              <button type="button" onClick={() => app.reset()}>
                {t.reset}
              </button>
            </>
          )}
          <button type="button" class="compact-toggle" onClick={() => app.setCompact(!state.compact)}>
            {state.compact ? t.exitCompact : t.compact}
          </button>
        </div>
        {!state.compact && <p class="hint">{t.spaceHint}</p>}
      </div>

      {state.alert && (
        <div class="block-alert" role="alert">
          <p>
            <strong>{strings.alert.title(strings.block[state.alert.ended])}</strong>{' '}
            <span>{strings.alert.body(strings.block[state.alert.next], formatTime(state.alert.nextMs))}</span>
          </p>
          <button type="button" onClick={() => app.dismissAlert()}>
            {strings.alert.dismiss}
          </button>
        </div>
      )}
    </section>
  );
}
