import { create } from 'zustand';
import { DEFAULT_THEME, THEMES, type ThemeName } from '@/config/brand';

const STORAGE_KEY = 'vaultos.theme';

export const isThemeName = (value: unknown): value is ThemeName =>
  typeof value === 'string' && (THEMES as readonly string[]).includes(value);

function readStoredTheme(): ThemeName | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isThemeName(value) ? value : null;
  } catch {
    return null;
  }
}

function storeTheme(theme: ThemeName): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* private mode or blocked storage: the theme simply is not remembered */
  }
}

interface ThemeState {
  theme: ThemeName;
  /** Counts theme changes; the provider uses it to replay the transition effect. */
  changeId: number;
  /** Screen-wide effects (scanlines, grain) can be switched off. */
  screenFx: boolean;
  setTheme: (theme: ThemeName) => void;
  hydrate: () => void;
  setScreenFx: (on: boolean) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: DEFAULT_THEME,
  changeId: 0,
  screenFx: true,
  setTheme: (theme) => {
    if (theme === get().theme) return;
    storeTheme(theme);
    document.documentElement.setAttribute('data-theme', theme);
    set((s) => ({ theme, changeId: s.changeId + 1 }));
  },
  // Reads ?theme= and the stored value once on the client, without an effect animation.
  hydrate: () => {
    let fromQuery: string | null = null;
    try {
      fromQuery = new URLSearchParams(window.location.search).get('theme');
    } catch {
      fromQuery = null;
    }
    const attr = document.documentElement.getAttribute('data-theme');
    const theme = isThemeName(fromQuery)
      ? fromQuery
      : (readStoredTheme() ?? (isThemeName(attr) ? attr : DEFAULT_THEME));
    document.documentElement.setAttribute('data-theme', theme);
    if (theme !== get().theme) set({ theme });
  },
  setScreenFx: (on) => {
    document.documentElement.setAttribute('data-fx', on ? 'on' : 'off');
    set({ screenFx: on });
  },
}));
