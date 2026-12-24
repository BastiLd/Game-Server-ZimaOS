// (Opus 5.5) Where packs are kept: IndexedDB in the browser (the files never leave it),
// memory in the tests and when IndexedDB is not available.
import type { ParsedPack } from './pack';

export interface StoredPack extends ParsedPack {
  /** Own packs: a random id. Textures of a Minecraft version: "vanilla-<version>". */
  id: string;
  fileName: string;
  /** Size of the ZIP file in bytes. */
  size: number;
  addedAt: number;
}

/**
 * (Opus 5.6) Where a server takes the textures from that no pack has: 'auto' = the Minecraft
 * version of the server, 'none' = the own placeholders, else a fixed version like "1.21.3".
 */
export type BaseChoice = 'auto' | 'none' | (string & {});

/** (Opus 5.6) The look of one server. */
export interface ServerLook {
  /** Whether the own packs apply to this server (always, while `everywhere` is on). */
  packs: boolean;
  base: BaseChoice;
}

export interface StoreState {
  /** Pack ids, highest priority first. */
  order: string[];
  disabled: string[];
  /** Key → pack id whose version is taken instead of the winner by order. */
  overrides: Record<string, string>;
  /** (Opus 5.6) All servers look like the own packs, whatever their single setting says. */
  everywhere: boolean;
  /** (Opus 5.6) Look per server id; servers without an entry use DEFAULT_LOOK. */
  looks: Record<string, ServerLook>;
  /** (Opus 5.6) Id of the server whose look VAULT-OS shows; null = the first one. */
  shown: string | null;
}

export const DEFAULT_LOOK: ServerLook = { packs: true, base: 'none' };
export const EMPTY_STATE: StoreState = {
  order: [],
  disabled: [],
  overrides: {},
  everywhere: true,
  looks: {},
  shown: null,
};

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
      // A state saved before 1.5.0 has no server settings yet.
      const saved = await request(
        t.objectStore(META).get('state') as IDBRequest<Partial<StoreState> | undefined>,
      );
      return { packs, state: { ...EMPTY_STATE, ...saved } };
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
