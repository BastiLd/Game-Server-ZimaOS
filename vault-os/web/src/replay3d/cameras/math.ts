// Angles of the replay cameras: Minecraft yaw (0 south, 90 west) and pitch (positive looks
// down). (Opus 5.6) Taken out of rig.ts, the planner needs them too.
import type { Vec3 } from '@/data/types';

export const RAD = Math.PI / 180;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const normYaw = (yaw: number): number => ((((yaw + 180) % 360) + 360) % 360) - 180;

/** Yaw and pitch that look from one point at another. */
export function lookAngles(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return { yaw: Math.atan2(-dx, dz) / RAD, pitch: -Math.atan2(dy, Math.hypot(dx, dz)) / RAD };
}

/** Unit vector a yaw and pitch look along. */
export function facing(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch * RAD);
  return [-Math.sin(yaw * RAD) * cp, -Math.sin(pitch * RAD), Math.cos(yaw * RAD) * cp];
}

/**
 * Weights of a soft window: 1 in the middle, 0 with slope 0 at the edges. An average with it
 * has no corners, however hard the values under it jump.
 */
export const soft = (u: number): number => (Math.abs(u) >= 1 ? 0 : (1 - u * u) ** 2);
