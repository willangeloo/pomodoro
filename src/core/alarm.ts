import type { SoundPort, VolumePort } from './ports';

const REPEAT_MS = 5000;
const REPEAT_LIMIT_MS = 120_000;
/** A little longer than the sound itself. */
const ONCE_MS = 1500;

/** The sound at the end of a block. Has no timers: `tick` has to be called. */
export class Alarm {
  private playing: { nextAt: number; stopAt: number } | null = null;
  private lowered = false;

  constructor(
    private readonly sound: SoundPort,
    private readonly volume: VolumePort | null,
  ) {}

  get active(): boolean {
    return this.playing !== null;
  }

  start(now: number, { repeat, lower }: { repeat: boolean; lower: boolean }): void {
    if (lower && !this.lowered) {
      this.lowered = true;
      quietly(() => this.volume?.lower());
    }
    this.playing = { nextAt: repeat ? now + REPEAT_MS : Infinity, stopAt: now + (repeat ? REPEAT_LIMIT_MS : ONCE_MS) };
    this.play();
  }

  tick(now: number): void {
    if (!this.playing) return;
    if (now >= this.playing.stopAt) return this.stop();
    if (now < this.playing.nextAt) return;
    // After a late call the missed ones are left out.
    while (this.playing.nextAt <= now) this.playing.nextAt += REPEAT_MS;
    this.play();
  }

  stop(): void {
    this.playing = null;
    if (!this.lowered) return;
    this.lowered = false;
    quietly(() => this.volume?.restore());
  }

  /** The clock was moved back: everything planned moves with it. */
  shift(ms: number): void {
    if (!this.playing) return;
    this.playing.nextAt += ms;
    this.playing.stopAt += ms;
  }

  private play(): void {
    quietly(() => this.sound.play());
  }
}

/** Without an audio device, what is on screen remains. */
function quietly(action: () => void): void {
  try {
    action();
  } catch {
    // Nothing to do.
  }
}
