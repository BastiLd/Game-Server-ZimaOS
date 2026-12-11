// Time-based tweens on named channels. The scene runs with frameloop "demand": as long as
// a channel moves, the frame callback asks for the next frame.

export type Ease = (t: number) => number;
export const linear: Ease = (t) => t;
export const easeInOutCubic: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutCubic: Ease = (t) => 1 - (1 - t) ** 3;

interface Channel {
  value: number;
  from: number;
  to: number;
  elapsed: number;
  duration: number;
  ease: Ease;
  resolve: ((finished: boolean) => void) | null;
}

export class Timeline {
  private readonly channels = new Map<string, Channel>();

  /**
   * `wake` asks for a frame. A tween that starts from an awaited continuation begins after
   * the frame callback has already reported "nothing moves", so the loop has to be woken.
   */
  constructor(private readonly wake: () => void = () => undefined) {}

  get(key: string, fallback = 0): number {
    return this.channels.get(key)?.value ?? fallback;
  }

  /** True while the channel is between two values. */
  moving(key: string): boolean {
    return Boolean(this.channels.get(key)?.resolve);
  }

  /** Jumps to a value and ends a running tween of this channel. */
  set(key: string, value: number): void {
    const channel = this.channels.get(key);
    channel?.resolve?.(false);
    this.channels.set(key, {
      value,
      from: value,
      to: value,
      elapsed: 0,
      duration: 0,
      ease: linear,
      resolve: null,
    });
    this.wake();
  }

  /**
   * Moves a channel to a target. Resolves with true at the end, with false when another
   * tween or a jump took the channel over. `start` is the value of a channel that is new.
   */
  to(key: string, target: number, ms: number, ease: Ease = easeInOutCubic, start = 0): Promise<boolean> {
    const before = this.channels.get(key);
    before?.resolve?.(false);
    const from = before?.value ?? start;
    if (ms <= 0 || from === target) {
      this.channels.set(key, {
        value: target,
        from: target,
        to: target,
        elapsed: 0,
        duration: 0,
        ease: linear,
        resolve: null,
      });
      this.wake();
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      this.channels.set(key, { value: from, from, to: target, elapsed: 0, duration: ms, ease, resolve });
      this.wake();
    });
  }

  /** Removes channels by prefix (the sheets of a folder that went back). */
  clear(prefix: string): void {
    for (const [key, channel] of this.channels) {
      if (!key.startsWith(prefix)) continue;
      channel.resolve?.(false);
      this.channels.delete(key);
    }
  }

  keys(prefix: string): string[] {
    return [...this.channels.keys()].filter((key) => key.startsWith(prefix));
  }

  /** Advances all channels. Returns true while something still moves. */
  step(ms: number): boolean {
    let moving = false;
    for (const channel of this.channels.values()) {
      if (!channel.resolve) continue;
      channel.elapsed += ms;
      const t = Math.min(1, channel.elapsed / channel.duration);
      channel.value = channel.from + (channel.to - channel.from) * channel.ease(t);
      if (t >= 1) {
        const { resolve } = channel;
        channel.resolve = null;
        channel.value = channel.to;
        resolve(true);
      } else moving = true;
    }
    return moving;
  }
}
