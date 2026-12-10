// The cabinet of PLAN 10.2 and the page plans of PLAN 10.5.
import { describe, expect, it } from 'vitest';
import { CASE_IDS } from '@/config/brand';
import { ARCHIVE_FILES, archiveFile, DRAWER_IDS, searchArchive } from './archive';

const types = (id: string): string[] => archiveFile(id)?.pages.map((page) => page.type) ?? [];

describe('archive', () => {
  it('holds 37 folders: 10, 14, 8 and 5 per drawer', () => {
    expect(ARCHIVE_FILES).toHaveLength(37);
    expect(DRAWER_IDS.map((drawer) => ARCHIVE_FILES.filter((file) => file.drawer === drawer).length)).toEqual(
      [10, 14, 8, 5],
    );
  });

  it('has unique numbers and titles', () => {
    expect(new Set(ARCHIVE_FILES.map((file) => file.id)).size).toBe(37);
    expect(new Set(ARCHIVE_FILES.map((file) => file.title)).size).toBe(37);
  });

  it('sorts drawer 2026 behind its two dividers', () => {
    const drawer = ARCHIVE_FILES.filter((file) => file.drawer === '2026');
    expect(drawer.map((file) => file.id)).toEqual([
      '2026-ITM-80512',
      '2026-ITM-81644',
      '2026-ITM-84930',
      '2026-ITM-86217',
      '2026-ITM-88492',
      '2026-ITM-89105',
      '2026-ITM-90337',
      '2026-LOG-0388',
      '2026-LOG-0401',
      '2026-LOG-0412',
      '2026-LOG-0419',
      '2026-CHT-0077',
      '2026-CHT-0081',
      '2026-CHT-0090',
    ]);
    expect(drawer.slice(0, 7).every((file) => file.group === 'ITEM-DNA')).toBe(true);
    expect(drawer.slice(7).every((file) => file.group === 'LOG & CHAT')).toBe(true);
  });

  it('writes out the four main files like PLAN 10.5', () => {
    expect(types(CASE_IDS.item)).toEqual([
      'cover',
      'dnaTrail',
      'coords',
      'scene',
      'radar',
      'protocol',
      'chat',
      'scene',
      'cover',
    ]);
    expect(types(CASE_IDS.incident)).toEqual(['cover', 'scene', 'coords', 'radar', 'chat', 'cover']);
    expect(types(CASE_IDS.lockdown)).toEqual(['cover', 'scene', 'protocol', 'chat', 'protocol', 'cover']);
    expect(types(CASE_IDS.person)).toEqual(['cover', 'person', 'coords', 'cover']);
    expect(ARCHIVE_FILES.filter((file) => file.main).map((file) => file.id)).toHaveLength(4);
  });

  it('gives every other file 3 to 6 pages that start with a cover', () => {
    for (const file of ARCHIVE_FILES.filter((entry) => !entry.main)) {
      expect(file.pages.length, file.id).toBeGreaterThanOrEqual(3);
      expect(file.pages.length, file.id).toBeLessThanOrEqual(6);
      expect(file.pages[0]?.type, file.id).toBe('cover');
    }
  });

  it('carries the binding values of the case on the pages', () => {
    const item = archiveFile(CASE_IDS.item);
    const trail = item?.pages[1];
    expect(trail?.type === 'dnaTrail' && trail.data.nodes.map((node) => node.time)).toEqual([
      '00:25:00.118',
      '00:28:10.502',
      '00:30:12.337',
      '00:33:40.412',
      '00:33:42.540',
      '00:38:40.200',
    ]);
    const trap = item?.pages[5];
    expect(trap?.type === 'protocol' && trap.data.duration).toBe('4,604 s');
    expect(trap?.type === 'protocol' && trap.data.nodes.map((node) => node.time)).toEqual([
      '00:33:11.300',
      '00:33:12.100',
      '00:33:14.200',
      '00:33:15.904',
    ]);
    const lock = archiveFile(CASE_IDS.lockdown)?.pages[2];
    expect(lock?.type === 'protocol' && lock.data.nodes.map((node) => node.time)).toEqual([
      '00:36:02',
      '00:36:07',
      '00:36:10.000',
      '00:36:40.000',
    ]);
    const combat = archiveFile(CASE_IDS.lockdown)?.pages[4];
    expect(combat?.type === 'protocol' && combat.data.nodes.map((node) => node.time)).toEqual([
      '00:41:55.320',
      '00:44:03.118',
    ]);
  });

  it('finds the main file by the item number', () => {
    expect(searchArchive('88492').map((file) => file.id)).toEqual([CASE_IDS.item]);
    expect(searchArchive('#DNA-88492').map((file) => file.id)).toEqual([CASE_IDS.item]);
    expect(searchArchive('gibt es nicht')).toEqual([]);
  });

  it('marks only the three files with a replay', () => {
    expect(
      ARCHIVE_FILES.filter((file) => file.hasReplay)
        .map((file) => file.id)
        .sort(),
    ).toEqual([CASE_IDS.item, CASE_IDS.incident, CASE_IDS.lockdown].sort());
  });
});
