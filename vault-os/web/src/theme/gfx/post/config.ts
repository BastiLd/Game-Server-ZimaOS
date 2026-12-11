// All parameters of the post chains in one place (PLAN 12.3). The route /styleguide/gfx
// gets sliders for them in stage 7.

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
