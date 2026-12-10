// Window manager and session state of the OS shell (PLAN 9.5 to 9.7).
import { create } from 'zustand';
import { getApp, type AppId } from '@/apps/registry';
import { play } from '@/audio/engine';

export type Phase = 'power' | 'boot' | 'login' | 'desktop' | 'off';
export type ForcedState = 'loading' | 'empty' | 'error' | null;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WindowState extends Rect {
  /** One window per program, so the id equals the app id. */
  id: string;
  appId: AppId;
  z: number;
  minimized: boolean;
  maximized: boolean;
  params: Readonly<Record<string, string>>;
}

export interface IconPos {
  col: number;
  row: number;
}

interface OsState {
  phase: Phase;
  windows: WindowState[];
  activeId: string | null;
  topZ: number;
  /** Size of the area above the taskbar; windows are kept inside it. */
  area: { w: number; h: number };
  startOpen: boolean;
  /** `?state=` (development only): forces this state in every window (PLAN 9.24). */
  forcedState: ForcedState;
  disconnected: boolean;
  /** Scopes whose PIN was already entered in this session (e.g. "archive"). */
  pinScopes: string[];
  iconPos: Record<string, IconPos>;
  alarmCount: number;

  setPhase: (phase: Phase) => void;
  setArea: (w: number, h: number) => void;
  setStartOpen: (open: boolean) => void;
  setForcedState: (state: ForcedState) => void;
  setDisconnected: (value: boolean) => void;
  grantPinScope: (scope: string) => void;
  setIconPos: (pos: Record<string, IconPos>) => void;

  openWindow: (appId: AppId, params?: Record<string, string>) => string;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximize: (id: string) => void;
  setRect: (id: string, rect: Partial<Rect>) => void;
  cycleWindows: () => void;
  /** Taskbar button: focus, restore, or minimise the active window. */
  taskClick: (id: string) => void;
  endSession: (next: Phase) => void;
}

export const TITLE_GRAB = 64;

/** Keeps a window reachable: the title bar never leaves the work area completely. */
export function clampRect(rect: Rect, area: { w: number; h: number }, min: { w: number; h: number }): Rect {
  const w = Math.max(min.w, Math.min(rect.w, Math.max(min.w, area.w)));
  const h = Math.max(min.h, Math.min(rect.h, Math.max(min.h, area.h)));
  const x = Math.round(Math.max(TITLE_GRAB - w, Math.min(rect.x, area.w - TITLE_GRAB)));
  const y = Math.round(Math.max(0, Math.min(rect.y, area.h - 28)));
  return { x, y, w: Math.round(w), h: Math.round(h) };
}

const topVisible = (windows: WindowState[], except?: string): string | null => {
  let best: WindowState | null = null;
  for (const win of windows) {
    if (win.minimized || win.id === except) continue;
    if (!best || win.z > best.z) best = win;
  }
  return best?.id ?? null;
};

export const useOsStore = create<OsState>((set, get) => ({
  phase: 'power',
  windows: [],
  activeId: null,
  topZ: 10,
  area: { w: 1440, h: 870 },
  startOpen: false,
  forcedState: null,
  disconnected: false,
  pinScopes: [],
  iconPos: {},
  alarmCount: 3,

  setPhase: (phase) => set({ phase, startOpen: false }),
  setArea: (w, h) => {
    const area = { w, h };
    set((s) => ({
      area,
      windows: s.windows.map((win) => ({ ...win, ...clampRect(win, area, getApp(win.appId).minSize) })),
    }));
  },
  setStartOpen: (open) => set({ startOpen: open }),
  setForcedState: (forcedState) => set({ forcedState }),
  setDisconnected: (disconnected) => set({ disconnected }),
  grantPinScope: (scope) =>
    set((s) => (s.pinScopes.includes(scope) ? s : { pinScopes: [...s.pinScopes, scope] })),
  setIconPos: (iconPos) => set({ iconPos }),

  openWindow: (appId, params = {}) => {
    const existing = get().windows.find((win) => win.appId === appId);
    if (existing) {
      // A second attempt focuses the existing window (PLAN 9.24) and hands over new parameters.
      set((s) => ({
        windows: s.windows.map((win) =>
          win.id === existing.id
            ? {
                ...win,
                minimized: false,
                z: s.topZ + 1,
                params: Object.keys(params).length ? params : win.params,
              }
            : win,
        ),
        activeId: existing.id,
        topZ: s.topZ + 1,
        startOpen: false,
      }));
      return existing.id;
    }
    const app = getApp(appId);
    const { area, windows, topZ } = get();
    const w = Math.min(app.defaultSize.w, area.w);
    const h = Math.min(app.defaultSize.h, area.h);
    // New windows cascade (PLAN 9.7); a window that would leave the area starts at the origin again.
    const step = windows.length % 8;
    const free = { x: Math.max(0, area.w - w), y: Math.max(0, area.h - h) };
    const x = Math.min(free.x, Math.round(Math.min(free.x / 2, 40) + step * 26));
    const y = Math.min(free.y, Math.round(Math.min(free.y / 2, 24) + step * 26));
    const win: WindowState = {
      id: appId,
      appId,
      x,
      y,
      w,
      h,
      z: topZ + 1,
      minimized: false,
      maximized: false,
      params,
    };
    set({ windows: [...windows, win], activeId: win.id, topZ: topZ + 1, startOpen: false });
    play('windowOpen');
    return win.id;
  },
  closeWindow: (id) => {
    if (!get().windows.some((win) => win.id === id)) return;
    set((s) => {
      const windows = s.windows.filter((win) => win.id !== id);
      return { windows, activeId: s.activeId === id ? topVisible(windows) : s.activeId };
    });
    play('windowClose');
  },
  focusWindow: (id) => {
    const s = get();
    const win = s.windows.find((item) => item.id === id);
    if (!win || (s.activeId === id && win.z === s.topZ)) return;
    set({
      windows: s.windows.map((item) => (item.id === id ? { ...item, z: s.topZ + 1 } : item)),
      activeId: id,
      topZ: s.topZ + 1,
    });
  },
  minimizeWindow: (id) =>
    set((s) => {
      const windows = s.windows.map((win) => (win.id === id ? { ...win, minimized: true } : win));
      return { windows, activeId: s.activeId === id ? topVisible(windows) : s.activeId };
    }),
  restoreWindow: (id) =>
    set((s) => ({
      windows: s.windows.map((win) => (win.id === id ? { ...win, minimized: false, z: s.topZ + 1 } : win)),
      activeId: id,
      topZ: s.topZ + 1,
    })),
  toggleMaximize: (id) =>
    set((s) => ({
      windows: s.windows.map((win) => (win.id === id ? { ...win, maximized: !win.maximized } : win)),
    })),
  setRect: (id, rect) =>
    set((s) => ({
      windows: s.windows.map((win) =>
        win.id === id
          ? { ...win, ...clampRect({ ...win, ...rect }, s.area, getApp(win.appId).minSize) }
          : win,
      ),
    })),
  cycleWindows: () => {
    const s = get();
    if (s.windows.length === 0) return;
    // Next window in opening order after the active one; minimised windows are restored.
    const index = s.windows.findIndex((win) => win.id === s.activeId);
    const next = s.windows[(index + 1) % s.windows.length];
    if (next) get().restoreWindow(next.id);
  },
  taskClick: (id) => {
    const s = get();
    const win = s.windows.find((item) => item.id === id);
    if (!win) return;
    if (win.minimized) s.restoreWindow(id);
    else if (s.activeId === id) s.minimizeWindow(id);
    else s.focusWindow(id);
  },
  endSession: (next) =>
    set({ windows: [], activeId: null, startOpen: false, phase: next, pinScopes: [], disconnected: false }),
}));

export const useWindow = (id: string): WindowState | undefined =>
  useOsStore((s) => s.windows.find((win) => win.id === id));
