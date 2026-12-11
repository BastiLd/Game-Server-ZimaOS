// Sound recipes (PLAN 7): every sound is synthesised at runtime, one recipe
// per theme. A recipe only schedules nodes through the Kit; it never touches
// the context directly, so the same recipe renders live and offline.
import type { ThemeName } from '@/config/brand';

export const SOUND_IDS = [
  'click',
  'windowOpen',
  'windowClose',
  'error',
  'info',
  'boot',
  'loginOk',
  'loginFail',
  'drawer',
  'folderLift',
  'folderDrop',
  'pageFlip',
  'stamp',
  'bodycam',
  'recBeep',
  'xrayOn',
  'xrayOff',
  'mark',
  'lockdown',
  'type',
] as const;
export type SoundId = (typeof SOUND_IDS)[number];

export interface ToneSpec {
  type?: OscillatorType;
  /** start frequency in Hz */
  f: number;
  /** end frequency in Hz (exponential glide) */
  f2?: number;
  /** start offset in seconds */
  t?: number;
  /** duration in seconds */
  d: number;
  /** peak gain */
  g: number;
  /** attack in seconds */
  a?: number;
}

export interface NoiseSpec {
  t?: number;
  d: number;
  g: number;
  a?: number;
  filter?: BiquadFilterType;
  f?: number;
  f2?: number;
  q?: number;
}

export interface Kit {
  tone: (spec: ToneSpec) => void;
  noise: (spec: NoiseSpec) => void;
  /** Duration requested by the caller (sounds coupled to an animation), or the fallback. */
  dur: (fallback: number) => number;
}

export type Recipe = (k: Kit) => void;

const blips = (
  k: Kit,
  freqs: number[],
  step: number,
  d: number,
  g: number,
  type: OscillatorType = 'square',
) => {
  freqs.forEach((f, i) => k.tone({ type, f, t: i * step, d, g }));
};

const bell = (k: Kit, f: number, t: number, d: number, g: number) => {
  k.tone({ type: 'sine', f, t, d, g });
  k.tone({ type: 'sine', f: f * 2.01, t, d: d * 0.6, g: g * 0.35 });
  k.tone({ type: 'sine', f: f * 3.02, t, d: d * 0.35, g: g * 0.15 });
};

export const RECIPES: Record<SoundId, Record<ThemeName, Recipe>> = {
  // Button and menu click
  click: {
    realistic: (k) => {
      k.noise({ d: 0.008, g: 0.5, filter: 'bandpass', f: 2000, q: 1.2 });
      k.tone({ type: 'sine', f: 140, f2: 70, d: 0.04, g: 0.28 });
    },
    watercolor: (k) => k.noise({ d: 0.04, g: 0.3, a: 0.006, filter: 'lowpass', f: 900 }),
    pixel: (k) => k.tone({ type: 'square', f: 880, d: 0.04, g: 0.16 }),
  },
  windowOpen: {
    realistic: (k) => {
      k.noise({ d: 0.012, g: 0.3, filter: 'bandpass', f: 1500, q: 2 });
      k.noise({ t: 0.06, d: 0.014, g: 0.36, filter: 'bandpass', f: 2400, q: 2 });
    },
    watercolor: (k) => k.noise({ d: 0.15, g: 0.24, a: 0.03, filter: 'bandpass', f: 600, f2: 3200, q: 1.5 }),
    pixel: (k) => blips(k, [440, 660], 0.05, 0.045, 0.15),
  },
  windowClose: {
    realistic: (k) => {
      k.noise({ d: 0.012, g: 0.32, filter: 'bandpass', f: 2400, q: 2 });
      k.noise({ t: 0.06, d: 0.014, g: 0.3, filter: 'bandpass', f: 1300, q: 2 });
    },
    watercolor: (k) => k.noise({ d: 0.15, g: 0.24, a: 0.03, filter: 'bandpass', f: 3200, f2: 600, q: 1.5 }),
    pixel: (k) => blips(k, [660, 440], 0.05, 0.045, 0.15),
  },
  error: {
    realistic: (k) => {
      k.tone({ type: 'sine', f: 440, d: 0.16, g: 0.32, a: 0.005 });
      k.tone({ type: 'sine', f: 330, t: 0.18, d: 0.26, g: 0.32, a: 0.005 });
    },
    watercolor: (k) => {
      bell(k, 196, 0, 0.9, 0.3);
      k.tone({ type: 'sine', f: 98, d: 0.7, g: 0.18, a: 0.01 });
    },
    pixel: (k) => k.tone({ type: 'square', f: 440, f2: 110, d: 0.3, g: 0.17 }),
  },
  info: {
    realistic: (k) => k.tone({ type: 'sine', f: 1046, d: 0.18, g: 0.26, a: 0.004 }),
    watercolor: (k) => bell(k, 1318, 0, 0.5, 0.22),
    pixel: (k) => blips(k, [1320, 1760], 0.06, 0.05, 0.13),
  },
  boot: {
    realistic: (k) => {
      // hard disk rattle: short noise bursts in an uneven rhythm, then the POST beep
      const steps = [0, 0.07, 0.11, 0.2, 0.26, 0.31, 0.43, 0.47, 0.58, 0.66, 0.71, 0.83, 0.9];
      steps.forEach((t, i) =>
        k.noise({ t, d: 0.035, g: 0.16 + (i % 3) * 0.04, filter: 'bandpass', f: 500 + (i % 4) * 260, q: 3 }),
      );
      k.noise({ d: 1.0, g: 0.05, filter: 'lowpass', f: 240 });
      k.tone({ type: 'square', f: 1000, t: 1.05, d: 0.12, g: 0.14 });
    },
    watercolor: (k) => {
      [261.6, 329.6, 392].forEach((f, i) =>
        k.tone({ type: 'sine', f, t: i * 0.22, d: 1.4 - i * 0.22, g: 0.16, a: 0.08 }),
      );
    },
    pixel: (k) => blips(k, [523, 659, 784, 1046], 0.11, 0.1, 0.15),
  },
  loginOk: {
    realistic: (k) => blips(k, [880, 1175], 0.11, 0.08, 0.22, 'sine'),
    watercolor: (k) => {
      bell(k, 523, 0, 0.9, 0.14);
      bell(k, 659, 0.03, 0.9, 0.12);
      bell(k, 784, 0.06, 0.9, 0.1);
    },
    pixel: (k) => blips(k, [392, 523, 659, 784], 0.06, 0.06, 0.14),
  },
  loginFail: {
    realistic: (k) => k.tone({ type: 'sine', f: 196, d: 0.55, g: 0.34, a: 0.01 }),
    watercolor: (k) => k.tone({ type: 'sine', f: 147, f2: 130, d: 0.6, g: 0.3, a: 0.02 }),
    pixel: (k) => k.tone({ type: 'square', f: 330, f2: 82, d: 0.4, g: 0.17 }),
  },
  // Drawer of the filing cabinet; length follows the animation.
  drawer: {
    realistic: (k) => {
      const d = k.dur(0.7);
      k.noise({ d, g: 0.42, a: 0.05, filter: 'lowpass', f: 300 });
      k.tone({ type: 'triangle', f: 180, t: d - 0.02, d: 0.16, g: 0.2 });
      k.noise({ t: d - 0.02, d: 0.06, g: 0.2, filter: 'highpass', f: 3000 });
    },
    watercolor: (k) =>
      k.noise({ d: k.dur(0.7), g: 0.26, a: 0.12, filter: 'bandpass', f: 500, f2: 900, q: 0.8 }),
    pixel: (k) => {
      const d = k.dur(0.7);
      const n = Math.max(3, Math.round(d / 0.09));
      for (let i = 0; i < n; i += 1) k.noise({ t: (i * d) / n, d: 0.04, g: 0.2, filter: 'lowpass', f: 700 });
    },
  },
  folderLift: {
    realistic: (k) => k.noise({ d: 0.05, g: 0.32, filter: 'bandpass', f: 800, q: 0.9 }),
    watercolor: (k) => k.noise({ d: 0.12, g: 0.2, a: 0.03, filter: 'bandpass', f: 1200, f2: 2600, q: 1.2 }),
    pixel: (k) => k.tone({ type: 'square', f: 587, d: 0.05, g: 0.14 }),
  },
  folderDrop: {
    realistic: (k) => {
      k.noise({ d: 0.06, g: 0.36, filter: 'bandpass', f: 500, q: 0.8 });
      k.tone({ type: 'sine', f: 110, f2: 60, d: 0.08, g: 0.24 });
    },
    watercolor: (k) => k.noise({ d: 0.12, g: 0.2, a: 0.02, filter: 'bandpass', f: 2600, f2: 900, q: 1.2 }),
    pixel: (k) => k.tone({ type: 'square', f: 392, d: 0.05, g: 0.14 }),
  },
  // Page flip; length follows the drag.
  pageFlip: {
    realistic: (k) => {
      const d = k.dur(0.2);
      k.noise({ d, g: 0.3, a: d * 0.3, filter: 'bandpass', f: 3000, f2: 6000, q: 0.9 });
    },
    watercolor: (k) =>
      k.noise({ d: k.dur(0.26), g: 0.2, a: 0.08, filter: 'bandpass', f: 1400, f2: 2400, q: 0.7 }),
    pixel: (k) => blips(k, [988, 1175, 1319], 0.035, 0.03, 0.12),
  },
  stamp: {
    realistic: (k) => {
      k.tone({ type: 'sine', f: 80, f2: 40, d: 0.18, g: 0.5 });
      k.noise({ d: 0.03, g: 0.32, filter: 'lowpass', f: 1800 });
    },
    watercolor: (k) => {
      k.tone({ type: 'sine', f: 320, f2: 90, d: 0.12, g: 0.34 });
      k.noise({ t: 0.01, d: 0.05, g: 0.12, filter: 'lowpass', f: 1200 });
    },
    pixel: (k) => {
      k.tone({ type: 'square', f: 110, d: 0.08, g: 0.18 });
      k.noise({ d: 0.05, g: 0.16, filter: 'lowpass', f: 2500 });
    },
  },
  bodycam: {
    realistic: (k) => blips(k, [1000, 1000], 0.14, 0.09, 0.14),
    watercolor: (k) => {
      bell(k, 1000, 0, 0.2, 0.2);
      bell(k, 1000, 0.14, 0.2, 0.2);
    },
    pixel: (k) => blips(k, [1000, 1000], 0.14, 0.06, 0.13),
  },
  // very quiet REC beep every 30 s
  recBeep: {
    realistic: (k) => k.tone({ type: 'square', f: 1000, d: 0.07, g: 0.04 }),
    watercolor: (k) => bell(k, 1000, 0, 0.16, 0.05),
    pixel: (k) => k.tone({ type: 'square', f: 1000, d: 0.05, g: 0.04 }),
  },
  xrayOn: {
    realistic: (k) => k.tone({ type: 'sawtooth', f: 200, f2: 2000, d: 0.45, g: 0.12, a: 0.03 }),
    watercolor: (k) => {
      k.tone({ type: 'sine', f: 300, f2: 2400, d: 0.6, g: 0.16, a: 0.06 });
      k.tone({ type: 'sine', f: 452, f2: 3610, d: 0.6, g: 0.07, a: 0.06 });
    },
    pixel: (k) => blips(k, [220, 330, 494, 740, 1109, 1661], 0.05, 0.05, 0.12),
  },
  xrayOff: {
    realistic: (k) => k.tone({ type: 'sawtooth', f: 2000, f2: 200, d: 0.4, g: 0.12, a: 0.02 }),
    watercolor: (k) => {
      k.tone({ type: 'sine', f: 2400, f2: 300, d: 0.55, g: 0.16, a: 0.04 });
      k.tone({ type: 'sine', f: 3610, f2: 452, d: 0.55, g: 0.07, a: 0.04 });
    },
    pixel: (k) => blips(k, [1661, 1109, 740, 494, 330, 220], 0.05, 0.05, 0.12),
  },
  // radar ping with echo
  mark: {
    realistic: (k) => {
      k.tone({ type: 'sine', f: 1200, d: 0.15, g: 0.26, a: 0.003 });
      k.tone({ type: 'sine', f: 1200, t: 0.22, d: 0.15, g: 0.1, a: 0.003 });
      k.tone({ type: 'sine', f: 1200, t: 0.44, d: 0.15, g: 0.04, a: 0.003 });
    },
    watercolor: (k) => bell(k, 1568, 0, 0.6, 0.2),
    pixel: (k) => k.tone({ type: 'square', f: 1200, f2: 1180, d: 0.12, g: 0.14 }),
  },
  lockdown: {
    realistic: (k) => {
      // quiet two-second siren, then the lock
      for (let i = 0; i < 4; i += 1) {
        k.tone({ type: 'sawtooth', f: 520, f2: 760, t: i * 0.5, d: 0.25, g: 0.07, a: 0.03 });
        k.tone({ type: 'sawtooth', f: 760, f2: 520, t: i * 0.5 + 0.25, d: 0.25, g: 0.07, a: 0.03 });
      }
      k.noise({ t: 2.02, d: 0.02, g: 0.4, filter: 'bandpass', f: 1800, q: 2 });
      k.tone({ type: 'sine', f: 150, f2: 80, t: 2.02, d: 0.09, g: 0.3 });
    },
    watercolor: (k) => {
      k.tone({ type: 'sine', f: 110, d: 2.2, g: 0.3, a: 0.01 });
      k.tone({ type: 'sine', f: 164.8, d: 1.8, g: 0.14, a: 0.01 });
      k.tone({ type: 'sine', f: 277, d: 1.0, g: 0.06, a: 0.01 });
    },
    pixel: (k) => {
      for (let i = 0; i < 6; i += 1)
        k.tone({ type: 'square', f: i % 2 ? 660 : 880, t: i * 0.16, d: 0.12, g: 0.13 });
    },
  },
  // typing in consoles and text fields
  type: {
    realistic: (k) => k.noise({ d: 0.006, g: 0.16, filter: 'bandpass', f: 2600, q: 1.5 }),
    watercolor: (k) => k.noise({ d: 0.03, g: 0.1, a: 0.005, filter: 'lowpass', f: 800 }),
    pixel: (k) => k.tone({ type: 'square', f: 1320, d: 0.015, g: 0.05 }),
  },
};

/**
 * (Opus 5.5) Level trims in dB (PLAN 7: "stimmige Lautstärken"). Measured with
 * `engine.measureAll()`: the loudest 50 ms RMS of the three recipes of a sound, each theme
 * moved towards the middle one, at most 8 dB so that the soft and the hard variants keep
 * their character. The styleguide check holds every sound within 6 dB across the themes.
 */
const LEVEL_TRIM_DB: Partial<Record<SoundId, Partial<Record<ThemeName, number>>>> = {
  click: { realistic: -3, watercolor: 8 },
  windowOpen: { realistic: 3.5, pixel: -8 },
  windowClose: { realistic: 8, pixel: -5 },
  error: { watercolor: -4.5, pixel: 3 },
  info: { pixel: 8 },
  boot: { watercolor: -6.5 },
  loginOk: { watercolor: -7, pixel: 3.5 },
  loginFail: { pixel: 4.5 },
  drawer: { realistic: -8, pixel: 8 },
  folderLift: { pixel: -8 },
  folderDrop: { realistic: -5.5, watercolor: 6.5 },
  stamp: { realistic: -5, pixel: 5 },
  bodycam: { watercolor: -5 },
  recBeep: { watercolor: -4 },
  xrayOn: { watercolor: -7, pixel: 3.5 },
  xrayOff: { watercolor: -7.5, pixel: 3 },
  mark: { pixel: 4.5 },
  lockdown: { watercolor: -8, pixel: 4 },
  type: { pixel: -6.5 },
};

/** (Opus 5.5) Linear gain of the level trim of one recipe. */
export const trimGain = (id: SoundId, theme: ThemeName): number =>
  10 ** ((LEVEL_TRIM_DB[id]?.[theme] ?? 0) / 20);
