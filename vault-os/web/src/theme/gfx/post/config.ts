// All parameters of the post chains in one place (PLAN 12.3). (Opus 5.5) The route
// /styleguide/gfx has sliders for them (POST_TUNING below) and hands the values to the chains.

export const REALISTIC_POST = {
  bloomThreshold: 0.9,
  bloomIntensity: 0.35,
  exposure: 1,
  vignetteOffset: 0.3,
  /** Darkness of the vignette: 0.5 in the replay, 0.7 in the dark office. */
  vignetteDarkness: { archive: 0.7, replay: 0.5 },
  noise: 0.03,
} as const;

export const WATERCOLOR_POST = {
  ink: '#2B2540',
  edgeThreshold: 0.35,
  /** Line width in CSS pixels. */
  edgeWidth: 1.5,
  /** UV offset of the wobble in pixels and its rate in steps per second. */
  wobble: 1.2,
  wobbleRate: 12,
  posterizeLevels: 6,
  posterizeSoftness: 0.15,
  pigmentEdge: 0.25,
  pigmentGrain: 0.06,
  halftoneSize: 6,
  halftoneAngle: 45,
  halftoneBelow: 0.35,
  halftoneColor: '#9D8CF0',
  offsetPink: '#F4A6C0',
  offsetTurquoise: '#7FD6D0',
  /** Shift of the two colour plates in pixels. */
  offsetShift: [2.5, 1] as const,
  offsetOpacity: 0.5,
  paper: 0.08,
  /** (Opus 5.5) Second differences of the depth below this are rounding, not edges. */
  depthNoise: 0.00003,
} as const;

export const PIXEL_POST = {
  /** Dither strength in palette steps. */
  dither: 0.5,
} as const;

/** (Opus 5.5) One slider of `/styleguide/gfx` (PLAN 12.3 and 12.10). */
export interface TuneParam {
  key: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

/** (Opus 5.5) Values the styleguide hands to a chain; missing keys keep the config value. */
export type PostTune = Readonly<Record<string, number>>;

const R = REALISTIC_POST;
const W = WATERCOLOR_POST;

/**
 * (Opus 5.5) The sliders per theme. The pixel factor is step 1 of the pixel chain (render at
 * 1 / factor), so it sits here as well even though the profile owns it.
 */
export const POST_TUNING: Record<'realistic' | 'watercolor' | 'pixel', readonly TuneParam[]> = {
  realistic: [
    { key: 'bloomThreshold', min: 0, max: 1.5, step: 0.01, value: R.bloomThreshold },
    { key: 'bloomIntensity', min: 0, max: 2, step: 0.01, value: R.bloomIntensity },
    { key: 'exposure', min: 0.2, max: 2.5, step: 0.05, value: R.exposure },
    { key: 'vignetteOffset', min: 0, max: 1, step: 0.01, value: R.vignetteOffset },
    { key: 'vignetteDarkness', min: 0, max: 1, step: 0.01, value: R.vignetteDarkness.archive },
    { key: 'noise', min: 0, max: 0.2, step: 0.005, value: R.noise },
  ],
  watercolor: [
    { key: 'edgeThreshold', min: 0, max: 1, step: 0.01, value: W.edgeThreshold },
    { key: 'edgeWidth', min: 0.5, max: 4, step: 0.1, value: W.edgeWidth },
    { key: 'wobble', min: 0, max: 4, step: 0.1, value: W.wobble },
    { key: 'wobbleRate', min: 1, max: 30, step: 1, value: W.wobbleRate },
    { key: 'posterizeLevels', min: 2, max: 12, step: 1, value: W.posterizeLevels },
    { key: 'posterizeSoftness', min: 0, max: 0.5, step: 0.01, value: W.posterizeSoftness },
    { key: 'pigmentEdge', min: 0, max: 1, step: 0.01, value: W.pigmentEdge },
    { key: 'pigmentGrain', min: 0, max: 0.3, step: 0.01, value: W.pigmentGrain },
    { key: 'halftoneSize', min: 2, max: 16, step: 1, value: W.halftoneSize },
    { key: 'halftoneBelow', min: 0, max: 1, step: 0.01, value: W.halftoneBelow },
    { key: 'offsetShiftX', min: -6, max: 6, step: 0.5, value: W.offsetShift[0] },
    { key: 'offsetShiftY', min: -6, max: 6, step: 0.5, value: W.offsetShift[1] },
    { key: 'offsetOpacity', min: 0, max: 1, step: 0.01, value: W.offsetOpacity },
    { key: 'paper', min: 0, max: 0.3, step: 0.01, value: W.paper },
  ],
  pixel: [
    { key: 'pixelFactor', min: 1, max: 8, step: 1, value: 3 },
    { key: 'dither', min: 0, max: 1.5, step: 0.05, value: PIXEL_POST.dither },
  ],
};
