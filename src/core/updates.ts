import type { UpdatePort } from './ports';

interface Found {
  version: string;
  /** Plain text. */
  notes: string;
  /** Found by the check at the start of the app, not by a click. */
  automatic: boolean;
}

export type UpdateState =
  | { phase: 'idle' | 'checking' | 'latest' | 'checkFailed' }
  | ({ phase: 'available' | 'downloadFailed' | 'unverified' } & Found)
  /** progress: 0 to 1, or null when the size is not known. */
  | ({ phase: 'downloading'; progress: number | null } & Found)
  | ({ phase: 'ready' | 'installing' | 'saveFailed' | 'installFailed' } & Found);

/** The steps from looking for a new version to installing it. No method ever rejects. */
export class Updates {
  /** The download that counts; an earlier one may still report something. */
  private download: object | null = null;

  constructor(
    private readonly port: UpdatePort,
    private readonly get: () => UpdateState,
    private readonly set: (state: UpdateState) => void,
  ) {}

  /** An automatic check says nothing unless it finds a new version. `onStart` runs only if it does start. */
  async check(automatic: boolean, onStart: () => void): Promise<void> {
    if (['checking', 'downloading', 'ready', 'installing', 'saveFailed', 'installFailed'].includes(this.get().phase)) return;
    this.set({ phase: 'checking' });
    onStart();
    try {
      const found = await this.port.check();
      if (found) this.set({ phase: 'available', version: found.version, notes: found.notes, automatic });
      else this.set({ phase: automatic ? 'idle' : 'latest' });
    } catch {
      this.set({ phase: automatic ? 'idle' : 'checkFailed' });
    }
  }

  async startDownload(): Promise<void> {
    const state = this.get();
    if (state.phase !== 'available' && state.phase !== 'downloadFailed') return;
    const { version, notes, automatic } = state;
    const found = { version, notes, automatic };
    const mine = (this.download = {});
    const report = (next: UpdateState) => {
      if (this.download === mine) this.set(next);
    };
    report({ phase: 'downloading', ...found, progress: null });
    try {
      await this.port.download((progress) => report({ phase: 'downloading', ...found, progress }));
      report({ phase: 'ready', ...found });
    } catch (error) {
      const unverified = error instanceof Error && error.message === 'unverified';
      report({ phase: unverified ? 'unverified' : 'downloadFailed', ...found });
    }
    if (this.download === mine) this.download = null;
  }

  cancel(): void {
    const state = this.get();
    if (state.phase !== 'downloading') return;
    this.download = null;
    this.port.cancel();
    const { version, notes, automatic } = state;
    this.set({ phase: 'available', version, notes, automatic });
  }

  /** `prepare` resolves to false when the data could not be saved. */
  async install(prepare: () => Promise<boolean>): Promise<void> {
    const state = this.get();
    if (state.phase !== 'ready' && state.phase !== 'saveFailed' && state.phase !== 'installFailed') return;
    this.set({ ...state, phase: 'installing' });
    if (!(await prepare())) return this.set({ ...state, phase: 'saveFailed' });
    try {
      await this.port.install();
    } catch {
      this.set({ ...state, phase: 'installFailed' });
    }
  }
}
