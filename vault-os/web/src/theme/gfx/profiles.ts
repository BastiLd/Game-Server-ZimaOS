// One GfxProfile per theme (PLAN 12.1 and 12.2): everything a scene swaps on a theme change
// besides the materials. Scenes read values from here and never branch on the theme name
// for colours or light.
import type { ThemeName } from '@/config/brand';

export const EGA_PALETTE = [
  '#000000',
  '#0000AA',
  '#00AA00',
  '#00AAAA',
  '#AA0000',
  '#AA00AA',
  '#AA5500',
  '#AAAAAA',
  '#555555',
  '#5555FF',
  '#55FF55',
  '#55FFFF',
  '#FF5555',
  '#FF55FF',
  '#FFFF55',
  '#FFFFFF',
] as const;

export interface LightSpec {
  color: string;
  intensity: number;
}

export interface GfxProfile {
  theme: ThemeName;
  /** Viewport divisor of the render size, null: render at the device pixel ratio. */
  pixelFactor: number | null;
  /** Tone mapping of the realistic theme; the other themes keep their colours as painted. */
  toneMapping: 'aces' | 'none';
  exposure: number;
  /** Clear colour of the office. */
  background: string;
  /** Strength of the reflections from the room environment (0: none). */
  environment: number;
  shadows: boolean;
  /** Sky and ground light; in the watercolor theme it tints the shadows lilac. */
  ambient: LightSpec & { ground: string };
  /** The neon tube as an area light (only standard materials react to it), 0: none. */
  area: LightSpec;
  /** The ceiling light that throws the shadows. */
  key: LightSpec;
  /** The desk lamp. */
  lamp: LightSpec;
  /** Point lights instead of spot lights (pixel theme: at most four, no shadow maps). */
  pointLights: boolean;
  /** Rare flicker of the neon tube (PLAN 12.2). */
  neonFlicker: boolean;
  /** Line wobble and other animation "on twos" (12 Hz). */
  onTwos: boolean;
}

export const GFX_PROFILES: Record<ThemeName, GfxProfile> = {
  realistic: {
    theme: 'realistic',
    pixelFactor: null,
    toneMapping: 'aces',
    exposure: 1,
    background: '#07090c',
    environment: 0.3,
    shadows: true,
    ambient: { color: '#8fa3c8', ground: '#1a140e', intensity: 0.5 },
    area: { color: '#dfeaff', intensity: 3 },
    key: { color: '#e6eeff', intensity: 13 },
    lamp: { color: '#ffd7a1', intensity: 0.3 },
    pointLights: false,
    neonFlicker: true,
    onTwos: false,
  },
  watercolor: {
    theme: 'watercolor',
    pixelFactor: null,
    toneMapping: 'none',
    exposure: 1,
    background: '#e9dfcb',
    environment: 0,
    shadows: true,
    // (Opus 5.5) Less light than before: at 1.6 and 30 the toon bands clipped to white and
    // the grey of thin label print went with them.
    ambient: { color: '#c9bff2', ground: '#b7a7e8', intensity: 1.1 },
    area: { color: '#ffffff', intensity: 0 },
    key: { color: '#fff3d0', intensity: 20 },
    // (Opus 5.5) 1.5 washed the pages under the lamp out to white (acceptance C3).
    lamp: { color: '#f7de87', intensity: 0.25 },
    pointLights: false,
    neonFlicker: false,
    onTwos: true,
  },
  pixel: {
    theme: 'pixel',
    pixelFactor: 3,
    toneMapping: 'none',
    exposure: 1,
    background: '#000000',
    environment: 0,
    shadows: false,
    ambient: { color: '#ffffff', ground: '#555555', intensity: 1.6 },
    area: { color: '#ffffff', intensity: 0 },
    key: { color: '#ffffff', intensity: 16 },
    lamp: { color: '#ffff55', intensity: 0.6 },
    pointLights: true,
    neonFlicker: false,
    onTwos: false,
  },
};
