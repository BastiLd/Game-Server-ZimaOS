// (Opus 5.5) Round after stage 10, part C: reads a vaultscene and builds the world off the main
// thread (decode, light, meshes), with progress. The typed arrays go back as transfers.
import { buildScene, type BuildOptions, type BuildProgress, type BuildReport } from './build';
import type { WorldBounds } from './generate';
import type { TorchSpot } from './layout';
import type { MeshData } from './mesh';
import { readScene, SceneError, type VaultScene } from './vaultscene';

export type BuildRequest = {
  id: number;
  source: string | Uint8Array | VaultScene;
  options: BuildOptions;
};

/** A world as plain data (the class does not survive postMessage). */
export interface WorldPayload {
  bounds: WorldBounds;
  data: Uint8Array;
  height: Int16Array;
  torches: TorchSpot[];
  trees: [number, number, number][];
  loaded: string[] | null;
}

export type BuildReply =
  | { id: number; type: 'progress'; progress: BuildProgress }
  | {
      id: number;
      type: 'done';
      world: WorldPayload;
      field: { sky: Uint8Array; block: Uint8Array };
      meshes: MeshData[];
      report: BuildReport;
    }
  | { id: number; type: 'error'; code: string; detail: string };

const post = (reply: BuildReply, transfer: Transferable[] = []): void =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(reply, transfer);

self.onmessage = async (event: MessageEvent<BuildRequest>) => {
  const { id, source, options } = event.data;
  try {
    const scene =
      typeof source === 'object' && !(source instanceof Uint8Array) ? source : await readScene(source);
    const built = buildScene(scene, options, (progress) => post({ id, type: 'progress', progress }));
    const w = built.world;
    const transfer: Transferable[] = [
      w.data.buffer,
      w.height.buffer,
      built.field.sky.buffer,
      built.field.block.buffer,
    ];
    for (const m of built.meshes)
      transfer.push(
        m.positions.buffer,
        m.normals.buffer,
        m.uvs.buffer,
        m.colors.buffer,
        m.light.buffer,
        m.indices.buffer,
      );
    post(
      {
        id,
        type: 'done',
        world: {
          bounds: w.bounds,
          data: w.data,
          height: w.height,
          torches: w.torches,
          trees: w.trees as [number, number, number][],
          loaded: w.loaded ? [...w.loaded] : null,
        },
        field: built.field,
        meshes: built.meshes,
        report: { ...built.report, where: 'worker' },
      },
      transfer as ArrayBuffer[],
    );
  } catch (error) {
    post({
      id,
      type: 'error',
      code: error instanceof SceneError ? error.code : 'build',
      detail: error instanceof Error ? error.message : String(error),
    });
  }
};
