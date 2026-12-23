import type { FilePort, NotifierPort, StoragePort, WindowPort } from '../core/ports';

/** What differs between the desktop app and the browser. */
export interface Platform {
  storage: StoragePort;
  notifier: NotifierPort;
  window: WindowPort;
  files: FilePort;
  /** Called once, when the first screen has been drawn. */
  ready(): void;
}
