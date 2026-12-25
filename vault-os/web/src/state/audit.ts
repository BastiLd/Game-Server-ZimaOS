// Actions of this session that belong in the audit log (PLAN 9.21). The fixed rows of the
// case come from the provider; these are added on top while the preview runs.
import { create } from 'zustand';
import { PLAYERS } from '@/config/brand';
import { LIVE } from '@/config/live';
import { liveNow } from '@/os/clock';

export interface AuditRow {
  id: string;
  at: number;
  actor: string;
  action: string;
  target: string | null;
}

interface AuditState {
  rows: AuditRow[];
  add: (action: string, target?: string | null) => void;
}

let counter = 0;

export const useAuditStore = create<AuditState>((set) => ({
  rows: [],
  add: (action, target = null) => {
    counter += 1;
    const row: AuditRow = { id: `session-${counter}`, at: liveNow(), actor: PLAYERS.admin, action, target };
    set((state) => ({ rows: [row, ...state.rows] }));
  },
}));

/** Writes a line into the audit log of the session. Secrets (PIN, /auth code) never go in here. */
export const logAudit = (action: string, target?: string | null): void => {
  // (Opus 5.6) On a real server the plugin writes its own audit log.
  if (!LIVE) useAuditStore.getState().add(action, target);
};
