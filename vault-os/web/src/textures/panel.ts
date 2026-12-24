// (Opus 5.6) Textures of a Minecraft version, fetched through the CraftControl panel. The
// panel gets them straight from Mojang when somebody asks for a version (backend/textures.py);
// VAULT-OS itself ships none of them. Without a panel the user can load "1.21.3.jar" by hand.
import { create } from 'zustand';
import { importBytes } from './load';
import { PackError } from './pack';
import type { PanelOverview } from './servers';
import type { TextureStore } from './store';

export type PanelState = 'none' | 'loading' | 'ready' | 'auth' | 'offline';

interface PanelStore {
  state: PanelState;
  /** Releases to choose from, newest first; empty while the panel has not answered. */
  versions: string[];
  latest: string | null;
}
export const usePanelStore = create<PanelStore>(() => ({ state: 'none', versions: [], latest: null }));

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
/** The panel's own page keeps its access token here; both pages share one origin. */
const TOKEN_KEY = 'craftcontrol_token';
/** Development and the checks: address of a panel, for example "http://localhost:8899". */
const DEV_KEY = 'vaultos.panel';

/** Address in front of "/api/…", or null when VAULT-OS does not run inside the panel. */
export function panelAddress(): string | null {
  if (typeof window === 'undefined') return null;
  if (BASE_PATH === '/vault') return '';
  return process.env.NODE_ENV === 'development' ? window.localStorage.getItem(DEV_KEY) : null;
}

function ask(address: string, path: string): Promise<Response> {
  const token = window.localStorage.getItem(TOKEN_KEY);
  return fetch(`${address}${path}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
}

/** Asks the panel for its servers and the versions, then fetches what the servers need. */
export async function connectPanel(store: TextureStore): Promise<void> {
  const address = panelAddress();
  if (address === null || usePanelStore.getState().state === 'loading') return;
  usePanelStore.setState({ state: 'loading' });
  try {
    const answer = await ask(address, '/api/textures/overview');
    if (!answer.ok) {
      usePanelStore.setState({ state: answer.status === 401 ? 'auth' : 'offline' });
      return;
    }
    const overview = (await answer.json()) as PanelOverview;
    usePanelStore.setState({ state: 'ready', versions: overview.versions, latest: overview.latest });
    store.setServers(overview.servers.map((server) => ({ ...server, source: 'panel' as const })));
    await syncBases(store);
  } catch {
    usePanelStore.setState({ state: 'offline' });
  }
}

const running = new Map<string, Promise<void>>();

const codeOf = (status: number): string =>
  status === 401 ? 'auth' : status === 400 || status === 404 ? 'unknown-version' : 'mojang';

async function fetchBase(store: TextureStore, version: string): Promise<void> {
  const address = panelAddress();
  if (address === null) {
    store.setBaseStatus(version, { state: 'error', code: 'no-panel' });
    return;
  }
  store.setBaseStatus(version, { state: 'loading', done: 0, total: 0 });
  try {
    const answer = await ask(address, `/api/textures/${encodeURIComponent(version)}`);
    if (!answer.ok) {
      store.setBaseStatus(version, { state: 'error', code: codeOf(answer.status) });
      return;
    }
    const bytes = await answer.arrayBuffer();
    await importBytes(store, bytes, `minecraft-${version}.zip`, (done, total) =>
      store.setBaseStatus(version, { state: 'loading', done, total }),
    );
    if (!store.hasBase(version)) throw new PackError('corrupt');
  } catch (error) {
    store.setBaseStatus(version, {
      state: 'error',
      code: error instanceof PackError ? 'corrupt' : 'offline',
    });
  }
}

/** Fetches one version once, however often it is asked for. */
export function loadBase(store: TextureStore, version: string): Promise<void> {
  if (store.hasBase(version)) return Promise.resolve();
  let job = running.get(version);
  if (!job) {
    job = fetchBase(store, version).finally(() => running.delete(version));
    running.set(version, job);
  }
  return job;
}

/** Fetches every version the servers need and that is not here yet, one after the other. */
export async function syncBases(store: TextureStore): Promise<void> {
  await store.load();
  for (const version of store.wantedVersions()) await loadBase(store, version);
}
