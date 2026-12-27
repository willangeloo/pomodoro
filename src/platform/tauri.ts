import { Channel, invoke } from '@tauri-apps/api/core';
import type { DeviceEvent, PopupContent } from '../core/popup';
import type { Deps, UpdatePort } from '../core/ports';
import type { Platform, PopupLink } from './platform';

/** A failure here (a title that is not updated) must not disturb the timer. */
const ignore = (error: unknown) => console.warn(error);

const popup: Deps['popup'] = {
  open: (content) => invoke('popup_open', { content }),
  update: (content) => void invoke('popup_update', { content }).catch(ignore),
  close: () => void invoke('popup_close').catch(ignore),
};

const volume: Deps['volume'] = {
  lower: () => void invoke('lower_others').catch(ignore),
  restore: () => void invoke('restore').catch(ignore),
};

const updates: UpdatePort = {
  async check() {
    const found = await invoke<{ version: string; notes: string | null } | null>('update_check');
    return found && { version: found.version, notes: found.notes ?? '' };
  },
  async download(onProgress) {
    await invoke('update_download', { progress: new Channel<number | null>(onProgress) }).catch((error) => {
      throw new Error(String(error));
    });
  },
  cancel: () => void invoke('update_cancel').catch(ignore),
  install: () => invoke('update_install'),
};

/** The desktop app. Every command is in src-tauri/src. */
export async function connectTauri(): Promise<Platform> {
  let handler: (event: DeviceEvent) => void = () => undefined;
  // Not hidden, not minimised.
  let onScreen = true;
  let compact = false;
  const channel = new Channel<{ event: DeviceEvent; onScreen: boolean }>((message) => {
    onScreen = message.onScreen;
    handler(message.event);
  });
  const isWindows = await invoke<boolean>('connect', { channel });
  for (const type of ['focus', 'blur']) window.addEventListener(type, () => handler('windowChanged'));

  return {
    storage: {
      load: () => invoke<string | null>('load_data'),
      save: (contents) => invoke('save_data', { contents }),
      setAside: () => invoke<string>('set_aside_data'),
      keepCopy: (label) => invoke<string>('keep_copy', { label: `${label}-${stamp(new Date())}` }),
    },
    notifier: {
      show: (title, body) => invoke('notify', { title, body }),
    },
    window: {
      setTitle: (title) => void invoke('set_title', { title }).catch(ignore),
      setCompact: (on) => {
        compact = on;
        void invoke('set_compact', { compact }).catch(ignore);
      },
      isInFront: () => document.hasFocus() || (compact && onScreen),
    },
    files: {
      saveText: (name, contents) => invoke<boolean>('save_text_file', { name, contents }),
    },
    popup: isWindows ? popup : null,
    volume: isWindows ? volume : null,
    updates: isWindows ? updates : null,
    listen: (newHandler) => void (handler = newHandler),
    ready: () => {
      // The only link leads to the Releases page, which belongs in the browser.
      document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element && event.target.closest('a'))) return;
        event.preventDefault();
        void invoke('open_releases').catch(ignore);
      });
      // The browser's own menu has "Reload", which would interrupt a running block. Text fields keep
      // theirs for copy and paste.
      document.addEventListener('contextmenu', (event) => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      });
      void invoke('show_window').catch(ignore);
    },
  };
}

let drawnNumber = 0;

export const tauriPopup: PopupLink = {
  listen(show) {
    const channel = new Channel<{ number: number; content: PopupContent | null }>(({ number, content }) => {
      drawnNumber = number;
      show(content);
    });
    void invoke('popup_listen', { channel }).catch(ignore);
    return () => (channel.onmessage = () => undefined);
  },
  drawn: () => void invoke('popup_drawn', { number: drawnNumber }).catch(ignore),
  report: (event) => void invoke('popup_report', { event }).catch(ignore),
};

/** For file names, in UTC: 20261231-235959-123. */
function stamp(date: Date): string {
  return date.toISOString().replace(/[-:Z]/g, '').replace(/[T.]/g, '-');
}
