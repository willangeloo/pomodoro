import { useLayoutEffect, useState } from 'preact/hooks';
import type { App, AppState } from '../core/app';

/** The current state; draws the component again after every change. */
export function useAppState(app: App): AppState {
  const [, redraw] = useState({});
  useLayoutEffect(() => app.subscribe(() => redraw({})), [app]);
  return app.state;
}

const TEXT_FIELDS = 'textarea, input:not([type=radio], [type=file])';

/** Space starts or pauses, except while typing or in a dialog. Buttons are activated with Enter. */
export function useSpaceKey(app: App): void {
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest(TEXT_FIELDS)) return;
      if (document.querySelector('dialog[open]')) return;
      // Without this, Space would also press the focused button.
      event.preventDefault();
      if (event.type === 'keydown' && !event.repeat) app.toggle();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [app]);
}
