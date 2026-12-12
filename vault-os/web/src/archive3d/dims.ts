// Measures of the office (PLAN 10.1), 1 unit = 1 metre. The cabinet stands at x = -0.55,
// the desk at x = 0.75; z points towards the viewer.
import type { ThemeName } from '@/config/brand';
import type { DrawerId } from '@/data/types';

export const DRAWER_ORDER: readonly DrawerId[] = ['2025', '2026', 'personen', 'lockdown'];

export const CAB = { x: -0.55, w: 0.75, h: 1.5, d: 0.62, frontZ: 0.31 } as const;

export const DRAWER = {
  frontW: 0.7,
  frontH: 0.34,
  frontT: 0.02,
  innerW: 0.64,
  innerD: 0.52,
  pitch: 0.36,
  peek: 0.08,
  open: 0.46,
  /** y of the tray floor relative to the middle of the front. */
  floorY: -0.146,
} as const;

/** Height of the middle of a drawer front. */
export const drawerY = (index: number): number => CAB.h - 0.035 - DRAWER.frontH / 2 - index * DRAWER.pitch;

export const FOLDER = {
  w: 0.235,
  h: 0.3,
  t: 0.012,
  cover: 0.0015,
  tabW: 0.07,
  tabH: 0.022,
  /**
   * (Opus 5.5) The hovered folder only rises straight up (world +Y): no tilt, no scaling, no
   * sideways move, and the neighbours stay where they are. The lift per theme is in
   * HOVER_LIFT; the search highlight adds its own lift on top.
   */
  highlightLift: 0.03,
} as const;

/**
 * (Opus 5.5) Lift of the hovered folder per theme, in metres, set by picture and measured by
 * check:archive (section "hover", BUILD-LOG). In the 720 px high ARCHIV window of the checks
 * the tab rises 2.5 to 3.1 % of the window height (18 to 22 px). The window is narrow on both
 * sides: below about 0.0216 m (pixel 0.0217 m) the smallest rise drops under 2.5 %; from
 * about 0.022 m on, a folder at the back of drawer 2026 (tabs only 11.6 px apart there, half
 * a tab is 9.6 px) covers the tab two places behind it, and a vertical sweep through that tab
 * changes the selection three times instead of at most twice.
 */
export const HOVER_LIFT: Record<ThemeName, number> = {
  realistic: 0.0215,
  watercolor: 0.0216,
  pixel: 0.0218,
};

export const DIVIDER = { w: 0.25, h: 0.318, tabW: 0.12, tabH: 0.022 } as const;

export const PAGE = { w: 0.21, h: 0.297, gap: 0.004, sheet: 0.0004 } as const;

export const DESK = { x: 0.75, z: 0.35, w: 1.4, d: 0.7, h: 0.75 } as const;
export const PAD = { x: 0.75, z: 0.4, w: 0.6, d: 0.4, t: 0.003 } as const;
/** Where the spine of the open folder lies. */
export const SPREAD = { x: PAD.x, y: DESK.h + PAD.t, z: PAD.z } as const;

export const ROOM = { w: 5, h: 3, d: 4.2, centerX: 0.1, backZ: -0.42 } as const;

export type Vec3 = readonly [number, number, number];
export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

export const FOV = 38;

export const CAMERA_OVERVIEW: CameraPose = { position: [0.1, 1.3, 3.0], target: [0.1, 0.8, 0] };
export const CAMERA_DESK: CameraPose = { position: [0.75, 1.25, 1.15], target: [0.75, 0.78, 0.35] };
/** 0.45 m straight above the double page; the small z offset keeps the top of the page up. */
export const CAMERA_READ: CameraPose = {
  position: [SPREAD.x, SPREAD.y + 0.45, SPREAD.z + 0.012],
  target: [SPREAD.x, SPREAD.y, SPREAD.z],
};

/** 0.9 m in front of the front, 0.45 m above its top edge, looking 40 degrees down. */
export function drawerCamera(index: number): CameraPose {
  const top = drawerY(index) + DRAWER.frontH / 2;
  const position: Vec3 = [CAB.x, top + 0.45, CAB.frontZ + 0.9];
  // The centre of the pulled-out drawer.
  const targetZ = CAB.frontZ + DRAWER.open - DRAWER.innerD / 2;
  const run = position[2] - targetZ;
  return { position, target: [CAB.x, position[1] - run * Math.tan((40 * Math.PI) / 180), targetZ] };
}

/** Limits of looking around in the overview. */
export const ORBIT = {
  azimuth: (25 * Math.PI) / 180,
  polar: (12 * Math.PI) / 180,
  minDistance: 2.2,
  maxDistance: 3.6,
} as const;

/** Durations of PLAN 10.3 in milliseconds. */
export const TIMING = {
  peek: 200,
  drawerOpen: 700,
  drawerClose: 600,
  hover: 150,
  fly: 900,
  flyBack: 800,
  coverOpen: 600,
  coverClose: 450,
  stamp: 350,
  flip: 650,
  camera: 700,
  reduced: 150,
  highlightPulse: 1500,
} as const;
