// (Opus 5.5) Round after stage 10, part C: the crime-scene snapshot of the prototype. The
// diorama generator is the source: `npm run scene:export` writes it to
// public/scenes/tatort-demo.vaultscene.json, and the case wizard ([3D-TATORT-REPLAY
// GENERIEREN]) makes the same snapshot in the browser. The real plugin will read the live
// world instead (docs/WELTFORMAT.md).
import type { ReplayData, Vec3 } from '@/data/types';
import { generateWorld, type World } from './generate';
import { importantColumns } from './important';
import { SURFACE } from './layout';
import { encodeScene, stringifyScene, type VaultScene } from './vaultscene';

/** Middle of the places with events of the case, on the surface. */
export function caseFocus(data: ReplayData): Vec3 {
  const points = data.events.flatMap((e) => (e.position ? [e.position] : []));
  if (points.length === 0) return [0, SURFACE, 0];
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[2]);
  return [
    Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
    SURFACE,
    Math.round((Math.min(...zs) + Math.max(...zs)) / 2),
  ];
}

export function demoScene(
  data: ReplayData,
  world: World = generateWorld(data.seed),
  createdAt?: string,
): VaultScene {
  return encodeScene(world, {
    world: 'world',
    dimension: 'minecraft:overworld',
    focus: caseFocus(data),
    important: importantColumns(data, { from: data.from, to: data.to }),
    source: `VAULT-OS Prototyp: Diorama-Generator, Seed ${data.seed} (keine echte Welt)`,
    createdAt,
  });
}

/** Snapshot as text, for the case wizard (kept in memory, see loadScene.keepScene). */
export function snapshotText(
  data: ReplayData,
  createdAt: string,
): { text: string; chunks: number; bytes: number } {
  const scene = demoScene(data, generateWorld(data.seed), createdAt);
  const text = stringifyScene(scene);
  return { text, chunks: scene.chunks.length, bytes: new TextEncoder().encode(text).byteLength };
}
