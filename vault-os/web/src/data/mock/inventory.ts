// Mock inventories (PLAN 9.17): the fixed snapshots of the case plus seeded contents for
// everybody else.
import { BATCH_IDS, ITEM_DNA, PLAYERS } from '@/config/brand';
import { clock } from '../time';
import type { InventoryMoment, InventorySnapshot, InvItem, InvSlot, Player } from '../types';
import { ONLINE_PLAYERS } from './lockdown';
import { MOCK_NOW, PLAYER_LIST, playerByName, SESSIONS } from './players';
import { createRng, type Rng } from './rng';

export const ITEM_NAMES: Readonly<Record<string, string>> = {
  iron_shovel: 'Eisenschaufel',
  stone_shovel: 'Steinschaufel',
  diamond_pickaxe: 'Diamantspitzhacke',
  iron_pickaxe: 'Eisenspitzhacke',
  stone_pickaxe: 'Steinspitzhacke',
  iron_axe: 'Eisenaxt',
  stone_hoe: 'Steinhacke',
  iron_sword: 'Eisenschwert',
  bow: 'Bogen',
  arrow: 'Pfeil',
  iron_ingot: 'Eisenbarren',
  gold_ingot: 'Goldbarren',
  diamond: 'Diamant',
  emerald: 'Smaragd',
  coal: 'Kohle',
  redstone: 'Redstone-Staub',
  ender_pearl: 'Enderperle',
  cobblestone: 'Bruchstein',
  oak_planks: 'Eichenholzbretter',
  dirt: 'Grasblock',
  oak_log: 'Eichenstamm',
  torch: 'Fackel',
  bread: 'Brot',
  apple: 'Apfel',
  cooked_beef: 'Steak',
  water_bucket: 'Wassereimer',
  iron_helmet: 'Eisenhelm',
  iron_chestplate: 'Eisenbrustplatte',
  iron_leggings: 'Eisenbeinschutz',
  iron_boots: 'Eisenstiefel',
  leather_boots: 'Lederstiefel',
};

const DURABILITY: Readonly<Record<string, number>> = {
  iron_shovel: 250,
  stone_shovel: 131,
  diamond_pickaxe: 1561,
  iron_pickaxe: 250,
  stone_pickaxe: 131,
  iron_axe: 250,
  stone_hoe: 131,
  iron_sword: 250,
  bow: 384,
  iron_helmet: 165,
  iron_chestplate: 240,
  iron_leggings: 225,
  iron_boots: 195,
  leather_boots: 65,
};
const STACKABLE = new Set([
  'arrow',
  'iron_ingot',
  'gold_ingot',
  'diamond',
  'emerald',
  'coal',
  'redstone',
  'ender_pearl',
  'cobblestone',
  'oak_planks',
  'dirt',
  'oak_log',
  'torch',
  'bread',
  'apple',
  'cooked_beef',
]);

const item = (type: string, count = 1, extra: Partial<InvItem> = {}): InvItem => ({
  type,
  name: ITEM_NAMES[type] ?? type,
  count,
  ...extra,
});
const used = (type: string, left: number, extra: Partial<InvItem> = {}): InvItem =>
  item(type, 1, { durability: [left, DURABILITY[type] ?? left], ...extra });
const slots = (length: number, entries: Record<number, InvItem>): InvSlot[] =>
  Array.from({ length }, (_, i) => entries[i + 1] ?? null);

/** The stolen shovel (PLAN 5): #DNA-88492, Effizienz II, first seen 00:25:00.118 with SpielerA. */
export const SHOVEL: InvItem = used('iron_shovel', 241, {
  dnaId: ITEM_DNA,
  enchantments: ['Effizienz II'],
  firstSeen: { at: clock('00:25:00.118'), by: PLAYERS.owner },
});
const PICKAXE: InvItem = used('diamond_pickaxe', 1349, {
  dnaId: '#DNA-60417',
  enchantments: ['Effizienz III', 'Haltbarkeit II'],
  firstSeen: { at: clock('00:14:02.640') - 9 * 86400000, by: PLAYERS.suspect },
});
const ingots = (count: number): InvItem => item('iron_ingot', count, { batchId: BATCH_IDS.parent });
const ARMOR_X = [used('iron_helmet', 131), used('iron_chestplate', 203), null, used('leather_boots', 41)];

const suspect = playerByName(PLAYERS.suspect);
const accomplice = playerByName(PLAYERS.accomplice);

const X_ENDER = slots(27, { 1: item('diamond', 3), 2: item('emerald', 9), 5: item('gold_ingot', 6) });

const moment = (
  id: string,
  player: Player,
  kind: InventoryMoment['kind'],
  at: number,
  note?: string,
): InventoryMoment => ({ id, playerUuid: player.uuid, playerName: player.name, kind, at, note });

const xJoin = SESSIONS.find((s) => s.playerUuid === suspect.uuid && s.leftAt === null);

/** Moments offered for SpielerX (PLAN 9.17). The last one shows the inventory of SpielerY. */
const X_MOMENTS: InventoryMoment[] = [
  moment('live', suspect, 'live', MOCK_NOW),
  moment('join', suspect, 'join', xJoin?.joinedAt ?? clock('17:20:30')),
  moment('taken', suspect, 'event', clock('00:30:12.337'), 'nach Entnahme'),
  moment('picked', accomplice, 'event', clock('00:33:42.540'), 'nach Aufheben'),
];

const FIXED: Record<string, InventorySnapshot> = {
  [`${suspect.uuid}:live`]: {
    moment: X_MOMENTS[0] as InventoryMoment,
    hotbar: slots(9, {
      1: PICKAXE,
      2: used('iron_sword', 209),
      3: item('torch', 37),
      4: item('bread', 12),
      5: item('cobblestone', 64),
      6: item('oak_planks', 48),
      9: item('water_bucket'),
    }),
    main: slots(27, {
      1: ingots(19),
      2: item('coal', 33),
      9: item('redstone', 14),
      14: item('oak_log', 22),
      20: item('apple', 5),
    }),
    armor: ARMOR_X,
    offhand: null,
    ender: X_ENDER,
  },
  [`${suspect.uuid}:join`]: {
    moment: X_MOMENTS[1] as InventoryMoment,
    hotbar: slots(9, {
      1: PICKAXE,
      2: used('iron_sword', 214),
      3: item('torch', 41),
      4: item('bread', 14),
      5: item('cobblestone', 64),
      9: item('water_bucket'),
    }),
    main: slots(27, { 1: ingots(19), 2: item('coal', 21), 9: item('redstone', 14), 20: item('apple', 5) }),
    armor: ARMOR_X,
    offhand: null,
    ender: X_ENDER,
  },
  [`${suspect.uuid}:taken`]: {
    moment: X_MOMENTS[2] as InventoryMoment,
    hotbar: slots(9, {
      1: PICKAXE,
      2: used('iron_sword', 231),
      3: item('torch', 52),
      4: SHOVEL,
      5: item('cobblestone', 38),
      9: item('water_bucket'),
    }),
    main: slots(27, { 1: ingots(12), 2: item('coal', 9), 9: item('redstone', 14) }),
    armor: ARMOR_X,
    offhand: item('torch', 8),
    ender: X_ENDER,
  },
  [`${accomplice.uuid}:picked`]: {
    moment: X_MOMENTS[3] as InventoryMoment,
    hotbar: slots(9, {
      1: used('iron_pickaxe', 188),
      2: used('iron_axe', 97),
      3: item('torch', 20),
      5: item('cooked_beef', 7),
    }),
    main: slots(27, {
      3: item('cobblestone', 51),
      12: SHOVEL,
      13: item('arrow', 24),
      21: item('ender_pearl', 2),
    }),
    armor: [null, used('iron_chestplate', 150), used('iron_leggings', 172), used('iron_boots', 120)],
    offhand: null,
    ender: slots(27, { 4: item('gold_ingot', 11) }),
  },
};

const FILL_TYPES = Object.keys(ITEM_NAMES).filter(
  (type) => type !== 'iron_shovel' && type !== 'diamond_pickaxe',
);

function randomItem(rng: Rng): InvItem {
  const type = rng.pick(FILL_TYPES);
  if (STACKABLE.has(type)) return item(type, rng.int(1, 64));
  const max = DURABILITY[type];
  return max ? used(type, rng.int(Math.floor(max / 4), max)) : item(type);
}

function seeded(player: Player, base: InventoryMoment, stream: number): InventorySnapshot {
  const rng = createRng(700 + player.colorIndex * 7 + stream);
  const fill = (length: number, amount: number): InvSlot[] => {
    const out: InvSlot[] = Array.from({ length }, () => null);
    for (let i = 0; i < amount; i += 1) out[rng.int(0, length - 1)] = randomItem(rng);
    return out;
  };
  return {
    moment: base,
    hotbar: fill(9, 5),
    main: fill(27, rng.int(3, 9)),
    armor: [
      rng.chance(0.5) ? used('iron_helmet', rng.int(40, 165)) : null,
      rng.chance(0.4) ? used('iron_chestplate', rng.int(60, 240)) : null,
      rng.chance(0.3) ? used('iron_leggings', rng.int(60, 225)) : null,
      rng.chance(0.7) ? used('leather_boots', rng.int(10, 65)) : null,
    ],
    offhand: rng.chance(0.3) ? item('torch', rng.int(1, 32)) : null,
    ender: fill(27, rng.int(0, 4)),
  };
}

const isOnline = (uuid: string): boolean => ONLINE_PLAYERS.some((row) => row.player.uuid === uuid);

export function momentsFor(uuid: string): InventoryMoment[] {
  if (uuid === suspect.uuid) return X_MOMENTS.map((m) => ({ ...m }));
  const player = PLAYER_LIST.find((p) => p.uuid === uuid);
  if (!player) return [];
  const own = SESSIONS.filter((s) => s.playerUuid === uuid).sort((a, b) => b.joinedAt - a.joinedAt);
  const last = own[0];
  const out: InventoryMoment[] = [];
  if (isOnline(uuid)) out.push(moment('live', player, 'live', MOCK_NOW));
  if (last) {
    out.push(moment('join', player, 'join', last.joinedAt));
    if (last.leftAt !== null) out.push(moment('leave', player, 'leave', last.leftAt));
  }
  if (uuid === accomplice.uuid) out.push({ ...(X_MOMENTS[3] as InventoryMoment) });
  return out;
}

/** null: no inventory was saved for this moment (e.g. the connection was lost). */
export function inventoryFor(uuid: string, momentId: string): InventorySnapshot | null {
  const fixed = FIXED[`${uuid}:${momentId}`];
  if (fixed) return fixed;
  const player = PLAYER_LIST.find((p) => p.uuid === uuid);
  const base = momentsFor(uuid).find((m) => m.id === momentId);
  if (!player || !base) return null;
  // A lost connection leaves no snapshot (PLAN 9.17, state "Snapshot fehlt").
  const session = SESSIONS.find((s) => s.playerUuid === uuid && s.leftAt === base.at);
  if (base.kind === 'leave' && session?.leaveReason?.includes('Timed out')) return null;
  return seeded(player, base, momentId === 'live' ? 0 : momentId === 'join' ? 1 : 2);
}
