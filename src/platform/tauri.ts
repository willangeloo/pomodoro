import { invoke } from '@tauri-apps/api/core';
import type { Platform } from './platform';

/** A failure here (a title that is not updated) must not disturb the timer. */
const ignore = (error: unknown) => console.warn(error);

/** The desktop app. Every command is in src-tauri/src/lib.rs. */
export const tauriPlatform: Platform = {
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
    setCompact: (compact) => void invoke('set_compact', { compact }).catch(ignore),
  },
  files: {
    saveText: (name, contents) => invoke<boolean>('save_text_file', { name, contents }),
  },
  ready: () => {
    // The browser's own menu has "Reload", which would interrupt a running block. Text fields keep
    // theirs for copy and paste.
    document.addEventListener('contextmenu', (event) => {
      if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
    });
    void invoke('show_window').catch(ignore);
  },
};

/** For file names, in UTC: 20261231-235959-123. */
function stamp(date: Date): string {
  return date.toISOString().replace(/[-:Z]/g, '').replace(/[T.]/g, '-');
}
