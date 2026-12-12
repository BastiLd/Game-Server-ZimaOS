// (Opus 5.5) Which object a pointer ray means. One function for hover, click, double click,
// the tooltip and the checks, so they can never disagree.
//
// The rule: what you see is what you hit.
// 1. Objects that are not drawn do not count: hidden themselves or below a hidden parent
//    (the folders of a closed drawer, the glow of a folder that is not lit, the desk folder
//    while it is in the drawer). Three.js raycasts them anyway, so the pick filters them.
// 2. Invisible hit areas (an invisible mesh with `userData.hit`, under visible parents) catch
//    the pointer in front of decorative surfaces: the slightly larger drawer fronts, the
//    pages and page corners above the sheets, the backdrop behind the room.
// 3. The nearest drawn surface ends the search. If it stands for a specific object (a
//    folder, a drawer), it wins, even over a hit area in front of it. A drawn surface
//    without a hit of its own (a divider, the cabinet, a sheet) or one that is only
//    background lets a hit area in front of it win; otherwise nothing is hit.
import type { Object3D } from 'three';
import type { Hit } from './rig/cabinet';

/** The part of a three.js intersection the pick needs. */
export interface PickIntersection {
  object: Object3D;
  distance: number;
}

/** The hit an object stands for: its own `userData.hit` or the nearest one of its parents. */
export function hitOf(object: Object3D): Hit | null {
  for (let node: Object3D | null = object; node; node = node.parent) {
    const hit = node.userData.hit as Hit | undefined;
    if (hit) return hit;
  }
  return null;
}

/** True when every parent of the object is drawn (the object itself is not looked at). */
export function parentsVisible(object: Object3D): boolean {
  for (let node = object.parent; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/** Picks the hit of a ray; `intersections` are sorted by distance, nearest first. */
export function pickHit(intersections: readonly PickIntersection[]): Hit | null {
  let area: Hit | null = null;
  for (const { object } of intersections) {
    if (!parentsVisible(object)) continue;
    if (!object.visible) {
      // An invisible hit area: remember the nearest one, look further for a surface.
      const own = object.userData.hit as Hit | undefined;
      if (own && !area) area = own;
      continue;
    }
    const hit = hitOf(object);
    if (hit && hit.kind !== 'background') return hit;
    return area ?? hit;
  }
  return area;
}
