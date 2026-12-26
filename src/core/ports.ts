import type { PopupContent } from './popup';

/** Everything the core needs from the device. Each platform supplies its own implementation. */

export interface StoragePort {
  /** The saved text, or null when nothing was saved yet. Rejects when it cannot be read. */
  load(): Promise<string | null>;
  save(text: string): Promise<void>;
  /** Moves the unreadable data out of the way without deleting it; resolves to where the copy is. */
  setAside(): Promise<string>;
  /** Copies the saved text, with `label` in the copy's name; never replaces an earlier copy. Resolves to where it is. */
  keepCopy(label: string): Promise<string>;
}

export interface NotifierPort {
  /** Rejects when the system does not allow notifications. */
  show(title: string, body: string): Promise<void>;
}

export interface SoundPort {
  play(): void;
}

export interface WindowPort {
  setTitle(title: string): void;
  /** Small always-on-top window when true, normal window when false. */
  setCompact(compact: boolean): void;
  /** The Pomodoro window is in use, or the compact window is on screen: the user sees the time anyway. */
  isInFront(): boolean;
}

export interface FilePort {
  /** Lets the user save a text file. Resolves to false when the user cancels. */
  saveText(suggestedName: string, contents: string): Promise<boolean>;
}

/** The volume of the other programs. */
export interface VolumePort {
  lower(): void;
  restore(): void;
}

/** The small window next to the clock. */
export interface PopupPort {
  /** Shows a view, in place of the one on screen. Rejects when it cannot be shown. */
  open(content: PopupContent): Promise<void>;
  /** New content for the view on screen. */
  update(content: PopupContent): void;
  close(): void;
}

export interface UpdatePort {
  /** Resolves to null when the app is up to date. */
  check(): Promise<{ version: string; notes: string } | null>;
  /**
   * Downloads the version found last. Rejects with the message `unverified` when the file is not the one
   * that was announced. `onProgress` gets 0 to 1, or null when the size is not known.
   */
  download(onProgress: (fraction: number | null) => void): Promise<void>;
  /** Makes `download` reject. */
  cancel(): void;
  /** Closes the app and installs. Comes back only when that did not work: rejects. */
  install(): Promise<void>;
}

/** Null: not on this system. */
export interface Deps {
  now(): number;
  newId(): string;
  storage: StoragePort;
  notifier: NotifierPort;
  sound: SoundPort;
  window: WindowPort;
  popup: PopupPort | null;
  volume: VolumePort | null;
  updates: UpdatePort | null;
}
