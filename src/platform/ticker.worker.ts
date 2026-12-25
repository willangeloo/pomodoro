// Timers in a worker keep running when the window is hidden or minimised; timers in the page may be
// slowed down to once a minute. The message only means "look at the clock now".
let interval: ReturnType<typeof setInterval> | undefined;

self.onmessage = (event: MessageEvent<boolean>) => {
  clearInterval(interval);
  if (event.data) interval = setInterval(() => self.postMessage(null), 250);
};
