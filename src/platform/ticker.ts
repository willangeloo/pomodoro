import type { App } from '../core/app';

const IDLE_MS = 30_000;

/** Calls `app.tick()` as often as the app wants it, and now and then when it does not. */
export function startTicker(app: App): void {
  const worker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' });
  let current = 0;
  const follow = () => {
    if (app.tickMs === current) return;
    current = app.tickMs;
    worker.postMessage(current);
  };
  const tick = () => {
    app.tick();
    follow();
  };
  worker.onmessage = tick;
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, IDLE_MS);
  app.subscribe(follow);
}
