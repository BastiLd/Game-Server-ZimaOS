// Cavity edges for the X-ray view (PLAN 12.6, step 3). (Opus 5.5) Built once with the
// world: from every underground air cell next to a solid block, the edges where the wall
// surface bends. Flat continuations draw no line, so ramp, tunnel, chamber, niche and
// shaft show up as clean outlines.
import { BLOCKS } from './blocks';
import type { World } from './generate';

const DIRS: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function tangents(n: [number, number, number]): [[number, number, number], [number, number, number]] {
  if (n[0] !== 0)
    return [
      [0, 1, 0],
      [0, 0, 1],
    ];
  if (n[1] !== 0)
    return [
      [1, 0, 0],
      [0, 0, 1],
    ];
  return [
    [1, 0, 0],
    [0, 1, 0],
  ];
}

export function cavityEdges(world: World): Float32Array {
  const opaque = (x: number, y: number, z: number): boolean =>
    world.inside(x, y, z) && BLOCKS[world.get(x, y, z)].opaque;
  const cavity = (x: number, y: number, z: number): boolean =>
    world.inside(x, y, z) && !opaque(x, y, z) && y < world.top(x, z);
  const out: number[] = [];
  const seen = new Set<number>();
  // (Opus 5.5) Round after stage 10, part C: the bounds of this world.
  const bb = world.bounds;
  const sy = world.size.y + 2;
  const sz = world.size.z + 2;
  for (let y = bb.y0; y < bb.y1; y += 1) {
    for (let z = bb.z0; z < bb.z1; z += 1) {
      for (let x = bb.x0; x < bb.x1; x += 1) {
        if (!cavity(x, y, z)) continue;
        for (const n of DIRS) {
          if (!opaque(x + n[0], y + n[1], z + n[2])) continue;
          // The wall face lies on the side n of this cell.
          const [a, b] = tangents(n);
          for (const [t, other] of [
            [a, b],
            [b, a],
          ] as const) {
            for (const sign of [-1, 1]) {
              const nx = x + t[0] * sign;
              const ny = y + t[1] * sign;
              const nz = z + t[2] * sign;
              const flat = cavity(nx, ny, nz) && opaque(nx + n[0], ny + n[1], nz + n[2]);
              if (flat) continue;
              // Edge on the face plane, at the side `sign` of axis t, running along `other`.
              const base: [number, number, number] = [
                x + (n[0] > 0 ? 1 : 0) + t[0] * (sign > 0 ? 1 : 0),
                y + (n[1] > 0 ? 1 : 0) + t[1] * (sign > 0 ? 1 : 0),
                z + (n[2] > 0 ? 1 : 0) + t[2] * (sign > 0 ? 1 : 0),
              ];
              const end: [number, number, number] = [
                base[0] + other[0],
                base[1] + other[1],
                base[2] + other[2],
              ];
              // Edges are unit long and axis aligned: start corner and axis make the key.
              const key =
                (((base[0] - bb.x0 + 1) * sy + (base[1] - bb.y0 + 1)) * sz + (base[2] - bb.z0 + 1)) * 3 +
                (other[0] ? 0 : other[1] ? 1 : 2);
              if (seen.has(key)) continue;
              seen.add(key);
              out.push(...base, ...end);
            }
          }
        }
      }
    }
  }
  return new Float32Array(out);
}
