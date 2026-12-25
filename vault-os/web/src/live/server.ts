// The server as it is right now, asked every few seconds while somebody is signed in. (Opus 5.6)
import { create } from 'zustand';
import { call } from './api';
import { refreshRights } from './session';
import type { Metric, OnlineReply, ServerReply } from './types';

const STEP_MS = 3000;
const KEPT = 120;
/** Every how many rounds the rights are read again. */
const RIGHTS_ROUNDS = 5;

interface LiveState {
  /** False while the server does not answer. */
  up: boolean;
  server: ServerReply | null;
  metrics: Metric[];
  online: OnlineReply | null;
  start: () => void;
  stop: () => void;
}

let timer: number | null = null;
let round = 0;

export const useLiveServer = create<LiveState>((set, get) => {
  const ask = async (): Promise<void> => {
    const first = get().metrics.length === 0;
    try {
      const [server, online] = await Promise.all([
        call<ServerReply>(first ? '/server?history=1' : '/server', { idle: true }),
        call<OnlineReply>('/online', { idle: true }),
      ]);
      const last = get().metrics.at(-1)?.at ?? 0;
      const fresh = server.metrics.filter((point) => point.at > last);
      set((state) => ({ up: true, server, online, metrics: [...state.metrics, ...fresh].slice(-KEPT) }));
      round += 1;
      if (round % RIGHTS_ROUNDS === 0) await refreshRights();
    } catch {
      set({ up: false });
    }
  };
  const again = async (): Promise<void> => {
    if (!document.hidden) await ask();
    if (timer !== null) timer = window.setTimeout(() => void again(), STEP_MS);
  };
  return {
    up: true,
    server: null,
    metrics: [],
    online: null,
    start: () => {
      if (timer !== null) return;
      timer = window.setTimeout(() => void again(), 0);
    },
    stop: () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      set({ up: true, server: null, metrics: [], online: null });
    },
  };
});
