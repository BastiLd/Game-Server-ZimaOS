// Witness radar of the replay (PLAN 11.8). (Opus 5.5) For the two fixed moments (taking
// at 00:30:12.337 and the drop at 00:33:40.412) the rows of PLAN 5 are shown word for word;
// for every other time they are computed from the samples and a voxel ray.
import type { ReplayData, Vec3 } from '@/data/types';
import { BLOCKS } from '../world/blocks';
import type { World } from '../world/generate';
import { HUT } from '../world/layout';
import { poseAt, type Gait, type Track } from './generate';
import { eyeOf } from './state';

export type Sight = 'clear' | 'wall' | 'hut' | 'earth';

export interface RadarRow {
  name: string;
  /** 3D distance in blocks, rounded to one decimal. */
  distance: number;
  sight: Sight;
  /** Text of PLAN 5 for the fixed moments, otherwise null (the window labels the sight). */
  sightText: string | null;
  /** Height difference to the reference (positive: higher). */
  dy: number;
  /** Outside the height window: listed muted, not counted as a witness. */
  muted: boolean;
  inVoiceRange: boolean;
  gait: Gait;
  vanished: boolean;
  /** Status as in the plugin log (STANDING, SNEAKING …) or the text of PLAN 5. */
  status: string;
  /** Sneaking within voice range without free sight. */
  eavesdropper: boolean;
  position: Vec3;
}

export interface RadarReference {
  t: number;
  position: Vec3;
  eye: Vec3;
  /** The figure the radar belongs to (not listed). */
  exclude: string | null;
}

const STATUS: Record<Gait, string> = {
  stand: 'STANDING',
  walk: 'WALKING',
  sneak: 'SNEAKING',
  sprint: 'SPRINTING',
  frozen: 'FROZEN',
};

const inHut = (x: number, y: number, z: number): boolean =>
  x >= HUT.x0 - 1 && x <= HUT.x1 + 1 && z >= HUT.z0 - 1 && z <= HUT.z1 + 1 && y >= HUT.floor && y <= HUT.roof;

/** Voxel ray (Amanatides and Woo) from eye to eye: what lies in between. */
export function lineOfSight(world: World, from: Vec3, to: Vec3): Sight {
  const dir: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(...dir);
  if (length < 1e-6) return 'clear';
  let x = Math.floor(from[0]);
  let y = Math.floor(from[1]);
  let z = Math.floor(from[2]);
  const ex = Math.floor(to[0]);
  const ey = Math.floor(to[1]);
  const ez = Math.floor(to[2]);
  const step = dir.map((d) => (d > 0 ? 1 : d < 0 ? -1 : 0)) as [number, number, number];
  const inv = (d: number): number => (d === 0 ? Number.POSITIVE_INFINITY : Math.abs(length / d));
  const tDelta: Vec3 = [inv(dir[0]), inv(dir[1]), inv(dir[2])];
  const next = (p: number, d: number, s: number): number =>
    d === 0
      ? Number.POSITIVE_INFINITY
      : ((s > 0 ? Math.floor(p) + 1 - p : p - Math.floor(p)) * length) / Math.abs(d);
  let tx = next(from[0], dir[0], step[0]);
  let ty = next(from[1], dir[1], step[1]);
  let tz = next(from[2], dir[2], step[2]);
  let hits = 0;
  let earth = 0;
  let hutOnly = true;
  for (let guard = 0; guard < 2048; guard += 1) {
    if (x === ex && y === ey && z === ez) break;
    if (tx <= ty && tx <= tz) {
      x += step[0];
      tx += tDelta[0];
    } else if (ty <= tz) {
      y += step[1];
      ty += tDelta[1];
    } else {
      z += step[2];
      tz += tDelta[2];
    }
    if (Math.min(tx, ty, tz) > length + 1e-6 && x === ex && y === ey && z === ez) break;
    const def = BLOCKS[world.get(x, y, z)];
    if (!def.solid || !def.opaque) continue;
    hits += 1;
    if (def.earth) earth += 1;
    if (!inHut(x, y, z)) hutOnly = false;
  }
  if (hits === 0) return 'clear';
  if (hutOnly) return 'hut';
  return earth >= 8 ? 'earth' : 'wall';
}

/** Computed rows for a reference: every figure in the radius except the excluded one. */
export function computeRadar(
  data: ReplayData,
  tracks: ReadonlyMap<string, Track>,
  world: World,
  ref: RadarReference,
): RadarRow[] {
  const rows: RadarRow[] = [];
  for (const figure of data.figures) {
    if (figure.name === ref.exclude) continue;
    const track = tracks.get(figure.name);
    if (!track) continue;
    const pose = poseAt(track.samples, ref.t);
    const staff = figure.role === 'admin';
    if (staff && !data.radar.includeStaff) continue;
    if (!pose.inScene && figure.inScene) continue;
    const position: Vec3 = [pose.x, pose.y, pose.z];
    const dx = pose.x - ref.position[0];
    const dy = pose.y - ref.position[1];
    const dz = pose.z - ref.position[2];
    const distance = Math.round(Math.hypot(dx, dy, dz) * 10) / 10;
    if (Math.hypot(dx, dz) > data.radar.radius) continue;
    const sight = lineOfSight(world, ref.eye, eyeOf(pose));
    const muted = Math.abs(dy) > data.radar.heightWindow;
    const inVoiceRange = distance <= data.voiceRange;
    const vanished = staff && data.radar.markVanished;
    const eavesdropper = pose.gait === 'sneak' && inVoiceRange && sight !== 'clear';
    rows.push({
      name: figure.name,
      distance,
      sight,
      sightText: null,
      dy: Math.round(dy),
      muted,
      inVoiceRange,
      gait: pose.gait,
      vanished,
      status: vanished ? 'VANISHED' : STATUS[pose.gait],
      eavesdropper,
      position,
    });
  }
  return rows.sort((a, b) => a.distance - b.distance);
}

/** The rows of PLAN 5 for a fixed moment, in the same shape as computed rows. */
export function fixedRadar(
  data: ReplayData,
  id: 'take' | 'drop',
  tracks: ReadonlyMap<string, Track>,
): RadarRow[] {
  const fixed = data.radarFixed.find((entry) => entry.id === id);
  if (!fixed) return [];
  return fixed.rows.map((row) => {
    const track = tracks.get(row.playerName);
    const pose = track ? poseAt(track.samples, fixed.t) : null;
    const sight: Sight =
      row.lineOfSight === 'clear' ? 'clear' : row.lineOfSight === 'earth' ? 'earth' : 'wall';
    return {
      name: row.playerName,
      distance: row.distance,
      sight: row.lineOfSightLabel.includes('Hütte') ? 'hut' : sight,
      sightText: row.lineOfSightLabel,
      dy: pose ? Math.round(pose.y - fixed.position[1]) : 0,
      muted: row.muted,
      inVoiceRange: row.inVoiceRange,
      gait: pose?.gait ?? 'stand',
      vanished: row.vanished,
      status: row.status,
      // (Opus 5.5) same rule as the computed rows: sneaking within voice range behind a wall.
      eavesdropper: row.sneaking && row.inVoiceRange && sight !== 'clear',
      position: pose ? [pose.x, pose.y, pose.z] : fixed.position,
    };
  });
}
