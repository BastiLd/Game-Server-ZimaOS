// Display preferences of the interface (PLAN 9.20, page "Darstellung und Ton"). They are
// not part of config.yml and live in the browser storage.
import { create } from 'zustand';

export const QUALITY_LEVELS = ['auto', 'high', 'medium', 'low'] as const;
export type Quality = (typeof QUALITY_LEVELS)[number];
export const FONT_SCALES = [100, 110, 125] as const;
export type FontScale = (typeof FONT_SCALES)[number];

const STORAGE_KEY = 'vaultos.prefs';

interface Stored {
  quality: Quality;
  /** null: follow the system setting. */
  reducedMotion: boolean | null;
  fontScale: FontScale;
  /** (Opus 5.5) Screensaver after 120 s without input (PLAN 9.23), on by default. */
  screensaver: boolean;
  /** (Opus 5.5) The alpha notice before the login has been read and closed (stage 10). */
  alphaNoticeSeen: boolean;
}

interface PrefsState extends Stored {
  /** The effective value: the own switch or, when untouched, the system setting. */
  motionReduced: boolean;
  setQuality: (quality: Quality) => void;
  setReducedMotion: (on: boolean) => void;
  setFontScale: (scale: FontScale) => void;
  setScreensaver: (on: boolean) => void;
  setAlphaNoticeSeen: () => void;
  /** False until the stored values have been read once. */
  hydrated: boolean;
  hydrate: () => void;
}

const systemReduced = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function apply(state: Pick<PrefsState, 'motionReduced' | 'fontScale'>): void {
  const root = document.documentElement;
  root.setAttribute('data-motion', state.motionReduced ? 'reduced' : 'full');
  root.style.setProperty('--fs-scale', String(state.fontScale / 100));
}

function save(state: Stored): void {
  try {
    const { quality, reducedMotion, fontScale, screensaver, alphaNoticeSeen } = state;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ quality, reducedMotion, fontScale, screensaver, alphaNoticeSeen }),
    );
  } catch {
    /* blocked storage: the values hold until the page is reloaded */
  }
}

function load(): Partial<Stored> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const data: unknown = raw ? JSON.parse(raw) : null;
    if (!data || typeof data !== 'object') return {};
    const record = data as Record<string, unknown>;
    const out: Partial<Stored> = {};
    if ((QUALITY_LEVELS as readonly unknown[]).includes(record.quality))
      out.quality = record.quality as Quality;
    if (typeof record.reducedMotion === 'boolean') out.reducedMotion = record.reducedMotion;
    if ((FONT_SCALES as readonly unknown[]).includes(record.fontScale))
      out.fontScale = record.fontScale as FontScale;
    if (typeof record.screensaver === 'boolean') out.screensaver = record.screensaver;
    if (typeof record.alphaNoticeSeen === 'boolean') out.alphaNoticeSeen = record.alphaNoticeSeen;
    return out;
  } catch {
    return {};
  }
}

export const usePrefsStore = create<PrefsState>((set, get) => ({
  quality: 'auto',
  reducedMotion: null,
  fontScale: 100,
  screensaver: true,
  alphaNoticeSeen: false,
  hydrated: false,
  motionReduced: false,
  setQuality: (quality) => {
    set({ quality });
    save(get());
  },
  setReducedMotion: (on) => {
    set({ reducedMotion: on, motionReduced: on });
    apply(get());
    save(get());
  },
  setFontScale: (fontScale) => {
    set({ fontScale });
    apply(get());
    save(get());
  },
  setScreensaver: (screensaver) => {
    set({ screensaver });
    save(get());
  },
  setAlphaNoticeSeen: () => {
    set({ alphaNoticeSeen: true });
    save(get());
  },
  hydrate: () => {
    const stored = load();
    const reducedMotion = stored.reducedMotion ?? null;
    set({ ...stored, reducedMotion, motionReduced: reducedMotion ?? systemReduced(), hydrated: true });
    apply(get());
  },
}));

/** For code outside React (animations started by hand). */
export const reducedMotion = (): boolean => {
  const { reducedMotion: own } = usePrefsStore.getState();
  return own ?? systemReduced();
};
