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
}

export interface FilePort {
  /** Lets the user save a text file. Resolves to false when the user cancels. */
  saveText(suggestedName: string, contents: string): Promise<boolean>;
}

export interface Deps {
  now(): number;
  newId(): string;
  storage: StoragePort;
  notifier: NotifierPort;
  sound: SoundPort;
  window: WindowPort;
}
