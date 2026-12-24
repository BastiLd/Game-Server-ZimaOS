// (Opus 5.6) What was changed in the files of the example server: saved texts and NBT values,
// new names and deleted entries. The provider keeps handing out the original files; this layer
// lies on top of them until the page is reloaded. A path always stays the original one, also
// after renaming, so that open editors keep their file.
import { create } from 'zustand';
import type { FileNode, NbtNode } from '@/data/types';
import { liveNow } from '@/os/clock';

interface FilesState {
  texts: Readonly<Record<string, string>>;
  /** Path of the file, then id of the tag. */
  nbt: Readonly<Record<string, Readonly<Record<string, string>>>>;
  names: Readonly<Record<string, string>>;
  deleted: Readonly<Record<string, true>>;
  touched: Readonly<Record<string, number>>;
  saveText: (path: string, text: string) => void;
  saveNbt: (path: string, values: Readonly<Record<string, string>>) => void;
  rename: (path: string, name: string) => void;
  remove: (path: string) => void;
  restore: (path: string) => void;
  /** Back to the original files (a backup was restored). */
  reset: () => void;
}

const without = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const next = { ...record };
  delete next[key];
  return next;
};
const EMPTY = { texts: {}, nbt: {}, names: {}, deleted: {}, touched: {} } as const;

export const useFilesStore = create<FilesState>((set) => ({
  ...EMPTY,
  saveText: (path, text) =>
    set((s) => ({ texts: { ...s.texts, [path]: text }, touched: { ...s.touched, [path]: liveNow() } })),
  saveNbt: (path, values) =>
    set((s) => ({
      nbt: { ...s.nbt, [path]: { ...s.nbt[path], ...values } },
      touched: { ...s.touched, [path]: liveNow() },
    })),
  rename: (path, name) => set((s) => ({ names: { ...s.names, [path]: name } })),
  remove: (path) => set((s) => ({ deleted: { ...s.deleted, [path]: true } })),
  restore: (path) => set((s) => ({ deleted: without(s.deleted, path) })),
  reset: () => set({ ...EMPTY }),
}));

type Changes = Pick<FilesState, 'texts' | 'names' | 'deleted' | 'touched'>;

/** The tree as it looks with the changes: deleted entries are gone, names and sizes are new. */
export function changedTree(node: FileNode, changes: Changes): FileNode {
  const text = changes.texts[node.path];
  return {
    ...node,
    name: changes.names[node.path] ?? node.name,
    sizeBytes: text === undefined ? node.sizeBytes : new TextEncoder().encode(text).length,
    modifiedAt: changes.touched[node.path] ?? node.modifiedAt,
    children: node.children
      ?.filter((child) => !changes.deleted[child.path])
      .map((child) => changedTree(child, changes)),
  };
}

/** The tags of a file with the saved values. */
export function changedNbt(node: NbtNode, values: Readonly<Record<string, string>> | undefined): NbtNode {
  if (!values) return node;
  return {
    ...node,
    value: values[node.id] ?? node.value,
    children: node.children?.map((child) => changedNbt(child, values)),
  };
}

/** The path as the user sees it: every part with its current name. */
export function shownPath(path: string, names: Readonly<Record<string, string>>): string {
  const parts = path.split('/');
  return parts.map((part, i) => names[parts.slice(0, i + 1).join('/')] ?? part).join('/');
}

export type NameProblem = 'empty' | 'characters' | 'taken';
/** Why a new name cannot be used, or null. */
export function nameProblem(name: string, siblings: readonly FileNode[], own: string): NameProblem | null {
  const value = name.trim();
  if (!value || value === '.' || value === '..') return 'empty';
  if (/[\\/:*?"<>|]/.test(value)) return 'characters';
  return siblings.some((node) => node.path !== own && node.name.toLowerCase() === value.toLowerCase())
    ? 'taken'
    : null;
}

/** SNBT, the text form of Minecraft for NBT, with one tag per line. */
export function toSnbt(node: NbtNode, depth = 0): string {
  const pad = '  '.repeat(depth);
  const inner = '  '.repeat(depth + 1);
  const value = node.value ?? '';
  const children = node.children ?? [];
  const key = (name: string): string => (/^[A-Za-z0-9._+-]+$/.test(name) ? name : JSON.stringify(name));
  switch (node.type) {
    case 'compound':
      return children.length
        ? `{\n${children.map((c) => `${inner}${key(c.name)}: ${toSnbt(c, depth + 1)}`).join(',\n')}\n${pad}}`
        : '{}';
    case 'list':
      return children.length
        ? `[\n${children.map((c) => `${inner}${toSnbt(c, depth + 1)}`).join(',\n')}\n${pad}]`
        : '[]';
    case 'string':
      return JSON.stringify(value);
    case 'byte':
      return `${value}b`;
    case 'short':
      return `${value}s`;
    case 'long':
      return `${value}L`;
    case 'float':
      return `${value}f`;
    case 'double':
      return `${value}d`;
    default:
      return value;
  }
}
