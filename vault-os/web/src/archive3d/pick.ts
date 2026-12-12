// (Opus 5.5) Which object a pointer ray means. One function for hover, click, double click,
// the tooltip and the checks, so they can never disagree.
import type { Object3D } from 'three';
import type { Hit } from './rig/cabinet';

/** The part of a three.js intersection the pick needs. */
export interface PickIntersection {
  object: Object3D;
  distance: number;
}

/**
 * Old rule (stage 5): the nearest intersected object decides, invisible or not, and only its
 * own `userData.hit` counts.
 */
export function pickHit(intersections: readonly PickIntersection[]): Hit | null {
  const first = intersections[0];
  return first ? ((first.object.userData.hit as Hit | undefined) ?? null) : null;
}
