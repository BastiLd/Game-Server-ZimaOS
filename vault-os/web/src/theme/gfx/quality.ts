// Quality levels of the 3D windows (PLAN 12.8). "auto" is a setting, never a level: it
// resolves to a level when a window opens. The measuring part of "auto" follows in stage 7.
import type { Quality } from '@/state/prefs';
import type { Capabilities } from './capabilities';

export const GFX_LEVELS = ['off', 'low', 'medium', 'high'] as const;
export type GfxLevel = (typeof GFX_LEVELS)[number];

export interface QualitySpec {
  /** Upper bound of the device pixel ratio (not used by the pixel theme). */
  dprMax: number;
  shadows: boolean;
  shadowMapSize: number;
  /** full: whole chain, reduced: without halftone and with half-size bloom, minimal: mandatory parts. */
  post: 'full' | 'reduced' | 'minimal';
  /** Size factor of the page textures (1 = 1024 × 1448). */
  pageFactor: number;
  /** Pages kept per theme by the texture cache. */
  pageCache: number;
  /** Added to the pixel factor of the pixel theme. */
  pixelFactorExtra: number;
  multisampling: number;
  /** Flights and page curls are replaced by 150 ms cross-fades. */
  reducedMotion: boolean;
}

export const QUALITY_SPECS: Record<Exclude<GfxLevel, 'off'>, QualitySpec> = {
  high: {
    dprMax: 2,
    shadows: true,
    shadowMapSize: 1024,
    post: 'full',
    pageFactor: 2,
    pageCache: 10,
    pixelFactorExtra: 0,
    multisampling: 4,
    reducedMotion: false,
  },
  medium: {
    dprMax: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    post: 'reduced',
    pageFactor: 1,
    pageCache: 24,
    pixelFactorExtra: 0,
    multisampling: 0,
    reducedMotion: false,
  },
  low: {
    dprMax: 1,
    shadows: false,
    shadowMapSize: 0,
    post: 'minimal',
    pageFactor: 0.5,
    pageCache: 24,
    pixelFactorExtra: 1,
    multisampling: 0,
    reducedMotion: true,
  },
};

const QUERY: Record<string, GfxLevel> = { hoch: 'high', mittel: 'medium', niedrig: 'low', aus: 'off' };

/** `?quality=hoch|mittel|niedrig|aus` forces a level and switches "auto" off. */
export function levelFromQuery(search: string): GfxLevel | null {
  const value = new URLSearchParams(search).get('quality');
  return (value && QUERY[value]) || null;
}

/** The level the hardware check allows at most. */
export function startLevel(caps: Capabilities): GfxLevel {
  if (!caps.webgl2 || caps.maxTextureSize < 4096) return 'off';
  return caps.software ? 'low' : 'high';
}

export interface ResolvedQuality {
  level: GfxLevel;
  /** True while the level came from "auto". */
  auto: boolean;
}

export function resolveQuality(
  setting: Quality,
  caps: Capabilities,
  forced: GfxLevel | null,
): ResolvedQuality {
  const start = startLevel(caps);
  // A forced level also overrides the software-renderer rule, but never a missing WebGL 2.
  if (forced) return { level: caps.webgl2 ? forced : 'off', auto: false };
  if (start === 'off') return { level: 'off', auto: false };
  if (setting === 'auto') return { level: start, auto: true };
  return { level: setting, auto: false };
}
