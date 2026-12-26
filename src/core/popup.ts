import type { BlockAlert } from './app';
import type { PopupPort } from './ports';
import type { BlockKind, Theme, TimerState, TimerStatus } from './types';

/** What the small window next to the clock can show. A later one replaces an earlier one. */
export type PopupView = 'mini' | 'balloon' | 'timeUp';

export interface PopupContent {
  view: PopupView;
  theme: Theme;
  kind: BlockKind;
  status: TimerStatus;
  timeLeft: string;
  run: number;
  doneInRun: number;
  plannedBlocks: number;
  delayMinutes: number;
  canDelay: boolean;
  canQuickBreak: boolean;
  /** Only for "Time's up". */
  alert: BlockAlert | null;
  canStartNext: boolean;
}

/** What happens outside the main window: to the window itself, the tray icon and the small window. */
export type DeviceEvent =
  | 'windowChanged'
  | 'hiddenToTray'
  | 'trayEnter'
  | 'trayLeave'
  | 'popupEnter'
  | 'popupLeave'
  | 'toggle'
  | 'leap'
  | 'delay'
  | 'quickBreak'
  | 'startNext'
  | 'close';

const MINI_DELAY_MS = 300;
const LEAVE_MS = 500;
const TIME_UP_MS = 10_000;
const LONG_BLOCK_MS = 10 * 60_000;
const HALF_MINUTE_MS = 30_000;

/** What is left of a block when its balloon appears: 5%, rounded up to a half minute. */
export function balloonAt(plannedMs: number): number {
  return Math.ceil(plannedMs / 20 / HALF_MINUTE_MS) * HALF_MINUTE_MS;
}

/** Decides what the small window shows and when. Has no timers: `tick` has to be called. */
export class SmallWindow {
  /** When "Time's up" and the balloon close by themselves; Infinity: they do not. */
  private timeUpUntil: number | null = null;
  private balloonUntil: number | null = null;
  private miniOpen = false;
  /** When the mini-player opens or closes because of where the pointer is. */
  private miniChangeAt: number | null = null;
  private onIcon = false;
  private onWindow = false;
  /** True until the balloon of this block has had its chance. */
  private balloonWaits = false;
  private shown: PopupView | null = null;
  private lastContent = '';

  constructor(
    private readonly port: PopupPort,
    private readonly content: (view: PopupView) => PopupContent,
    private readonly timeUpFailed: () => void,
  ) {}

  get view(): PopupView | null {
    if (this.timeUpUntil !== null) return 'timeUp';
    if (this.balloonUntil !== null) return 'balloon';
    return this.miniOpen ? 'mini' : null;
  }

  /** How often `tick` has to be called because of this window. */
  get tickMs(): 0 | 50 | 250 {
    if (this.miniChangeAt !== null) return 50;
    const until = this.timeUpUntil ?? this.balloonUntil;
    return until !== null && until !== Infinity ? 250 : 0;
  }

  showTimeUp(now: number, closesByItself: boolean): void {
    this.balloonUntil = null;
    this.timeUpUntil = closesByItself ? now + TIME_UP_MS : Infinity;
    this.render();
  }

  /** Nothing to announce any more. Does not draw. */
  dropAnnouncements(): void {
    this.timeUpUntil = null;
    this.balloonUntil = null;
  }

  dropTimeUp(): void {
    this.timeUpUntil = null;
  }

  /** `wanted`: the balloon may appear now if its moment has come. If it may not, it does not come later. */
  watchBlock(block: TimerState, remainingMs: number, now: number, wanted: () => boolean): void {
    if (remainingMs > balloonAt(block.plannedMs)) {
      this.balloonWaits = true;
    } else if (this.balloonWaits && block.status === 'running') {
      this.balloonWaits = false;
      if (remainingMs > 0 && block.kind !== 'shortStart' && wanted()) {
        this.balloonUntil = now + (block.plannedMs <= LONG_BLOCK_MS ? 5000 : 10_000);
      }
    }
  }

  pointer(event: 'trayEnter' | 'trayLeave' | 'popupEnter' | 'popupLeave', now: number): void {
    const inside = event.endsWith('Enter');
    if (event.startsWith('tray')) this.onIcon = inside;
    else this.onWindow = inside && this.shown !== null;
    if (event === 'popupLeave') {
      this.timeUpUntil &&= Math.max(this.timeUpUntil, now + LEAVE_MS);
      this.balloonUntil &&= Math.max(this.balloonUntil, now + LEAVE_MS);
    }
    this.planMini(now);
  }

  tick(now: number): void {
    if (!this.onWindow) {
      if (this.timeUpUntil !== null && now >= this.timeUpUntil) this.timeUpUntil = null;
      if (this.balloonUntil !== null && now >= this.balloonUntil) this.balloonUntil = null;
    }
    if (this.miniChangeAt !== null && now >= this.miniChangeAt) {
      this.miniOpen = !this.miniOpen;
      this.miniChangeAt = null;
    }
    this.render();
  }

  /** The clock was moved back: everything planned moves with it. */
  shift(ms: number): void {
    this.timeUpUntil &&= this.timeUpUntil + ms;
    this.balloonUntil &&= this.balloonUntil + ms;
    this.miniChangeAt &&= this.miniChangeAt + ms;
  }

  /** Shows the present state, if it differs from what is on screen. */
  render(): void {
    if (this.shown !== null && this.view !== this.shown) {
      // After any view, the mini-player opens or stays only if the pointer is on the icon now.
      this.miniOpen = this.onIcon;
      this.miniChangeAt = null;
    }
    const { view } = this;
    if (view === null) {
      if (this.shown !== null) this.port.close();
      this.shown = null;
      this.onWindow = false;
      return;
    }
    const content = this.content(view);
    const text = JSON.stringify(content);
    if (view === this.shown) {
      if (text !== this.lastContent) this.port.update(content);
    } else {
      this.shown = view;
      // The pointer has to be reported again for the new view.
      this.onWindow = false;
      this.open(content);
    }
    this.lastContent = text;
  }

  private open(content: PopupContent): void {
    const { view } = content;
    const failed = () => {
      if (this.shown !== view) return;
      this.shown = null;
      if (view === 'timeUp') {
        this.timeUpUntil = null;
        this.timeUpFailed();
      }
      if (view === 'balloon') this.balloonUntil = null;
      if (view === 'mini') this.miniOpen = false;
    };
    try {
      this.port.open(content).catch(failed);
    } catch {
      failed();
    }
  }

  private planMini(now: number): void {
    const wanted = this.miniOpen ? this.onIcon || this.onWindow : this.onIcon;
    if (wanted === this.miniOpen) this.miniChangeAt = null;
    else this.miniChangeAt ??= now + (wanted ? MINI_DELAY_MS : LEAVE_MS);
  }
}
