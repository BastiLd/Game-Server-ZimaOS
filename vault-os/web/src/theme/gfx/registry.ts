// Counts the WebGL canvases (PLAN 12.9: at most two, one ARCHIV and one REPLAY window) and
// feeds `window.__gfx`, which the checks use to read draw calls and triangles.
import type { WebGLRenderer } from 'three';
import type { ThemeName } from '@/config/brand';
import type { GfxLevel } from './quality';

export type CanvasKind = 'archive' | 'replay';

export interface CanvasEntry {
  gl: WebGLRenderer;
  theme: () => ThemeName;
  quality: () => GfxLevel;
}

export interface FrameInfo {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  /** (Opus 5.5) Frames drawn since the canvas registered; the checks read idle rendering. */
  frames: number;
}

const canvases = new Map<CanvasKind, CanvasEntry>();
/** Figures of the last finished frame; `renderer.info` itself is reset at the start of a frame. */
const lastFrame = new Map<CanvasKind, FrameInfo>();

export const MAX_CONTEXTS = 2;

/** Registers a canvas. Returns null when this kind already has one (the caller focuses it). */
export function registerCanvas(kind: CanvasKind, entry: CanvasEntry): (() => void) | null {
  if (canvases.has(kind) || canvases.size >= MAX_CONTEXTS) return null;
  canvases.set(kind, entry);
  // Several passes draw one frame, so the counters are summed up by hand (see `frameDone`).
  entry.gl.info.autoReset = false;
  installDebug();
  return () => {
    if (canvases.get(kind) === entry) {
      canvases.delete(kind);
      lastFrame.delete(kind);
    }
  };
}

/** Call once per frame after everything is drawn. */
export function frameDone(kind: CanvasKind): void {
  const entry = canvases.get(kind);
  if (!entry) return;
  const { render, memory, programs } = entry.gl.info;
  const frames = (lastFrame.get(kind)?.frames ?? 0) + 1;
  lastFrame.set(kind, {
    frames,
    calls: render.calls,
    triangles: render.triangles,
    geometries: memory.geometries,
    textures: memory.textures,
    programs: programs?.length ?? 0,
  });
  entry.gl.info.reset();
}

export const canvasCount = (): number => canvases.size;

interface GfxDebug {
  info: () => Partial<Record<CanvasKind, FrameInfo>>;
  theme: () => Partial<Record<CanvasKind, ThemeName>>;
  quality: () => Partial<Record<CanvasKind, GfxLevel>>;
}

declare global {
  interface Window {
    __gfx?: GfxDebug;
  }
}

export const debugMode = (): boolean =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug');

function installDebug(): void {
  if (typeof window === 'undefined' || window.__gfx || !debugMode()) return;
  const collect = <T>(read: (kind: CanvasKind, entry: CanvasEntry) => T | undefined) => {
    const out: Partial<Record<CanvasKind, T>> = {};
    for (const [kind, entry] of canvases) {
      const value = read(kind, entry);
      if (value !== undefined) out[kind] = value;
    }
    return out;
  };
  window.__gfx = {
    info: () => collect((kind) => lastFrame.get(kind)),
    theme: () => collect((_, entry) => entry.theme()),
    quality: () => collect((_, entry) => entry.quality()),
  };
}

/** (Opus 5.5) Figures of the last frame per open 3D window, for the performance tab of the TASK-MANAGER. */
export const frameStats = (): Partial<Record<CanvasKind, FrameInfo>> => Object.fromEntries(lastFrame);
