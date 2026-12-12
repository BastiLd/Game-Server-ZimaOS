// (Opus 5.5) Where packs are kept: IndexedDB in the browser (the files never leave it),
// memory in the tests and when IndexedDB is not available.
import type { ParsedPack } from './pack';

export interface StoredPack extends ParsedPack {
  id: string;
  fileName: string;
  /** Size of the ZIP file in bytes. */
  size: number;
  addedAt: number;
}

export interface StoreState {
  /** Pack ids, highest priority first. */
  order: string[];
  disabled: string[];
  /** Key → pack id whose version is taken instead of the winner by order. */
  overrides: Record<string, string>;
}

export const EMPTY_STATE: StoreState = { order: [], disabled: [], overrides: {} };

export interface Persistence {
  load(): Promise<{ packs: StoredPack[]; state: StoreState }>;
  savePack(pack: StoredPack): Promise<void>;
  deletePack(id: string): Promise<void>;
  saveState(state: StoreState): Promise<void>;
  clear(): Promise<void>;
}

export function memoryPersistence(): Persistence {
  const packs = new Map<string, StoredPack>();
  let state: StoreState = EMPTY_STATE;
  return {
    load: async () => ({ packs: [...packs.values()], state }),
    savePack: async (pack) => void packs.set(pack.id, pack),
    deletePack: async (id) => void packs.delete(id),
    saveState: async (next) => void (state = next),
    clear: async () => {
      packs.clear();
      state = EMPTY_STATE;
    },
  };
}

const DB = 'vault-os-textures';
const PACKS = 'packs';
const META = 'meta';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbPersistence(factory: IDBFactory = indexedDB): Persistence {
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    db ??= new Promise((resolve, reject) => {
      const req = factory.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(PACKS, { keyPath: 'id' });
        req.result.createObjectStore(META);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return db;
  };
  const tx = async (
    stores: string[],
    mode: IDBTransactionMode,
    run: (t: IDBTransaction) => void,
  ): Promise<void> => {
    const t = (await open()).transaction(stores, mode);
    run(t);
    await new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  return {
    async load() {
      const t = (await open()).transaction([PACKS, META], 'readonly');
      const packs = await request(t.objectStore(PACKS).getAll() as IDBRequest<StoredPack[]>);
      const state =
        (await request(t.objectStore(META).get('state') as IDBRequest<StoreState | undefined>)) ??
        EMPTY_STATE;
      return { packs, state };
    },
    savePack: (pack) => tx([PACKS], 'readwrite', (t) => t.objectStore(PACKS).put(pack)),
    deletePack: (id) => tx([PACKS], 'readwrite', (t) => t.objectStore(PACKS).delete(id)),
    saveState: (state) => tx([META], 'readwrite', (t) => t.objectStore(META).put(state, 'state')),
    clear: () =>
      tx([PACKS, META], 'readwrite', (t) => {
        t.objectStore(PACKS).clear();
        t.objectStore(META).clear();
      }),
  };
}
