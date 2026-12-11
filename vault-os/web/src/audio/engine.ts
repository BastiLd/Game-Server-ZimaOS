// WebAudio engine (PLAN 7): one AudioContext that starts on the first user
// interaction, a master volume, a limiter, at most eight voices and a small
// random pitch offset when the same sound repeats quickly.
import { create } from 'zustand';
import type { ThemeName } from '@/config/brand';
import { useThemeStore } from '@/theme/store';
import {
  RECIPES,
  SOUND_IDS,
  trimGain,
  type Kit,
  type NoiseSpec,
  type SoundId,
  type ToneSpec,
} from './recipes';

export type { SoundId } from './recipes';
export { SOUND_IDS } from './recipes';

const STORAGE_KEY = 'vaultos.volume';
const DEFAULT_VOLUME = 0.4;
const MAX_VOICES = 8;

/** (Opus 5.5) Level of one recipe: peak sample and loudest 50 ms RMS. */
export interface SoundLevel {
  id: SoundId;
  theme: ThemeName;
  peak: number;
  rms: number;
}

export interface PlayOptions {
  /** Target length in seconds for sounds that follow an animation (drawer, page flip). */
  duration?: number;
  /** Extra gain factor 0..1 for this one sound. */
  volume?: number;
  /** Force a theme (the styleguide plays all three). */
  theme?: ThemeName;
}

interface AudioState {
  volume: number;
  muted: boolean;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  hydrate: () => void;
}

export const useAudioStore = create<AudioState>((set) => ({
  volume: DEFAULT_VOLUME,
  muted: false,
  setVolume: (volume) => {
    const v = Math.min(1, Math.max(0, volume));
    try {
      window.localStorage.setItem(STORAGE_KEY, String(v));
    } catch {
      /* not remembered when storage is blocked */
    }
    set({ volume: v });
    engine.applyVolume();
  },
  setMuted: (muted) => {
    set({ muted });
    engine.applyVolume();
  },
  hydrate: () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const v = raw === null ? NaN : Number(raw);
      if (Number.isFinite(v) && v >= 0 && v <= 1) set({ volume: v });
    } catch {
      /* keep the default */
    }
  },
}));

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Small deterministic generator so offline measurements are repeatable.
  let s = 88492;
  for (let i = 0; i < data.length; i += 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    data[i] = (s / 0xffffffff) * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

/** Builds the scheduling helpers for one voice. Returns the kit and a getter for the voice length. */
function createKit(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  rate: number,
  duration: number | undefined,
) {
  let end = 0;
  const env = (gain: GainNode, start: number, d: number, g: number, a: number) => {
    const attack = Math.min(a, d * 0.5);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(g, 0.0002), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + d);
  };
  const kit: Kit = {
    tone: ({ type = 'sine', f, f2, t = 0, d, g, a = 0.003 }: ToneSpec) => {
      const start = t0 + t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f * rate, start);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2 * rate, start + d);
      env(gain, start, d, g, a);
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + d + 0.02);
      end = Math.max(end, t + d + 0.02);
    },
    noise: ({ t = 0, d, g, a = 0.002, filter = 'bandpass', f = 1000, f2, q = 1 }: NoiseSpec) => {
      const start = t0 + t;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.loop = true;
      const biquad = ctx.createBiquadFilter();
      biquad.type = filter;
      biquad.Q.value = q;
      biquad.frequency.setValueAtTime(f * rate, start);
      if (f2) biquad.frequency.exponentialRampToValueAtTime(f2 * rate, start + d);
      const gain = ctx.createGain();
      env(gain, start, d, g, a);
      src.connect(biquad).connect(gain).connect(out);
      src.start(start, (start * 0.37) % 1.5);
      src.stop(start + d + 0.02);
      end = Math.max(end, t + d + 0.02);
    },
    dur: (fallback) => (duration && duration > 0.05 ? Math.min(duration, 4) : fallback),
  };
  return { kit, length: () => end };
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: number[] = [];
  private lastId: SoundId | null = null;
  private lastAt = 0;

  /** True once a user gesture has started the context. */
  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Call from a user gesture (key press, click). Safe to call repeatedly. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      this.master.connect(limiter).connect(this.ctx.destination);
      this.applyVolume();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  applyVolume(): void {
    if (!this.master || !this.ctx) return;
    const { volume, muted } = useAudioStore.getState();
    this.master.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.01);
  }

  play(id: SoundId, options: PlayOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running') return;
    if (useAudioStore.getState().muted) return;
    const now = ctx.currentTime;
    this.voices = this.voices.filter((endsAt) => endsAt > now);
    if (this.voices.length >= MAX_VOICES) return;

    // A quick repeat of the same sound gets up to ±5 % pitch so it does not sound like a machine gun.
    const repeat = this.lastId === id && now - this.lastAt < 1.2;
    const rate = repeat ? 1 + (Math.random() - 0.5) * 0.1 : 1;
    this.lastId = id;
    this.lastAt = now;

    const theme = options.theme ?? useThemeStore.getState().theme;
    const voice = ctx.createGain();
    voice.gain.value = (options.volume ?? 1) * trimGain(id, theme);
    voice.connect(this.master);
    const { kit, length } = createKit(ctx, voice, now + 0.005, rate, options.duration);
    RECIPES[id][theme](kit);
    const endsAt = now + length() + 0.05;
    this.voices.push(endsAt);
    window.setTimeout(() => voice.disconnect(), (length() + 0.3) * 1000);
  }

  /** Renders one recipe offline and returns its peak sample value (before the master volume). */
  async renderPeak(id: SoundId, theme: ThemeName): Promise<number> {
    return (await this.renderLevels(id, theme)).peak;
  }

  /**
   * (Opus 5.5) Peak and loudness of one recipe, rendered offline before the master volume.
   * The loudness is the RMS over the 50 ms window with the most energy, so a short click and
   * a long rumble compare by how loud they are, not by how long.
   */
  async renderLevels(id: SoundId, theme: ThemeName): Promise<SoundLevel> {
    const sampleRate = 44100;
    const offline = new OfflineAudioContext(1, sampleRate * 4, sampleRate);
    const trim = offline.createGain();
    trim.gain.value = trimGain(id, theme);
    trim.connect(offline.destination);
    const { kit } = createKit(offline, trim, 0.01, 1, undefined);
    RECIPES[id][theme](kit);
    const rendered = await offline.startRendering();
    const data = rendered.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = Math.abs(data[i] ?? 0);
      if (v > peak) peak = v;
    }
    const window = Math.round(sampleRate * 0.05);
    let sum = 0;
    let best = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = data[i] ?? 0;
      sum += v * v;
      if (i >= window) {
        const old = data[i - window] ?? 0;
        sum -= old * old;
      }
      if (sum > best) best = sum;
    }
    return { id, theme, peak, rms: Math.sqrt(Math.max(0, best) / window) };
  }

  /** Peak and loudness of every sound in every theme; used by the styleguide check. */
  async measureAll(): Promise<SoundLevel[]> {
    const result: SoundLevel[] = [];
    for (const id of SOUND_IDS) {
      for (const theme of ['realistic', 'watercolor', 'pixel'] as const) {
        result.push(await this.renderLevels(id, theme));
      }
    }
    return result;
  }
}

export const engine = new AudioEngine();

/** Plays a sound; a no-op until the context is unlocked. */
export const play = (id: SoundId, options?: PlayOptions): void => engine.play(id, options);
