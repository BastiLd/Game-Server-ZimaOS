// Small geometry kit: everything in the office is boxes, rounded boxes, cylinders and planes
// (PLAN 10). Parts carry a vertex colour and metre-sized UVs, then merge into one mesh per
// material so that the scene stays within its draw-call budget.
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Matrix4,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** UVs in metres times `scale`, projected along the dominant axis of each normal. */
export function metricUv(geometry: BufferGeometry, scale = 1): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    let u: number;
    let v: number;
    if (nx >= ny && nx >= nz) {
      u = position.getZ(i);
      v = position.getY(i);
    } else if (ny >= nz) {
      u = position.getX(i);
      v = position.getZ(i);
    } else {
      u = position.getX(i);
      v = position.getY(i);
    }
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/** Gives every vertex one colour. */
export function paint(geometry: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

/** Sets every UV to one point (a colour swatch of the label atlas). */
export function pinUv(geometry: BufferGeometry, u: number, v: number): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u, v);
  return geometry;
}

export interface PartOptions {
  color?: string;
  /** Texture repeats per metre. */
  uvScale?: number;
  /** Edge radius; 0 gives a plain box. */
  radius?: number;
  rotation?: [number, number, number];
}

export function box(
  size: [number, number, number],
  at: [number, number, number],
  { color = '#ffffff', uvScale = 1, radius = 0, rotation }: PartOptions = {},
): BufferGeometry {
  const raw =
    radius > 0 ? new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius) : new BoxGeometry(...size);
  const geometry = raw.index ? raw.toNonIndexed() : raw;
  if (geometry !== raw) raw.dispose();
  if (rotation) geometry.applyMatrix4(new Matrix4().makeRotationFromEuler(eulerOf(rotation)));
  geometry.translate(...at);
  return paint(metricUv(geometry, uvScale), color);
}

export function cylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  at: [number, number, number],
  { color = '#ffffff', uvScale = 1, rotation }: PartOptions = {},
  open = false,
): BufferGeometry {
  const raw = new CylinderGeometry(radiusTop, radiusBottom, height, 14, 1, open);
  const geometry = raw.toNonIndexed();
  raw.dispose();
  if (rotation) geometry.applyMatrix4(new Matrix4().makeRotationFromEuler(eulerOf(rotation)));
  geometry.translate(...at);
  return paint(metricUv(geometry, uvScale), color);
}

const eulerOf = (rotation: [number, number, number]): Euler => new Euler(...rotation);

/** Merges parts into one geometry and frees the parts. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const prepared = parts.map((part) => {
    if (!part.index) return part;
    const flat = part.toNonIndexed();
    part.dispose();
    return flat;
  });
  const merged = mergeGeometries(prepared, false);
  for (const part of prepared) part.dispose();
  if (!merged) throw new Error('parts with different attributes cannot merge');
  return merged;
}
