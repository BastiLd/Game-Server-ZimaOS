// What the preview remembers about players until the page is reloaded (PLAN 9.15):
// added notes, watchlist switches and which addresses were unmasked.
import { create } from 'zustand';
import { PLAYERS } from '@/config/brand';
import type { DossierNote, NoteKind } from '@/data/types';
import { liveNow } from '@/os/clock';

interface PlayersState {
  notes: Record<string, DossierNote[]>;
  watch: Record<string, boolean>;
  ipShown: Record<string, boolean>;
  /** (Opus 5.6) Warnings, mutes and bans are notes of their own kind. */
  addNote: (uuid: string, text: string, kind?: NoteKind) => void;
  setWatch: (uuid: string, on: boolean) => void;
  showIp: (uuid: string) => void;
}

let counter = 0;

export const usePlayersStore = create<PlayersState>((set) => ({
  notes: {},
  watch: {},
  ipShown: {},
  addNote: (uuid, text, kind = 'note') => {
    counter += 1;
    const note: DossierNote = {
      id: `local-${counter}`,
      kind,
      at: liveNow(),
      author: PLAYERS.admin,
      text,
    };
    set((state) => ({ notes: { ...state.notes, [uuid]: [...(state.notes[uuid] ?? []), note] } }));
  },
  setWatch: (uuid, on) => set((state) => ({ watch: { ...state.watch, [uuid]: on } })),
  showIp: (uuid) => set((state) => ({ ipShown: { ...state.ipShown, [uuid]: true } })),
}));
