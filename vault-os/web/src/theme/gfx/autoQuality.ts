// Automatic quality of the 3D windows (PLAN 12.8), written by Claude Opus 5.5.
// - Loading: 30 frames are measured; a mean above 60 ms switches 3D off for the session.
// - "Auto": after 1 s of warm-up the mean frame time over 2 s decides; above 22 ms the window
//   drops one level and never climbs back. No measuring in the 3 s after a theme switch or a
//   camera cut, and only while frames come back to back (idle gaps of the demand loop and
//   single frames say nothing about speed).
// The level a window was lowered to holds for the whole session, also after reopening.
import { useSyncExternalStore } from 'react';
import type { GfxLevel } from './quality';
import type { CanvasKind } from './registry';

const RANK: readonly GfxLevel[] = ['off', 'low', 'medium', 'high'];
const LOAD_FRAMES = 30;
/** The first frames carry shader compilation and texture uploads. */
const LOAD_SKIP = 3;
const LOAD_LIMIT_MS = 60;
const WARMUP_MS = 1000;
const WINDOW_MS = 2000;
const LIMIT_MS = 22;
const PAUSE_MS = 3000;
/** Longer gaps between two frames are idle time of the demand loop. */
const GAP_MS = 250;
const MIN_SAMPLES = 8;

const caps = new Map<CanvasKind, GfxLevel>();
const listeners = new Set<() => void>();

function setCap(kind: CanvasKind, level: GfxLevel): void {
  caps.set(kind, level);
  for (const listener of listeners) listener();
}

/** Forgets every cap (tests). */
export function resetSessionCaps(): void {
  caps.clear();
  for (const listener of listeners) listener();
}

/** The level a window kind was lowered to in this session, or null. */
export function sessionCap(kind: CanvasKind): GfxLevel | null {
  return caps.get(kind) ?? null;
}

export function useSessionCap(kind: CanvasKind): GfxLevel | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => sessionCap(kind),
    () => null,
  );
}

/** The lower of a level and the session cap. */
export function capLevel(level: GfxLevel, cap: GfxLevel | null): GfxLevel {
  if (!cap) return level;
  return RANK.indexOf(cap) < RANK.indexOf(level) ? cap : level;
}

export interface MeterMode {
  /** Quality setting "Auto": may lower the level while running. */
  auto: boolean;
  /** Not forced by `?quality=`: the loading test may switch 3D off. */
  loadTest: boolean;
}

/** Measures the frames of one canvas. */
export class QualityMeter {
  private last = -1;
  private start = -1;
  private loaded: number[] = [];
  private samples: number[] = [];
  private windowStart = 0;
  private pausedUntil = 0;
  /** The canvas shows `data-quality-test="running"` until the loading test is done. */
  private element: HTMLElement | null = null;

  constructor(
    private readonly kind: CanvasKind,
    private mode: MeterMode,
    private level: GfxLevel,
  ) {}

  attach(element: HTMLElement | null): void {
    this.element = element;
    this.mark();
  }

  private get testing(): boolean {
    return this.mode.loadTest && this.loaded.length < LOAD_FRAMES + LOAD_SKIP;
  }

  private mark(): void {
    if (this.element) this.element.dataset.qualityTest = this.testing ? 'running' : 'done';
  }

  update(mode: MeterMode, level: GfxLevel): void {
    this.mode = mode;
    this.mark();
    if (level !== this.level) {
      this.level = level;
      this.restart();
    }
  }

  /** Theme switch or camera cut: no measuring for 3 s. */
  pause(now: number, ms = PAUSE_MS): void {
    this.pausedUntil = Math.max(this.pausedUntil, now + ms);
    this.samples = [];
  }

  /** Called for every drawn frame. True while the loading test needs another frame at once. */
  frame(now: number): boolean {
    const delta = this.last < 0 ? -1 : now - this.last;
    this.last = now;
    if (this.start < 0) this.start = now;

    if (this.mode.loadTest && this.loaded.length < LOAD_FRAMES + LOAD_SKIP) {
      if (delta > 0) this.loaded.push(delta);
      if (this.loaded.length === LOAD_FRAMES + LOAD_SKIP) {
        const measured = this.loaded.slice(LOAD_SKIP);
        const mean = measured.reduce((a, b) => a + b, 0) / measured.length;
        if (mean > LOAD_LIMIT_MS) setCap(this.kind, 'off');
        this.restart(now);
        this.mark();
        return false;
      }
      return true;
    }

    if (!this.mode.auto || delta <= 0 || delta > GAP_MS) return false;
    if (now < this.pausedUntil || now - this.start < WARMUP_MS) return false;
    if (this.samples.length === 0) this.windowStart = now;
    this.samples.push(delta);
    if (now - this.windowStart < WINDOW_MS) return false;
    if (this.samples.length >= MIN_SAMPLES) {
      const mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
      const rank = RANK.indexOf(this.level);
      // Auto never switches 3D off; that is only the result of the loading test.
      if (mean > LIMIT_MS && rank > 1) setCap(this.kind, RANK[rank - 1] as GfxLevel);
    }
    this.samples = [];
    return false;
  }

  private restart(now = -1): void {
    this.start = now;
    this.samples = [];
  }
}
