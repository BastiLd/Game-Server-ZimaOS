// (Opus 5.5) Reads pack files in a Web Worker (with progress) and adds them to the store.
// Falls back to the main thread where no worker can be started.
import { PackError, parsePack, type PackErrorCode, type ParsedPack } from './pack';
import type { WorkerReply, WorkerRequest } from './pack.worker';
import type { TextureStore } from './store';

export type Progress = (done: number, total: number) => void;

/** Where the last pack was read: in the Web Worker or, as the fallback, on the main thread. */
let lastReader: 'worker' | 'main' | null = null;
export const packReader = (): 'worker' | 'main' | null => lastReader;

let worker: Worker | null = null;
let nextId = 1;

function startWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  return worker;
}

function parseInWorker(bytes: ArrayBuffer, name: string, onProgress: Progress): Promise<ParsedPack> {
  const w = startWorker();
  if (!w) {
    lastReader = 'main';
    return parsePack(new Uint8Array(bytes), name, onProgress);
  }
  const id = nextId;
  nextId += 1;
  return new Promise((resolve, reject) => {
    const listener = (event: MessageEvent<WorkerReply>) => {
      const reply = event.data;
      if (reply.id !== id) return;
      if (reply.type === 'progress') onProgress(reply.done, reply.total);
      else {
        w.removeEventListener('message', listener);
        w.removeEventListener('error', failed);
        if (reply.type === 'done') {
          lastReader = 'worker';
          resolve(reply.pack);
        } else reject(new PackError(reply.code as PackErrorCode));
      }
    };
    const failed = () => {
      w.removeEventListener('message', listener);
      w.removeEventListener('error', failed);
      worker = null;
      // The worker could not run (old browser, blocked script): read on the main thread.
      lastReader = 'main';
      parsePack(new Uint8Array(bytes), name, onProgress).then(resolve, reject);
    };
    w.addEventListener('message', listener);
    w.addEventListener('error', failed);
    const request: WorkerRequest = { id, name, bytes };
    w.postMessage(request);
  });
}

/** (Opus 5.6) Reads a pack that is already in memory (also used for downloads from the panel). */
export async function importBytes(
  store: TextureStore,
  bytes: ArrayBuffer,
  name: string,
  onProgress: Progress = () => undefined,
): Promise<string> {
  // The worker takes the bytes over, so their size is read before.
  const size = bytes.byteLength;
  const parsed = await parseInWorker(bytes, name, onProgress);
  return store.add(parsed, name, size);
}

/** Reads one file and adds it as the lowest-priority pack. Throws PackError with a code. */
export async function importPack(
  store: TextureStore,
  file: File,
  onProgress: Progress = () => undefined,
): Promise<string> {
  return importBytes(store, await file.arrayBuffer(), file.name, onProgress);
}
