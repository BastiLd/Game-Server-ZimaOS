// (Opus 5.6) Quiet cameras: the whole replay runs through every camera, frame by frame, and no
// frame may stand in a wall, jump, spin or sit in the figure. Before 1.5.1 the drone
// turned at up to 8600°/s and the POV of a figure at the wall looked through it into the sky.
import { beforeAll, describe, expect, it } from 'vitest';
import { CASE_IDS } from '@/config/brand';
import type { DirectorCue, ReplayCameraName, Vec3 } from '@/data/types';
import { buildReplay } from '@/data/mock/replay';
import { poseAt } from '../choreo/generate';
import { cueAt } from '../choreo/state';
import { clockText } from '../choreo/time';
import { resolveWindow } from '../choreo/window';
import { ReplayEngine } from '../engine';
import { B } from '../world/blocks';
import type { World } from '../world/generate';
import { facing, normYaw, type CameraPose } from './rig';

const data = buildReplay(CASE_IDS.item);
const DT = 1000 / 60;

interface Limits {
  /** Degrees and blocks per second on the screen. */
  turn: number;
  move: number;
  /** Blocks to the figure (drone and marker camera). */
  near?: number;
  /** So many milliseconds in one go may blocks hide the figure. */
  hidden?: number;
}

const start = (auto = false): ReplayEngine =>
  new ReplayEngine(data, resolveWindow(data, {}), { auto, still: false });

const poseOf = (engine: ReplayEngine, now: number, dtMs = DT): CameraPose =>
  engine.cameras.pose(engine.ui.camera, engine.ui.target, engine.ui.t, { dtMs, now, still: false });

/** The near plane reaches a tenth of a block around the camera. The roof of the hut fades out. */
function inBlock(world: World, [x, y, z]: Vec3): boolean {
  const d = 0.1;
  return [
    [x - d, y, z],
    [x + d, y, z],
    [x, y - d, z],
    [x, y + d, z],
    [x, y, z - d],
    [x, y, z + d],
  ].some(([px, py, pz]) => {
    const at = [Math.floor(px as number), Math.floor(py as number), Math.floor(pz as number)] as const;
    return world.inside(...at) && world.solid(...at) && world.get(...at) !== B.roof;
  });
}

function hides(world: World, from: Vec3, to: Vec3): boolean {
  const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 0.1);
  for (let i = 0; i <= n; i += 1) {
    const at = [0, 1, 2].map(
      (a) => (from[a] as number) + ((to[a] as number) - (from[a] as number)) * (i / n),
    );
    const [x, y, z] = at.map(Math.floor) as [number, number, number];
    if (world.solid(x, y, z) && world.get(x, y, z) !== B.roof) return true;
  }
  return false;
}

/**
 * Plays the whole window with one camera and lists every frame that breaks a limit. While the
 * figure stands, every fourth frame is enough.
 */
function flaws(camera: ReplayCameraName | 'auto', target: string, limits: Limits): string[] {
  const auto = camera === 'auto';
  const engine = start(auto);
  if (!auto)
    engine.setCamera(camera, { instant: true, target, ...(camera === 'marker' ? { distance: 6 } : {}) });
  engine.play();
  const { world } = engine;
  const out: string[] = [];
  let before: CameraPose | null = null;
  let shot: DirectorCue | null = null;
  let hidden = 0;
  let dt = DT;
  for (let now = 0; engine.ui.playing; now += dt) {
    engine.frame(dt);
    const { ui } = engine;
    const pose = poseOf(engine, now, dt);
    const say = (what: string): number => out.push(`${clockText(ui.t)} ${ui.camera}: ${what}`);
    if (ui.camera !== 'free' && inBlock(world, pose.position)) say('in a block');
    const marked = engine.cameras.marker;
    const name = ui.camera === 'marker' ? marked.target : ui.target;
    const track = name ? engine.tracks.get(name) : undefined;
    const figure = track ? poseAt(track.samples, ui.t) : null;
    if (figure?.inScene && (ui.camera === 'drone' || ui.camera === 'marker')) {
      const [x, y, z] = pose.position;
      const high = Math.min(Math.max(y, figure.y), figure.y + 1.8);
      const away = Math.hypot(x - figure.vx, y - high, z - figure.vz);
      if (away < (limits.near ?? 0)) say(`${away.toFixed(2)} blocks from the figure`);
      hidden = hides(world, pose.position, [figure.vx, figure.y + 1.2, figure.vz]) ? hidden + dt : 0;
      if (hidden > (limits.hidden ?? Infinity)) say('figure hidden');
    }
    // The director cuts from place to place; within a shot nothing jumps.
    const cue = auto ? cueAt(data.director, ui.t) : null;
    if (before && shot === cue) {
      const flat = Math.cos((pose.pitch * Math.PI) / 180);
      const turn = Math.hypot(normYaw(pose.yaw - before.yaw) * flat, pose.pitch - before.pitch);
      const [x, y, z] = before.position;
      const move = Math.hypot(pose.position[0] - x, pose.position[1] - y, pose.position[2] - z);
      if ((turn * 1000) / dt > limits.turn) say(`turns ${Math.round((turn * 1000) / dt)}°/s`);
      if ((move * 1000) / dt > limits.move) say(`moves ${((move * 1000) / dt).toFixed(1)} blocks/s`);
    }
    before = pose;
    shot = cue;
    const stands =
      track && poseAt(track.samples, ui.t - 3000).walked === poseAt(track.samples, ui.t + 3000).walked;
    dt = stands ? 4 * DT : DT;
  }
  return out;
}

describe('quiet cameras over the whole replay', { timeout: 60_000 }, () => {
  it.each<[ReplayCameraName | 'auto', string, Limits]>([
    ['auto', '', { turn: 240, move: 16, near: 1.5, hidden: 600 }],
    ['pov', 'SpielerX', { turn: 260, move: 8 }],
    ['pov', 'SpielerY', { turn: 260, move: 8 }],
    ['pov', 'SpielerZ', { turn: 260, move: 8 }],
    ['bodycam', 'SpielerX', { turn: 260, move: 8 }],
    ['bodycam', 'SpielerY', { turn: 260, move: 8 }],
    ['drone', 'SpielerX', { turn: 200, move: 16, near: 1.1, hidden: 600 }],
    ['drone', 'SpielerY', { turn: 200, move: 16, near: 1.1, hidden: 600 }],
    ['drone', 'SpielerZ', { turn: 200, move: 16, near: 1.1, hidden: 600 }],
  ])('%s %s', (camera, target, limits) => {
    expect(flaws(camera, target, limits)).toEqual([]);
  });

  // The user picks the angle here. Where a tunnel leaves no room for it the camera passes the
  // figure closely and brushes a corner, but it does not jump.
  it.each(['SpielerX', 'SpielerY', 'item'])('marker %s', (target) => {
    const found = flaws('marker', target, { turn: 400, move: 20, near: 0.9 });
    expect(found.filter((flaw) => !flaw.endsWith('in a block'))).toEqual([]);
    expect(found.length).toBeLessThan(12);
  });
});

describe('input', () => {
  let engine: ReplayEngine;
  beforeAll(() => {
    engine = start();
  });

  it('the scene follows the mouse', () => {
    engine.setCamera('drone', { instant: true, target: 'SpielerX' });
    engine.seek(engine.ui.from + 45_000);
    const before = poseOf(engine, 0);
    engine.cameras.drag('drone', 40, 0);
    const right = poseOf(engine, 16);
    // To the right: the camera goes left around the figure, the figure turns to the right.
    expect(normYaw(right.yaw - before.yaw)).toBeCloseTo(12, 0);
    engine.cameras.drag('drone', 0, 40);
    expect(poseOf(engine, 32).pitch).toBeGreaterThan(right.pitch + 5);
  });

  it('W, A, S and D fly where they say', () => {
    const rig = engine.cameras;
    for (const yaw of [0, 90, 200]) {
      rig.setFree({ position: [0, 0, 0], yaw, pitch: 0 });
      const ahead = facing(yaw, 0);
      const moved = (key: string): Vec3 => {
        rig.free.position = [0, 0, 0];
        rig.moveFree({ keys: new Set([key]) }, 1000);
        return rig.free.position;
      };
      const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[2] * b[2];
      // Minecraft: whoever looks south (+z) has the west (-x) on the right.
      const right: Vec3 = [-ahead[2], 0, ahead[0]];
      expect(dot(moved('w'), ahead)).toBeGreaterThan(7);
      expect(dot(moved('s'), ahead)).toBeLessThan(-7);
      expect(dot(moved('d'), right)).toBeGreaterThan(7);
      expect(dot(moved('a'), right)).toBeLessThan(-7);
    }
  });

  it('a jump back shows the same picture again', () => {
    engine.setCamera('drone', { instant: true, target: 'SpielerX' });
    const t = engine.ui.from + 40_000;
    engine.seek(t);
    const first = poseOf(engine, 0);
    engine.seek(t + 2_000);
    poseOf(engine, 16);
    engine.seek(t);
    expect(poseOf(engine, 32).position).toEqual(first.position);
  });
});
