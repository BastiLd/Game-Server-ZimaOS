// The live lockdown of this session (PLAN 9.11). It is global so that other windows
// (player list, map, alarms) can show the same state later.
import { create } from 'zustand';
import type { LockdownMode } from '@/data/types';

export interface LiveLockdown {
  targetUuid: string;
  targetName: string;
  mode: LockdownMode;
  reason: string;
  block: boolean;
  isolateChat: boolean;
  combatLog: boolean;
  /** Mock clock time when it was triggered. */
  since: Date;
}
export interface SessionLogEntry {
  id: number;
  at: Date;
  text: string;
}
export interface LiveChatLine {
  id: number;
  at: Date;
  author: string;
  staff: boolean;
  system?: boolean;
  text: string;
}

interface LockdownState {
  active: LiveLockdown | null;
  lifted: { targetName: string; at: Date } | null;
  log: SessionLogEntry[];
  chat: LiveChatLine[];
  trigger: (lockdown: LiveLockdown) => void;
  lift: (at: Date) => void;
  addLog: (at: Date, text: string) => void;
  addChat: (line: Omit<LiveChatLine, 'id'>) => void;
}

let nextId = 1;
const id = (): number => {
  nextId += 1;
  return nextId;
};

export const useLockdownStore = create<LockdownState>((set) => ({
  active: null,
  lifted: null,
  log: [],
  chat: [],
  trigger: (lockdown) => set({ active: lockdown, lifted: null, chat: [] }),
  lift: (at) =>
    set((s) => (s.active ? { active: null, lifted: { targetName: s.active.targetName, at } } : s)),
  addLog: (at, text) => set((s) => ({ log: [...s.log, { id: id(), at, text }] })),
  addChat: (line) => set((s) => ({ chat: [...s.chat, { ...line, id: id() }] })),
}));
