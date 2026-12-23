import type { App } from '../core/app';

const IDLE_MS = 30_000;

/** Calls `app.tick()` four times a second while a block runs, and now and then when it does not. */
export function startTicker(app: App): void {
  const worker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' });
  const tick = () => app.tick();
  worker.onmessage = tick;
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, IDLE_MS);

  let running = false;
  app.subscribe(() => {
    const now = app.state.data.timer.status === 'running';
    if (now === running) return;
    running = now;
    worker.postMessage(running);
  });
}
