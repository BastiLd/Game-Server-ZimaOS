// (Opus 5.5) Session state of the small windows of PLAN 9.23: the trash, the notepad text, the
// desktop widget and the crash screen. (Opus 5.6) Only the saved notepad survives a reload.
import { create } from 'zustand';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { CASE_DAY_START, DAY_MS } from '@/data/time';
import { useFilesStore } from './files';

export interface TrashItem {
  id: string;
  name: string;
  sizeBytes: number;
  deletedAt: number;
  from: string;
  /** (Opus 5.6) Path of a file of the server that was deleted in SERVER_PANEL. */
  serverPath?: string;
}

/** The three deleted files of PLAN 9.23, deleted in the week before the case. */
export const TRASH_ITEMS: readonly TrashItem[] = [
  {
    id: 'alte_notizen.txt',
    name: 'alte_notizen.txt',
    sizeBytes: 3_412,
    deletedAt: CASE_DAY_START - 5 * DAY_MS + 9.5 * 3_600_000,
    from: 'C:\\VAULT\\NOTIZEN',
  },
  {
    id: 'entwurf_regeln.doc',
    name: 'entwurf_regeln.doc',
    sizeBytes: 48_640,
    deletedAt: CASE_DAY_START - 3 * DAY_MS + 16.25 * 3_600_000,
    from: 'C:\\VAULT\\DOKUMENTE',
  },
  {
    id: 'test_lockdown.log',
    name: 'test_lockdown.log',
    sizeBytes: 12_877,
    deletedAt: CASE_DAY_START - DAY_MS + 22.75 * 3_600_000,
    from: 'C:\\VAULT\\LOGS',
  },
];

/** (Opus 5.6) Look of the notepad; saved together with its text. */
export interface NotepadFormat {
  wrap: boolean;
  font: 'system' | 'mono' | 'serif';
  size: 12 | 14 | 18 | 24;
}
const NOTEPAD_KEY = 'vaultos.notepad';
const NOTEPAD_FORMAT: NotepadFormat = { wrap: true, font: 'mono', size: 14 };

interface SystemState {
  trash: readonly TrashItem[];
  notepad: string;
  /** The text as it was saved last, or null when it never was. */
  notepadSaved: string | null;
  notepadFormat: NotepadFormat;
  widget: boolean;
  /** Blue screen (PLAN 9.23): shown above everything until a key restarts the system. */
  crashed: boolean;
  /** The screensaver is running (started by idle time or, in development, by `__vault`). */
  saver: boolean;
  emptyTrash: () => void;
  addTrash: (item: TrashItem) => void;
  /** Takes an element out of the trash; `restore` puts a file of the server back. */
  takeTrash: (id: string, restore: boolean) => void;
  setNotepad: (text: string) => void;
  setNotepadFormat: (format: Partial<NotepadFormat>) => void;
  /** Keeps the text in this browser. False when the browser refuses. */
  saveNotepad: () => boolean;
  hydrateNotepad: () => void;
  toggleWidget: () => void;
  crash: () => void;
  recover: () => void;
  setSaver: (on: boolean) => void;
}

export const useSystemStore = create<SystemState>((set, get) => ({
  trash: LIVE ? [] : TRASH_ITEMS,
  notepad: LIVE ? '' : de.notepad.start,
  notepadSaved: null,
  notepadFormat: NOTEPAD_FORMAT,
  widget: false,
  crashed: false,
  saver: false,
  emptyTrash: () => set({ trash: [] }),
  addTrash: (item) => set((s) => ({ trash: [item, ...s.trash.filter((other) => other.id !== item.id)] })),
  takeTrash: (id, restore) => {
    const item = get().trash.find((other) => other.id === id);
    if (!item) return;
    if (restore && item.serverPath !== undefined) useFilesStore.getState().restore(item.serverPath);
    set((s) => ({ trash: s.trash.filter((other) => other.id !== id) }));
  },
  setNotepad: (notepad) => set({ notepad }),
  setNotepadFormat: (format) => set((s) => ({ notepadFormat: { ...s.notepadFormat, ...format } })),
  saveNotepad: () => {
    const { notepad, notepadFormat } = get();
    try {
      window.localStorage.setItem(NOTEPAD_KEY, JSON.stringify({ text: notepad, ...notepadFormat }));
    } catch {
      return false;
    }
    set({ notepadSaved: notepad });
    return true;
  },
  hydrateNotepad: () => {
    try {
      const raw = window.localStorage.getItem(NOTEPAD_KEY);
      const data = raw ? (JSON.parse(raw) as Partial<NotepadFormat> & { text?: unknown }) : null;
      if (!data || typeof data.text !== 'string') return;
      set({
        notepad: data.text,
        notepadSaved: data.text,
        notepadFormat: {
          wrap: data.wrap !== false,
          font: data.font === 'system' || data.font === 'serif' ? data.font : 'mono',
          size: data.size === 12 || data.size === 18 || data.size === 24 ? data.size : 14,
        },
      });
    } catch {
      /* blocked or broken storage: the notepad starts with its first text */
    }
  },
  toggleWidget: () => set((s) => ({ widget: !s.widget })),
  crash: () => set({ crashed: true }),
  recover: () => set({ crashed: false }),
  setSaver: (saver) => set({ saver }),
}));

/** The trash shows its empty symbol once it was emptied (PLAN 9.23). */
export const useAppIcon = <T extends string>(appId: string, icon: T): T | 'trashEmpty' => {
  const empty = useSystemStore((state) => state.trash.length === 0);
  return appId === 'trash' && empty ? 'trashEmpty' : icon;
};
