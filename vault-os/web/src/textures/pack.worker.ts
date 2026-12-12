// (Opus 5.5) Reads one resource pack off the main thread and reports progress.
import { PackError, parsePack } from './pack';

export type WorkerRequest = { id: number; name: string; bytes: ArrayBuffer };
export type WorkerReply =
  | { id: number; type: 'progress'; done: number; total: number }
  | { id: number; type: 'done'; pack: import('./pack').ParsedPack }
  | { id: number; type: 'error'; code: string };

const post = (reply: WorkerReply, transfer: Transferable[] = []): void =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(reply, transfer);

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, name, bytes } = event.data;
  try {
    const pack = await parsePack(new Uint8Array(bytes), name, (done, total) =>
      post({ id, type: 'progress', done, total }),
    );
    post(
      { id, type: 'done', pack },
      pack.textures.map((t) => t.png.buffer as ArrayBuffer),
    );
  } catch (error) {
    post({ id, type: 'error', code: error instanceof PackError ? error.code : 'corrupt' });
  }
};
