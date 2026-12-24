// (Opus 5.6) The rules behind the functions that became real in round 1.5.0.
import { beforeEach, describe, expect, it } from 'vitest';
import type { FileNode, NbtNode } from '@/data/types';
import { completeCommand } from './commands';
import { changedNbt, changedTree, nameProblem, shownPath, toSnbt, useFilesStore } from './files';
import { clearInventory, giveItem, removeItem, useInventoryStore } from './inventory';
import { dueSchedules, scheduleRows, type ScheduleRow } from './jobs';
import { validAddress } from './security';

const file = (path: string, children?: FileNode[]): FileNode => ({
  name: path.split('/').pop() ?? path,
  path,
  kind: children ? 'dir' : 'text',
  sizeBytes: 5,
  modifiedAt: 0,
  mode: 'rw-r--r--',
  ...(children ? { children } : {}),
});

describe('changed files', () => {
  beforeEach(() => useFilesStore.getState().reset());

  it('shows new names and sizes and leaves deleted entries out', () => {
    const tree = file('', [file('a', [file('a/x.txt')]), file('b.txt')]);
    const store = useFilesStore.getState();
    store.rename('a', 'neu');
    store.saveText('a/x.txt', 'Grüße');
    store.remove('b.txt');
    const shown = changedTree(tree, useFilesStore.getState());
    expect(shown.children?.map((child) => child.name)).toEqual(['neu']);
    expect(shown.children?.[0]?.children?.[0]?.sizeBytes).toBe(7);
    expect(shownPath('a/x.txt', useFilesStore.getState().names)).toBe('neu/x.txt');
    store.restore('b.txt');
    expect(changedTree(tree, useFilesStore.getState()).children).toHaveLength(2);
  });

  it('refuses names that Windows or a neighbour does not allow', () => {
    const siblings = [file('ops.json'), file('b.txt')];
    expect(nameProblem(' ', siblings, 'b.txt')).toBe('empty');
    expect(nameProblem('..', siblings, 'b.txt')).toBe('empty');
    expect(nameProblem('a/b', siblings, 'b.txt')).toBe('characters');
    expect(nameProblem('OPS.json', siblings, 'b.txt')).toBe('taken');
    expect(nameProblem('B.txt', siblings, 'b.txt')).toBeNull();
  });

  it('writes saved NBT values as SNBT', () => {
    const tag = (id: string, type: NbtNode['type'], value?: string, children?: NbtNode[]): NbtNode => ({
      id,
      name: id,
      type,
      ...(value === undefined ? {} : { value }),
      ...(children ? { children } : {}),
    });
    const root = tag('root', 'compound', undefined, [
      tag('Health', 'float', '20'),
      tag('minecraft:name', 'string', 'a "b"'),
      tag('Pos', 'list', undefined, [tag('0', 'double', '1.5')]),
      tag('leer', 'compound', undefined, []),
    ]);
    expect(toSnbt(changedNbt(root, { Health: '3' }))).toBe(
      '{\n  Health: 3f,\n  "minecraft:name": "a \\"b\\"",\n  Pos: [\n    1.5d\n  ],\n  leer: {}\n}',
    );
  });
});

describe('schedules', () => {
  const row = (time: string, days: ScheduleRow['days'], enabled = true): ScheduleRow => ({
    id: `${time}-${days}`,
    task: 'command',
    time,
    days,
    enabled,
  });
  // 07.12.2026 is a Monday.
  const at = (hours: number, minutes: number, seconds = 0, day = 7): number =>
    new Date(2026, 11, day, hours, minutes, seconds).getTime();

  it('runs once, in the tick that reaches the time', () => {
    const rows = [row('19:21', 'daily')];
    expect(dueSchedules(rows, at(19, 20, 58), at(19, 20, 59))).toHaveLength(0);
    expect(dueSchedules(rows, at(19, 20, 59), at(19, 21, 0))).toHaveLength(1);
    expect(dueSchedules(rows, at(19, 21, 0), at(19, 21, 1))).toHaveLength(0);
  });
  it('knows the days, midnight and switched off rows', () => {
    const rows = [
      row('00:00', 'weekdays'),
      row('00:00', 'weekend'),
      row('00:00', 'sunday'),
      row('00:00', 'daily', false),
    ];
    const due = (day: number) =>
      dueSchedules(rows, at(23, 59, 59, day - 1), at(0, 0, 1, day)).map((entry) => entry.days);
    expect(due(8)).toEqual(['weekdays']);
    expect(due(12)).toEqual(['weekend']);
    expect(due(13)).toEqual(['weekend', 'sunday']);
  });
  it('lays the switches over the rows of the server', () => {
    const fixed = [{ id: 'backup' as const, time: '03:00', enabled: true }];
    expect(scheduleRows(fixed, { switched: { backup: false }, added: [] })[0]?.enabled).toBe(false);
  });
});

describe('console completion', () => {
  const names = ['SpielerX', 'LavaLisa'];
  it('offers commands, players and fixed words', () => {
    expect(completeCommand('ki', names)).toEqual(['kick']);
    expect(completeCommand('/kick l', names)).toEqual(['kick LavaLisa']);
    expect(completeCommand('weather r', names)).toEqual(['weather rain']);
    expect(completeCommand('time set n', names)).toEqual(['time set noon', 'time set night']);
    expect(completeCommand('whitelist add S', names)).toEqual(['whitelist add SpielerX']);
    expect(completeCommand('whitelist list ', names)).toEqual([]);
    expect(completeCommand('gamemode creative S', names)).toEqual(['gamemode creative SpielerX']);
  });
  it('offers nothing for free text and unknown commands', () => {
    expect(completeCommand('say Ha', names)).toEqual([]);
    expect(completeCommand('gibtsnicht S', names)).toEqual([]);
  });
});

describe('allowed addresses', () => {
  it.each(['192.168.68.10', '10.0.0.0/8', '::1', 'fe80::1/64', '2001:db8:0:0:0:0:0:1'])('takes %s', (text) =>
    expect(validAddress(text)).toBe(true),
  );
  it.each([
    '',
    '300.1.1.1',
    '1.2.3',
    '1.2.3.4/33',
    '1.2.3.4/8/8',
    '1::2::3',
    'fe80::1/129',
    'name.de',
    '1:2:3',
  ])('refuses "%s"', (text) => expect(validAddress(text)).toBe(false));
});

describe('live inventory', () => {
  const uuid = 'test';
  const slots = () => useInventoryStore.getState().edits[uuid];
  beforeEach(() =>
    useInventoryStore.setState({
      edits: {
        [uuid]: {
          hotbar: [{ type: 'torch', name: 'Fackel', count: 60 }, null],
          main: [null],
          armor: [null, null, null, null],
          offhand: { type: 'shield', name: 'Schild', count: 1 },
          ender: [{ type: 'dirt', name: 'Erde', count: 1 }],
        },
      },
    }),
  );
  it('fills stacks first and says how much fits', async () => {
    expect(await giveItem(uuid, 'torch', 10)).toBe(10);
    expect(slots()?.hotbar.map((item) => item?.count)).toEqual([64, 6]);
    expect(await giveItem(uuid, 'torch', 200)).toBe(122);
  });
  it('removes one slot and empties all but the ender chest', async () => {
    await removeItem(uuid, 'offhand', 0);
    expect(slots()?.offhand).toBeNull();
    await clearInventory(uuid);
    expect(slots()?.hotbar).toEqual([null, null]);
    expect(slots()?.ender[0]?.type).toBe('dirt');
  });
});
