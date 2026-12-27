import type { DeviceEvent, PopupContent } from '../core/popup';
import type { Deps, FilePort, NotifierPort, StoragePort, WindowPort } from '../core/ports';

/** What differs between the desktop app and the browser. */
export interface Platform {
  storage: StoragePort;
  notifier: NotifierPort;
  window: WindowPort;
  files: FilePort;
  popup: Deps['popup'];
  volume: Deps['volume'];
  updates: Deps['updates'];
  /** What happens to the window, the tray icon and the small window. */
  listen(handler: (event: DeviceEvent) => void): void;
  /** Called once, when the first screen has been drawn. */
  ready(): void;
}

/** The small window's connection to the main window. */
export interface PopupLink {
  /** Null: slide away, then report `gone`. Returns the way to stop. */
  listen(show: (content: PopupContent | null) => void): () => void;
  /** The latest content is on the page. */
  drawn(): void;
  report(event: DeviceEvent | 'gone'): void;
}
