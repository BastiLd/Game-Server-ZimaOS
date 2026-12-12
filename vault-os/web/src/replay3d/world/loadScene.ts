// (Opus 5.5) Round after stage 10, part C: loadScene(source, options) builds the 3D world of a
// vaultscene in a Web Worker (decode, light, meshes) and reports progress. Sources: a URL
// under public/ (".json" or ".json.gz"), the bytes or text of a file, a parsed scene, or a
// snapshot kept in memory ("mem:<id>", made by the case wizard). Without a worker the same
// code runs on the main thread.
import { asset } from '@/config/brand';
import {
  buildScene,
  type BuildOptions,
  type BuildProgress,
  type BuildReport,
  type BuiltWorld,
} from './build';
import type { BuildReply, BuildRequest, WorldPayload } from './build.worker';
import { World } from './generate';
import type { MeshData } from './mesh';
import { readScene, SceneError, type SceneErrorCode, type VaultScene } from './vaultscene';

export type SceneSource = string | Uint8Array | VaultScene;

/** The demo crime scene (written by `npm run scene:export`). */
export const DEMO_SCENE = '/scenes/tatort-demo.vaultscene.json';

// ---- snapshots in memory (the case wizard of the prototype) ------------------------------

const memory = new Map<string, { text: string; name: string }>();
let memoryId = 0;

export function keepScene(text: string, name: string): string {
  memoryId += 1;
  const id = `mem:${memoryId}`;
  memory.set(id, { text, name });
  return id;
}

/** File name shown in the WELT area. */
export function sourceName(source: string): string {
  return memory.get(source)?.name ?? source.split('/').pop() ?? source;
}

/** Raw file bytes of a source (URL or memory). */
export async function fetchScene(source: string): Promise<Uint8Array> {
  const kept = memory.get(source);
  if (kept) return new TextEncoder().encode(kept.text);
  const response = await fetch(asset(source));
  if (!response.ok) throw new SceneError('json', `HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Reads a source to a checked scene (gzip is recognised by its first bytes). */
export async function openScene(source: SceneSource): Promise<{ scene: VaultScene; bytes: number }> {
  if (typeof source === 'string' && (source.startsWith('/') || source.startsWith('mem:'))) {
    const bytes = await fetchScene(source);
    return { scene: await readScene(bytes), bytes: bytes.byteLength };
  }
  if (typeof source === 'string' || source instanceof Uint8Array) {
    const bytes =
      typeof source === 'string' ? new TextEncoder().encode(source).byteLength : source.byteLength;
    return { scene: await readScene(source), bytes };
  }
  return { scene: source, bytes: 0 };
}

// ---- building ----------------------------------------------------------------------------

function worldOf(payload: WorldPayload): World {
  const world = new World(payload.bounds);
  world.data.set(payload.data);
  world.height.set(payload.height);
  world.torches = payload.torches;
  world.trees = payload.trees;
  world.loaded = payload.loaded ? new Set(payload.loaded) : null;
  return world;
}

let worker: Worker | null = null;
let nextId = 1;

function startWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  return worker;
}

const onMain = async (scene: VaultScene, options: BuildOptions, onProgress: (p: BuildProgress) => void) => {
  // Give the browser a frame for the progress bar before the long synchronous run.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return buildScene(scene, options, onProgress);
};

/** Builds the world of a scene. Throws SceneError with a code for broken files. */
export async function loadScene(
  source: SceneSource,
  options: BuildOptions,
  onProgress: (progress: BuildProgress) => void = () => undefined,
): Promise<BuiltWorld> {
  const { scene } = await openScene(source);
  const w = startWorker();
  if (!w) return onMain(scene, options, onProgress);
  const id = nextId;
  nextId += 1;
  return new Promise<BuiltWorld>((resolve, reject) => {
    const done = (): void => {
      w.removeEventListener('message', listener);
      w.removeEventListener('error', failed);
    };
    const listener = (event: MessageEvent<BuildReply>) => {
      const reply = event.data;
      if (reply.id !== id) return;
      if (reply.type === 'progress') {
        onProgress(reply.progress);
        return;
      }
      done();
      if (reply.type === 'error') reject(new SceneError(reply.code as SceneErrorCode, reply.detail));
      else
        resolve({
          world: worldOf(reply.world),
          field: reply.field,
          meshes: reply.meshes as MeshData[],
          report: reply.report as BuildReport,
        });
    };
    const failed = (): void => {
      done();
      worker = null;
      // The worker could not start (old browser, blocked script): build on the main thread.
      onMain(scene, options, onProgress).then(resolve, reject);
    };
    w.addEventListener('message', listener);
    w.addEventListener('error', failed);
    const request: BuildRequest = { id, source: scene, options };
    w.postMessage(request);
  });
}
