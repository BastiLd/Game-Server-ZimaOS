// (Opus 5.5) Session state of the small windows of PLAN 9.23: the trash, the notepad text, the
// desktop widget and the crash screen. Nothing here survives a reload.
import { create } from 'zustand';
import { de } from '@/i18n/de';
import { CASE_DAY_START, DAY_MS } from '@/data/time';

export interface TrashItem {
  name: string;
  sizeBytes: number;
  deletedAt: number;
  from: string;
}

/** The three deleted files of PLAN 9.23, deleted in the week before the case. */
export const TRASH_ITEMS: readonly TrashItem[] = [
  {
    name: 'alte_notizen.txt',
    sizeBytes: 3_412,
    deletedAt: CASE_DAY_START - 5 * DAY_MS + 9.5 * 3_600_000,
    from: 'C:\\VAULT\\NOTIZEN',
  },
  {
    name: 'entwurf_regeln.doc',
    sizeBytes: 48_640,
    deletedAt: CASE_DAY_START - 3 * DAY_MS + 16.25 * 3_600_000,
    from: 'C:\\VAULT\\DOKUMENTE',
  },
  {
    name: 'test_lockdown.log',
    sizeBytes: 12_877,
    deletedAt: CASE_DAY_START - DAY_MS + 22.75 * 3_600_000,
    from: 'C:\\VAULT\\LOGS',
  },
];

interface SystemState {
  trash: readonly TrashItem[];
  notepad: string;
  widget: boolean;
  /** Blue screen (PLAN 9.23): shown above everything until a key restarts the system. */
  crashed: boolean;
  /** The screensaver is running (started by idle time or, in development, by `__vault`). */
  saver: boolean;
  emptyTrash: () => void;
  setNotepad: (text: string) => void;
  toggleWidget: () => void;
  crash: () => void;
  recover: () => void;
  setSaver: (on: boolean) => void;
}

export const useSystemStore = create<SystemState>((set) => ({
  trash: TRASH_ITEMS,
  notepad: de.notepad.start,
  widget: false,
  crashed: false,
  saver: false,
  emptyTrash: () => set({ trash: [] }),
  setNotepad: (notepad) => set({ notepad }),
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
