// Values of EINSTELLUNGEN.exe (PLAN 9.20): what is saved, what is being edited and the
// rights matrix. Nothing is written anywhere; the values hold for the session.
import { create } from 'zustand';
import {
  DEFAULT_ASSIGNMENTS,
  DEFAULT_MATRIX,
  DEFAULT_VALUES,
  RIGHTS,
  SETTINGS,
  cellKey,
  outOfRange,
  type RoleId,
  type SettingsPage,
} from '@/data/settings/schema';
import { sameValue, type ConfigValue } from '@/data/settings/yaml';

type Values = Readonly<Record<string, ConfigValue>>;
type Matrix = Readonly<Record<string, boolean>>;
type Assignments = Readonly<Record<string, RoleId>>;

interface SettingsState {
  saved: Values;
  draft: Values;
  savedMatrix: Matrix;
  draftMatrix: Matrix;
  savedAssignments: Assignments;
  draftAssignments: Assignments;
  /** Counts saves, so the bar can show "Gespeichert" until the next change. */
  savedAt: number;
  justSaved: boolean;
  setValue: (key: string, value: ConfigValue) => void;
  toggleCell: (right: string, role: RoleId) => void;
  setAssignment: (name: string, role: RoleId) => void;
  discard: () => void;
  /** Resets one page (a settings page or the roles) to the defaults of config.yml. */
  defaults: (page: SettingsPage | 'roles') => void;
  commit: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  saved: DEFAULT_VALUES,
  draft: DEFAULT_VALUES,
  savedMatrix: DEFAULT_MATRIX,
  draftMatrix: DEFAULT_MATRIX,
  savedAssignments: DEFAULT_ASSIGNMENTS,
  draftAssignments: DEFAULT_ASSIGNMENTS,
  savedAt: 0,
  justSaved: false,
  setValue: (key, value) => set((state) => ({ draft: { ...state.draft, [key]: value }, justSaved: false })),
  toggleCell: (right, role) =>
    set((state) => {
      const key = cellKey(right, role);
      return { draftMatrix: { ...state.draftMatrix, [key]: !state.draftMatrix[key] }, justSaved: false };
    }),
  setAssignment: (name, role) =>
    set((state) => ({ draftAssignments: { ...state.draftAssignments, [name]: role }, justSaved: false })),
  discard: () =>
    set((state) => ({
      draft: state.saved,
      draftMatrix: state.savedMatrix,
      draftAssignments: state.savedAssignments,
      justSaved: false,
    })),
  defaults: (page) =>
    set((state) => {
      if (page === 'roles')
        return { draftMatrix: DEFAULT_MATRIX, draftAssignments: DEFAULT_ASSIGNMENTS, justSaved: false };
      const draft = { ...state.draft };
      for (const def of SETTINGS)
        if (def.page === page) draft[def.key] = DEFAULT_VALUES[def.key] ?? def.value;
      return { draft, justSaved: false };
    }),
  commit: () =>
    set((state) => ({
      saved: state.draft,
      savedMatrix: state.draftMatrix,
      savedAssignments: state.draftAssignments,
      savedAt: state.savedAt + 1,
      justSaved: true,
    })),
}));

export interface PendingChanges {
  /** Keys of changed settings. */
  keys: string[];
  /** Changed cells of the matrix as "right@role". */
  cells: string[];
  /** Names whose role changed. */
  names: string[];
  count: number;
  /** Keys whose value lies outside its range. */
  invalid: string[];
  /** Pages that have changes. */
  pages: Set<SettingsPage | 'roles'>;
  /** Changed rights of warning level "hoch". */
  highRights: string[];
}

export function pendingChanges(
  state: Pick<
    SettingsState,
    'saved' | 'draft' | 'savedMatrix' | 'draftMatrix' | 'savedAssignments' | 'draftAssignments'
  >,
): PendingChanges {
  const keys = SETTINGS.filter((def) => !sameValue(state.draft[def.key], state.saved[def.key])).map(
    (def) => def.key,
  );
  const cells = Object.keys(state.draftMatrix).filter(
    (key) => state.draftMatrix[key] !== state.savedMatrix[key],
  );
  const names = Object.keys(state.draftAssignments).filter(
    (name) => state.draftAssignments[name] !== state.savedAssignments[name],
  );
  const invalid = SETTINGS.filter((def) => {
    const value = state.draft[def.key];
    return value !== undefined && outOfRange(def, value);
  }).map((def) => def.key);
  const pages = new Set<SettingsPage | 'roles'>();
  for (const def of SETTINGS) if (keys.includes(def.key)) pages.add(def.page);
  if (cells.length || names.length) pages.add('roles');
  const highRights = RIGHTS.filter(
    (right) => right.high && cells.some((cell) => cell.startsWith(`${right.key}@`)),
  ).map((right) => right.key);
  return { keys, cells, names, count: keys.length + cells.length + names.length, invalid, pages, highRights };
}
