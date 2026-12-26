import { useId } from 'preact/hooks';
import type { App, AppState } from '../core/app';
import { strings } from '../i18n';
import { BlockAlert } from './BlockAlert';
import { once } from './once';
import { useEndBlock } from './useEndBlock';

const t = strings.timer;

interface Props {
  app: App;
  state: AppState;
  /** Everything on the Timer page; a slim bar on the other pages; or the compact window. */
  view: 'full' | 'slim' | 'compact';
}

export function TimerPanel({ app, state, view }: Props) {
  const { timer } = state.data;
  const { run, doneInRun } = timer;

  const time = (
    <p class="time" role="timer" aria-label={t.timeLeft} data-testid="time">
      {app.timeLeft}
    </p>
  );
  const mainButton = (
    <button type="button" class="main-action" onClick={once(() => app.toggle())}>
      {{ idle: t.start, running: t.pause, paused: t.resume }[timer.status]}
    </button>
  );

  return (
    <section class={`timer ${view}`} data-kind={timer.kind} aria-label={t.region}>
      <header class="timer-strip">
        <h1 data-testid="block-type">{strings.block[timer.kind]}</h1>
        {view === 'slim' && time}
        <p class="run" data-testid="run-count" title={t.runLabel(run, doneInRun, app.plannedBlocks)}>
          {t.run(run, doneInRun, app.plannedBlocks)}
        </p>
        {view === 'slim' && mainButton}
      </header>
      {view !== 'slim' && (
        <div class="timer-body">
          {time}
          <p class="current-preset" data-testid="current-preset">
            {app.preset?.name ?? t.noPresetLoaded}
          </p>
          {view === 'full' ? (
            <Controls app={app} state={state} mainButton={mainButton} />
          ) : (
            <div class="timer-actions">
              {mainButton}
              <button type="button" onClick={once(() => app.setCompact(false))}>
                {t.exitCompact}
              </button>
            </div>
          )}
        </div>
      )}
      <BlockAlert app={app} state={state} />
    </section>
  );
}

function Controls({ app, state, mainButton }: Omit<Props, 'view'> & { mainButton: preact.JSX.Element }) {
  const { timer, settings, profiles, activeProfileId } = state.data;
  const { focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakInterval: interval } = app.profile;
  const endBlock = useEndBlock(app);
  const id = useId();

  const button = (label: string, action: () => void, enabled = true, title?: string) => (
    <button type="button" aria-disabled={!enabled} title={title} onClick={once(() => enabled && action())}>
      {label}
    </button>
  );

  return (
    <>
      <p class="dots" data-testid="long-break-dots" title={t.towardsLongBreak(timer.completedInCycle, interval)}>
        <span class="visually-hidden">{t.towardsLongBreak(timer.completedInCycle, interval)}</span>
        {Array.from({ length: interval }, (_, i) => (
          <span key={i} aria-hidden="true" class={i < timer.completedInCycle ? 'dot filled' : 'dot'} />
        ))}
      </p>

      <div class="timer-actions">
        {mainButton}
        {/* Not a real checkbox: Space has to start the timer, also right after a click here. */}
        <button
          type="button"
          role="checkbox"
          class="checkbox"
          aria-checked={settings.shortStart}
          aria-disabled={!timer.fresh}
          title={t.shortStartHint(shortBreakMinutes)}
          onClick={once(() => app.setShortStart(!settings.shortStart))}
        >
          <span class="box" aria-hidden="true" />
          {t.shortStart}
        </button>
      </div>
      <div class="timer-actions">
        {button(t.delay(settings.delayMinutes), () => app.delay(), app.canDelay)}
        {button(t.quickBreak, () => app.quickBreak(), app.canQuickBreak)}
        {button(t.leap, () => app.leap(), true, t.leapHint)}
        {button(t.reset, () => app.reset())}
      </div>

      <div class="timer-options">
        <div class="field">
          <label for={id}>{t.profile}</label>
          <select id={id} value={activeProfileId} onChange={(event) => app.selectProfile(event.currentTarget.value)}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <p class="hint">{t.profileDetails(focusMinutes, shortBreakMinutes, longBreakMinutes)}</p>
        </div>
        <div class="button-row">
          {button(t.newRun, () => endBlock.ask(() => app.newRun()))}
          {button(t.noPreset, () => endBlock.ask(() => app.loadPreset(null)), app.preset !== null)}
          {button(t.compact, () => app.setCompact(true))}
        </div>
      </div>
      <p class="hint">{t.spaceHint}</p>
      {endBlock.dialog}
    </>
  );
}
