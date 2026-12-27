import type { Platform, PopupLink } from './platform';

const KEY = 'pomodoro.data';

/** The browser version, used for development and tests. */
export const webPlatform: Platform = {
  storage: {
    load: async () => localStorage.getItem(KEY),
    save: async (text) => localStorage.setItem(KEY, text),
    setAside: async () => {
      const copy = `${KEY}.unreadable-${Date.now()}`;
      localStorage.setItem(copy, localStorage.getItem(KEY) ?? '');
      localStorage.removeItem(KEY);
      return copy;
    },
    keepCopy: async (label) => {
      let time = Date.now();
      while (localStorage.getItem(`${KEY}.${label}-${time}`) !== null) time++;
      const copy = `${KEY}.${label}-${time}`;
      localStorage.setItem(copy, localStorage.getItem(KEY) ?? '');
      return copy;
    },
  },
  notifier: {
    show: async (title, body) => {
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission !== 'granted') throw new Error('Notifications are blocked');
      new Notification(title, { body });
    },
  },
  window: {
    setTitle: (title) => void (document.title = title),
    setCompact: () => undefined,
    isInFront: () => true,
  },
  files: {
    saveText: async (name, contents) => {
      const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    },
  },
  popup: null,
  volume: null,
  updates: null,
  listen: () => undefined,
  ready: () => undefined,
};

declare global {
  interface Window {
    /** Set by tests before the page loads, in place of what only the desktop app has. */
    testDevice?: Partial<Pick<Platform, 'popup' | 'volume' | 'updates' | 'listen'>> & { isInFront?: () => boolean };
  }
}

export function browserPlatform(): Platform {
  const { isInFront = webPlatform.window.isInFront, ...device } = window.testDevice ?? {};
  return { ...webPlatform, ...device, window: { ...webPlatform.window, isInFront } };
}

export const webPopup: PopupLink = {
  listen(show) {
    const onMessage = ({ data }: MessageEvent) => {
      if (data && 'popup' in data) show(data.popup);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  },
  drawn: () => undefined,
  report: (detail) => void window.dispatchEvent(new CustomEvent('popup-event', { detail })),
};
