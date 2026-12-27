import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { DeviceEvent, PopupContent } from '../core/popup';
import { formatTime } from '../core/timer';
import { strings } from '../i18n';
import type { PopupLink } from '../platform/platform';
import { once } from './once';

/** The same as the animation in styles.css. */
const SLIDE_MS = 200;

/** The page of the small window. Shows what the main window sends and reports what the user does. */
export function PopupWindow({ link }: { link: PopupLink }) {
  const [content, setContent] = useState<PopupContent | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** The latest message, which may not be drawn yet. */
  const latest = useRef<PopupContent | null>(null);

  useEffect(
    () =>
      link.listen((next) => {
        latest.current = next;
        if (next) setContent(next);
        setLeaving(next === null);
      }),
    [link],
  );

  useLayoutEffect(() => {
    if (content && !leaving) link.drawn();
  }, [link, content, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const gone = () => {
      if (latest.current) return; // Something new came in the last moment.
      setContent(null);
      setLeaving(false);
      link.report('gone');
    };
    const timeout = setTimeout(gone, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SLIDE_MS);
    return () => clearTimeout(timeout);
  }, [link, leaving]);

  if (!content) return null;
  document.documentElement.dataset.theme = content.theme;
  return <Panel key={content.view} content={content} leaving={leaving} report={link.report} />;
}

interface PanelProps {
  content: PopupContent;
  leaving: boolean;
  report: (event: DeviceEvent) => void;
}

function Panel({ content, leaving, report }: PanelProps) {
  const { view, kind, alert } = content;
  const inside = useRef(false);
  const pointer = (now: boolean) => {
    if (inside.current === now) return;
    inside.current = now;
    report(now ? 'popupEnter' : 'popupLeave');
  };
  return (
    <section
      class={`timer popup ${leaving ? 'leaving' : ''}`}
      data-testid="popup"
      data-view={view}
      data-kind={alert?.ended ?? kind}
      aria-label={strings.appName}
      onPointerEnter={() => pointer(true)}
      // The window can appear under a pointer that is already there.
      onPointerMove={() => pointer(true)}
      onPointerLeave={() => pointer(false)}
    >
      {view === 'timeUp' && alert ? (
        <TimeUp content={content} report={report} />
      ) : (
        <Player content={content} report={report} />
      )}
    </section>
  );
}

type ViewProps = Pick<PanelProps, 'content' | 'report'>;

function Player({ content, report }: ViewProps) {
  const t = strings.timer;
  const { kind, status, timeLeft, run, doneInRun, plannedBlocks, delayMinutes, canDelay, canQuickBreak } = content;
  return (
    <>
      <header class="popup-header">
        <h1 data-testid="block-type">{strings.block[kind]}</h1>
        <p class="run" data-testid="run-count">
          {t.run(run, doneInRun, plannedBlocks)}
        </p>
      </header>
      <p class="time" role="timer" aria-label={t.timeLeft} data-testid="time">
        {timeLeft}
      </p>
      <div class="popup-actions">
        <Action main label={{ idle: t.start, running: t.pause, paused: t.resume }[status]} onClick={() => report('toggle')} />
        <Action label={t.delay(delayMinutes)} enabled={canDelay} onClick={() => report('delay')} />
        <Action label={t.quickBreak} enabled={canQuickBreak} onClick={() => report('quickBreak')} />
        <Action label={t.leap} onClick={() => report('leap')} />
      </div>
    </>
  );
}

function TimeUp({ content, report }: ViewProps) {
  const t = strings.alert;
  const alert = content.alert!;
  return (
    <>
      <div role="alert" class="popup-message">
        <h1>{t.title(strings.block[alert.ended])}</h1>
        <p>{t.body(strings.block[alert.next], formatTime(alert.nextMs))}</p>
      </div>
      <div class="popup-actions">
        {content.canStartNext && <Action main label={t.startNext} onClick={() => report('startNext')} />}
        <Action
          label={strings.timer.delay(content.delayMinutes)}
          enabled={content.canDelay}
          onClick={() => report('delay')}
        />
        <Action label={t.close} onClick={() => report('close')} />
      </div>
    </>
  );
}

function Action(props: { label: string; onClick: () => void; enabled?: boolean; main?: boolean }) {
  const { label, onClick, enabled = true, main = false } = props;
  return (
    <button
      type="button"
      class={main ? 'main-action' : undefined}
      aria-disabled={!enabled}
      onClick={once(() => enabled && onClick())}
    >
      {label}
    </button>
  );
}
