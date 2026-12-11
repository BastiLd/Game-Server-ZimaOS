// Unit tests of the choreography (PLAN 11.10). (Opus 5.5)
import { describe, expect, it } from 'vitest';
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { clock } from '@/data/time';
import { MOVEMENTS, WITNESSES } from '@/data/mock/case';
import { buildReplay, rt } from '@/data/mock/replay';
import { BLOCKS } from '../world/blocks';
import { generateWorld } from '../world/generate';
import { buildChoreography, poseAt } from './generate';
import { computeRadar } from './radar';
import { sceneAt } from './state';
import { resolveWindow } from './window';

const data = buildReplay(CASE_IDS.item);
const world = generateWorld(data.seed);
const tracks = buildChoreography(data, world);
const track = (name: string) => {
  const found = tracks.get(name);
  if (!found) throw new Error(name);
  return found;
};

describe('choreography', () => {
  it('has a sample every 250 ms for the whole data window', () => {
    const samples = track(PLAYERS.suspect).samples;
    const grid = samples.filter((s) => (s.t - data.dataFrom) % data.sampleIntervalMs === 0);
    expect(grid.length).toBe(2101);
    expect(samples[0]?.t).toBe(rt('00:30:00'));
    expect(samples[samples.length - 1]?.t).toBe(rt('00:38:45'));
  });

  it('meets every waypoint of PLAN 5 and 11.5 within 0.05 blocks', () => {
    let checked = 0;
    for (const figure of data.figures) {
      if (!figure.inScene) continue;
      for (const waypoint of figure.waypoints) {
        if (!waypoint.position) continue;
        const pose = poseAt(track(figure.name).samples, waypoint.t);
        const d = Math.hypot(
          pose.x - waypoint.position[0],
          pose.y - waypoint.position[1],
          pose.z - waypoint.position[2],
        );
        expect(d, `${figure.name} ${waypoint.behaviour}`).toBeLessThanOrEqual(0.05);
        checked += 1;
      }
    }
    // Every waypoint of the table "Bewegungen" is in the data.
    for (const movement of MOVEMENTS) {
      if (movement.playerName === PLAYERS.admin) continue;
      for (const waypoint of movement.waypoints) {
        const pose = poseAt(track(movement.playerName).samples, waypoint.at - clock('00:00:00'));
        expect(Math.hypot(pose.x - waypoint.position[0], pose.z - waypoint.position[2])).toBeLessThanOrEqual(
          0.05,
        );
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('never moves faster than 5.7 blocks per second', () => {
    for (const figure of data.figures) {
      const samples = track(figure.name).samples;
      for (let i = 1; i < samples.length; i += 1) {
        const a = samples[i - 1];
        const b = samples[i];
        if (!a || !b || !b.inScene) continue;
        const v = Math.hypot(b.x - a.x, b.z - a.z) / ((b.t - a.t) / 1000);
        expect(v, `${figure.name} at ${b.t}`).toBeLessThanOrEqual(5.7);
      }
    }
  });

  it('never puts a sample into a solid block', () => {
    for (const figure of data.figures) {
      if (!figure.inScene) continue;
      for (const s of track(figure.name).samples) {
        if (!s.inScene) continue;
        const block = world.get(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z));
        expect(BLOCKS[block].solid, `${figure.name} at ${s.t}: ${s.x} ${s.y} ${s.z}`).toBe(false);
      }
    }
  });

  it('computes the radar distances of PLAN 5 for taking and drop', () => {
    for (const [id, caseId] of [
      ['take', CASE_IDS.item],
      ['drop', CASE_IDS.incident],
    ] as const) {
      const fixed = data.radarFixed.find((entry) => entry.id === id);
      if (!fixed) throw new Error(id);
      const rows = computeRadar(data, tracks, world, {
        t: fixed.t,
        position: fixed.position,
        eye: [fixed.position[0], fixed.position[1] + 1, fixed.position[2]],
        exclude: PLAYERS.suspect,
      });
      for (const expected of WITNESSES[caseId] ?? []) {
        const row = rows.find((entry) => entry.name === expected.playerName);
        expect(row?.distance, `${id} ${expected.playerName}`).toBe(Math.round(expected.distance * 10) / 10);
      }
    }
  });
});

describe('scene state (PLAN 11.10)', () => {
  it('closes the door at 00:33:15.904', () => {
    expect(sceneAt(data, tracks, rt('00:33:15.800')).door).toBe('open');
    expect(sceneAt(data, tracks, rt('00:33:15.904')).door).toBe('closed');
  });

  it('follows the item from the drop to the lava', () => {
    expect(sceneAt(data, tracks, rt('00:33:40.412')).item.state).toBe('entity');
    const resting = sceneAt(data, tracks, rt('00:33:41.100')).item.pos;
    expect(resting[0]).toBeCloseTo(152.14, 2);
    expect(resting[1]).toBeCloseTo(12.0, 2);
    expect(resting[2]).toBeCloseTo(-11.88, 2);
    expect(sceneAt(data, tracks, rt('00:33:42.539')).item.holder).toBeNull();
    expect(sceneAt(data, tracks, rt('00:33:42.540')).item.holder).toBe(PLAYERS.accomplice);
    expect(sceneAt(data, tracks, rt('00:38:40.200')).item.state).toBe('destroyed');
  });

  it('freezes SpielerX and takes him out of the scene', () => {
    const x = track(PLAYERS.suspect).samples;
    const frozen = poseAt(x, rt('00:36:10.000'));
    expect(Math.hypot(frozen.x - 151, frozen.y - 12, frozen.z + 10.5)).toBeLessThanOrEqual(0.1);
    expect(frozen.gait).toBe('frozen');
    expect(poseAt(x, rt('00:36:39.900')).inScene).toBe(true);
    expect(poseAt(x, rt('00:36:40.000')).inScene).toBe(false);
  });

  it('shows no data outside 00:30:00 to 00:38:45', () => {
    const start = clock('00:41:55.320');
    expect(resolveWindow(data, { from: String(start), to: String(start + 120_000) }).empty).toBe(true);
    const full = resolveWindow(data, {});
    expect(full.to - full.from).toBe(8 * 60_000 + 45_000);
    const log = resolveWindow(buildReplay(CASE_IDS.incident), {});
    expect([log.from, log.to]).toEqual([rt('00:32:40.412'), rt('00:34:40.412')]);
  });
});
