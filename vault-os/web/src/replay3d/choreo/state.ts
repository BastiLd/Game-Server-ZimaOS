// Everything in the scene that changes over time besides the figures (PLAN 11.4 and 11.5):
// the shovel, chest lid, tripwire, lamp, lever, piston door, signal pulses, the lockdown
// cage and the effect labels. (Opus 5.5) Pure functions of the replay time, so that a jump
// to any time shows the same picture as playing up to it.
import type {
  DirectorCue,
  ReplayData,
  ReplayEvent,
  ReplayItemPhase,
  ReplayItemState,
  Vec3,
} from '@/data/types';
import { CHEST, SIGNAL_LEVER_TO_DOOR, SIGNAL_WIRE_TO_LAMP } from '../world/layout';
import { EYE, poseAt, type Sample, type Track } from './generate';

export const DROP_POINT: Vec3 = [152.14, 12.0, -11.88];
export const LAVA_POINT: Vec3 = [153.5, 11.875, -9.5];
const CHEST_INSIDE: Vec3 = [CHEST[0] + 0.5, CHEST[1] + 0.4, CHEST[2] + 0.5];
const ARC_MS = 600;
const PICKUP_MS = 250;
const LABEL_MS = 4000;

export interface ItemView {
  state: ReplayItemState;
  holder: string | null;
  slot: string | null;
  /** Without the hover of the entity. */
  pos: Vec3;
  /** True while it lies on the ground (it spins and hovers there). */
  resting: boolean;
}

export interface Pulse {
  path: Vec3[];
  /** 0 to 1 along the path. */
  f: number;
}

export type LabelKind = 'holder' | 'destroyed' | 'teleported';
export interface EffectLabel {
  kind: LabelKind;
  position: Vec3;
  /** 0 to 1 over its four seconds. */
  f: number;
  name?: string;
}

export interface SceneState {
  t: number;
  door: 'open' | 'closed';
  /** Extension of the pistons, 0 (in) to 1 (out). */
  piston: number;
  lamp: boolean;
  /** 0 off, 1 pulled. */
  lever: number;
  chestLid: number;
  tripwire: boolean;
  pulses: Pulse[];
  /** Lockdown cage: 0 none, up to 1 standing; `collapse` runs after the teleport. */
  cage: { f: number; collapse: boolean; at: Vec3 } | null;
  /** Dissolving figure after the teleport (0 to 1). */
  dissolve: { name: string; f: number; at: Vec3 } | null;
  item: ItemView;
  labels: EffectLabel[];
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp3 = (a: Vec3, b: Vec3, f: number): Vec3 => [
  a[0] + (b[0] - a[0]) * f,
  a[1] + (b[1] - a[1]) * f,
  a[2] + (b[2] - a[2]) * f,
];

/** Right hand of a figure (held items sit there). (Opus 5.6) It hangs on the body, not the head. */
export function handOf(pose: Sample): Vec3 {
  const yaw = (pose.body * Math.PI) / 180;
  const fx = -Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = -fz;
  const rz = fx;
  const up = pose.gait === 'sneak' ? 0.6 : 0.75;
  return [pose.vx + rx * 0.34 + fx * 0.28, pose.y + up, pose.vz + rz * 0.34 + fz * 0.28];
}

export const eyeOf = (pose: Sample): Vec3 => [
  pose.x,
  pose.y + (pose.gait === 'sneak' ? EYE.sneak : EYE.stand),
  pose.z,
];

function eventTime(data: ReplayData, kind: ReplayEvent['kind']): number | null {
  return data.events.find((e) => e.kind === kind)?.t ?? null;
}

function phaseAt(phases: readonly ReplayItemPhase[], t: number): ReplayItemPhase {
  let current = phases[0] as ReplayItemPhase;
  for (const phase of phases) if (phase.from <= t) current = phase;
  return current;
}

/** Arc of a throw: straight in the ground plan, a parabola upwards. */
const arc = (a: Vec3, b: Vec3, f: number, height: number): Vec3 => {
  const p = lerp3(a, b, f);
  return [p[0], p[1] + height * 4 * f * (1 - f), p[2]];
};

export function itemAt(data: ReplayData, tracks: ReadonlyMap<string, Track>, t: number): ItemView {
  const phase = phaseAt(data.item.phases, t);
  const base = { state: phase.state, holder: phase.holder, slot: phase.slot };
  const holderPose = (name: string | null, at: number): Sample | null => {
    const track = name ? tracks.get(name) : undefined;
    return track ? poseAt(track.samples, at) : null;
  };
  if (phase.state === 'chest') return { ...base, pos: CHEST_INSIDE, resting: false };
  if (phase.state === 'held') {
    const pose = holderPose(phase.holder, t);
    return { ...base, pos: pose ? handOf(pose) : CHEST_INSIDE, resting: false };
  }
  if (phase.state === 'entity') {
    const before = data.item.phases[data.item.phases.indexOf(phase) - 1];
    const thrower = holderPose(before?.holder ?? null, phase.from);
    const f = (t - phase.from) / ARC_MS;
    if (f < 1 && thrower) return { ...base, pos: arc(handOf(thrower), DROP_POINT, f, 0.6), resting: false };
    return { ...base, pos: DROP_POINT, resting: true };
  }
  if (phase.state === 'thrown') {
    const before = data.item.phases[data.item.phases.indexOf(phase) - 1];
    const thrower = holderPose(before?.holder ?? null, phase.from);
    const next = data.item.phases[data.item.phases.indexOf(phase) + 1];
    const duration = (next?.from ?? phase.from + 500) - phase.from;
    const f = clamp01((t - phase.from) / duration);
    return { ...base, pos: arc(thrower ? handOf(thrower) : LAVA_POINT, LAVA_POINT, f, 0.5), resting: false };
  }
  return { ...base, pos: LAVA_POINT, resting: false };
}

/** Where the item is drawn: like `itemAt`, plus the short flight into the hand on pickup. */
export function itemDrawPos(data: ReplayData, tracks: ReadonlyMap<string, Track>, t: number): Vec3 {
  const view = itemAt(data, tracks, t);
  const pickup = eventTime(data, 'pickup');
  if (pickup !== null && view.state === 'held' && t >= pickup && t < pickup + PICKUP_MS) {
    return lerp3(DROP_POINT, view.pos, (t - pickup) / PICKUP_MS);
  }
  return view.pos;
}

export function sceneAt(data: ReplayData, tracks: ReadonlyMap<string, Track>, t: number): SceneState {
  const at = (kind: ReplayEvent['kind']): number => eventTime(data, kind) ?? Number.POSITIVE_INFINITY;
  const take = at('take');
  const tripwire = at('tripwire');
  const lamp = at('lamp');
  const lever = at('lever');
  const door = at('door');
  const lockdown = at('lockdown');
  const teleport = at('teleport');
  const destroy = at('destroy');
  const pickup = at('pickup');

  const pulses: Pulse[] = [];
  if (t >= tripwire && t < lamp)
    pulses.push({ path: SIGNAL_WIRE_TO_LAMP, f: (t - tripwire) / (lamp - tripwire) });
  if (t >= lever && t < door) pulses.push({ path: SIGNAL_LEVER_TO_DOOR, f: (t - lever) / (door - lever) });

  let chestLid = 0;
  if (t >= take - 250 && t < take + 1500) {
    chestLid =
      t < take
        ? clamp01((t - (take - 250)) / 250)
        : t < take + 1000
          ? 1
          : 1 - clamp01((t - take - 1000) / 500);
  }

  const frozenName = data.events.find((e) => e.kind === 'teleport')?.actor ?? null;
  const frozenTrack = frozenName ? tracks.get(frozenName) : undefined;
  const frozenPose = frozenTrack ? poseAt(frozenTrack.samples, Math.min(t, teleport - 1)) : null;
  const spot: Vec3 = frozenPose ? [frozenPose.vx, frozenPose.y, frozenPose.vz] : DROP_POINT;
  let cage: SceneState['cage'] = null;
  if (t >= lockdown && t < teleport) cage = { f: clamp01((t - lockdown) / 400), collapse: false, at: spot };
  else if (t >= teleport && t < teleport + 600)
    cage = { f: 1 - (t - teleport) / 600, collapse: true, at: spot };
  const dissolve =
    frozenName && t >= teleport && t < teleport + 600
      ? { name: frozenName, f: (t - teleport) / 600, at: spot }
      : null;

  const labels: EffectLabel[] = [];
  const holder = data.events.find((e) => e.kind === 'pickup')?.actor ?? undefined;
  if (t >= pickup && t < pickup + LABEL_MS && holder) {
    const pose = tracks.get(holder);
    const p = pose ? poseAt(pose.samples, t) : null;
    labels.push({
      kind: 'holder',
      position: p ? [p.vx, p.y + 2.3, p.vz] : DROP_POINT,
      f: (t - pickup) / LABEL_MS,
      name: holder,
    });
  }
  if (t >= destroy && t < destroy + LABEL_MS)
    labels.push({
      kind: 'destroyed',
      position: [LAVA_POINT[0], LAVA_POINT[1] + 1.2, LAVA_POINT[2]],
      f: (t - destroy) / LABEL_MS,
    });
  if (t >= teleport && t < teleport + LABEL_MS)
    labels.push({
      kind: 'teleported',
      position: [spot[0], spot[1] + 2.2, spot[2]],
      f: (t - teleport) / LABEL_MS,
    });

  return {
    t,
    door: t >= door ? 'closed' : 'open',
    piston: t >= door ? clamp01((t - door) / 300) : 0,
    lamp: t >= lamp,
    lever: t >= lever ? clamp01((t - lever) / 150) : 0,
    chestLid,
    tripwire: t >= tripwire,
    pulses,
    cage,
    dissolve,
    item: itemAt(data, tracks, t),
    labels,
  };
}

/** The director cue in force at a time: the last one at or before it (PLAN 11.6). */
export function cueAt(director: readonly DirectorCue[], t: number): DirectorCue | null {
  let current: DirectorCue | null = null;
  for (const cue of director) if (cue.t <= t) current = cue;
  return current ?? director[0] ?? null;
}
