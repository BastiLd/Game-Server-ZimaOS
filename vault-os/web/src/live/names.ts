// Names and faces for what a real server reports. (Opus 5.6)
import { ITEM_NAMES } from '@/data/items';
import type { SkinSpec } from '@/data/types';
import { live as t } from '@/i18n/p13/live';
import { germanName } from './german';
import type { LogRow } from './types';

/** "Eichenstamm" for "oak_log[axis=y]"; without a German name "Warped Fence" for "warped_fence". */
export function blockName(key: string | null): string {
  if (!key) return '';
  const plain = key.replace(/^minecraft:/, '').replace(/\[.*$/, '');
  return (
    ITEM_NAMES[plain] ??
    germanName(plain) ??
    plain
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  );
}

/** Name of the dimension of a world that has its usual name, else the name of its folder. */
export const worldName = (world: string | null | undefined): string =>
  world ? (t.worlds[world] ?? world) : '–';

const PALETTE = {
  skin: ['#f0c8a0', '#d9a574', '#b07b4f', '#8a5a3b', '#e8b98e'],
  hair: ['#2b1d14', '#5a3a1e', '#a8743a', '#d8b45a', '#3a3a40', '#8f2f22'],
  eyes: ['#2f5fa8', '#3a7a3a', '#5a3a1e', '#444a55'],
  cloth: ['#3f6fb0', '#b0423f', '#4f8f4a', '#8a5ab0', '#c08a2f', '#3f8f8f', '#5f5f6a'],
  shapes: ['hair', 'hood', 'cap', 'band', 'hair', 'bald'],
} as const;

/**
 * A face drawn from the id of a player: always the same for the same person. Real skins would
 * have to come from a server of Mojang, and this page never asks anybody but the plugin.
 */
export function faceOf(uuid: string): SkinSpec {
  let seed = 0x811c9dc5;
  for (const char of uuid) seed = Math.imul(seed ^ char.charCodeAt(0), 0x01000193) >>> 0;
  const pick = <T>(list: readonly T[], salt: number): T =>
    list[(Math.imul(seed ^ (salt * 0x9e3779b9), 0x85ebca6b) >>> 12) % list.length] as T;
  return {
    skin: pick(PALETTE.skin, 1),
    hair: pick(PALETTE.hair, 2),
    eyes: pick(PALETTE.eyes, 3),
    headwear: pick(PALETTE.shapes, 4),
    headwearColor: pick(PALETTE.cloth, 5),
    torso: pick(PALETTE.cloth, 6),
    torsoAccent: pick(PALETTE.cloth, 7),
    legs: pick(PALETTE.cloth, 8),
    shoes: pick(PALETTE.hair, 9),
    description: '',
  };
}

const order = new Map<string, number>();
/** Gives every player a place in the order they first came, so that two of them rarely share a colour. */
export function rankPlayers(rows: ReadonlyArray<{ uuid: string; firstSeenAt: number }>): void {
  for (const row of [...rows].sort((a, b) => a.firstSeenAt - b.firstSeenAt || a.uuid.localeCompare(b.uuid)))
    if (!order.has(row.uuid)) order.set(row.uuid, order.size);
}
/** Number of the colour of a player: the same in every window. */
export const colourIndex = (uuid: string): number => (order.get(uuid) ?? 0) % MAP_COLOURS.length;
/** Colours on the map; all of them stand out from grass, sand, stone and water with a white rim. */
export const MAP_COLOURS = [
  '#1f3fd0',
  '#d02020',
  '#8a1fb0',
  '#e07800',
  '#007a78',
  '#c81e8c',
  '#5a3a1e',
  '#202020',
  '#6a6a00',
  '#0a84c8',
] as const;

/** What did it when it was not the hand of a player: "TNT", "Feuer". */
export const causeOf = (row: LogRow): string | null =>
  row.source && row.source !== 'player' ? (t.causes[row.source] ?? blockName(row.source)) : null;

/** Who did it: the player, the cause (`tnt`, `fire`) or both. */
export function whoOf(row: LogRow): string {
  const cause = causeOf(row);
  if (row.player) return cause ? `${row.player} (${cause})` : row.player;
  return cause ?? (row.table === 'k' ? t.console : t.unknown);
}

/** What was done, as a sentence without its subject. */
export function deedOf(row: LogRow): string {
  const item = `${row.amount}× ${blockName(row.item)}`;
  switch (`${row.table}${row.action}`) {
    case 'b1':
      if (/^(minecraft:)?(soul_)?fire\b/.test(row.before ?? ''))
        return row.source === 'fire' ? t.deeds.wentOut : t.deeds.putOut;
      if (row.source === 'fire') return t.deeds.burnt(blockName(row.before));
      return t.deeds.broke(blockName(row.before));
    case 'b2':
      return row.before && !/^(air|cave_air|void_air)\b/.test(row.before)
        ? t.deeds.replaced(blockName(row.before), blockName(row.after))
        : t.deeds.placed(blockName(row.after));
    case 'b3':
      return t.deeds.changed(blockName(row.after ?? row.before));
    case 'b4':
      return t.deeds.blew(blockName(row.before));
    case 'c1':
      return t.deeds.opened(blockName(row.before));
    case 'c2':
      return t.deeds.took(item, blockName(row.before));
    case 'c3':
      return t.deeds.put(item, blockName(row.before));
    case 'c4':
      return t.deeds.spilled(item, blockName(row.before));
    case 'e1':
      return t.deeds.killed(row.text ?? blockName(row.before));
    case 'e2':
      return t.deeds.setUp(blockName(row.before));
    case 'e3':
      return t.deeds.destroyed(blockName(row.before));
    case 'e4':
      return t.deeds.tookFrom(blockName(row.item), blockName(row.before));
    case 'e5':
      return t.deeds.gaveTo(blockName(row.item), blockName(row.before));
    case 'e6':
      return t.deeds.turned(blockName(row.item), blockName(row.before));
    case 's1':
      return t.deeds.joined;
    case 's2':
      return t.deeds.left(t.leaving[row.text ?? ''] ?? row.text ?? '');
    default:
      return row.table === 't' ? t.deeds.said(row.text ?? '') : t.deeds.ran(row.text ?? '');
  }
}

/** The picture next to a row of the log. */
export function pictureOf(row: LogRow): string | null {
  const key = row.table === 'b' ? (row.action === 2 ? row.after : row.before) : (row.item ?? row.before);
  if (!key || row.table === 'e' || row.table === 't' || row.table === 'k' || row.table === 's') return null;
  return key.replace(/^minecraft:/, '').replace(/\[.*$/, '');
}
