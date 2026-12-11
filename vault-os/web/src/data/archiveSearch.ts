// Search of the archive toolbar (PLAN 9.8), shared by the mock provider and the window.
import type { ArchiveFile } from './types';

/** A file number, a part of it, a word of the title or the number of an item DNA. */
export function matchArchive(files: readonly ArchiveFile[], query: string): ArchiveFile[] {
  const needle = query
    .trim()
    .replace(/^#?(DNA-)?/i, '')
    .toLowerCase();
  if (!needle) return [];
  return files.filter(
    (file) => file.id.toLowerCase().includes(needle) || file.title.toLowerCase().includes(needle),
  );
}
