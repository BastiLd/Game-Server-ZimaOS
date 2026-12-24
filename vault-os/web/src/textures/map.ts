// (Opus 5.5) Which pack texture stands for which item and which atlas tile (round after
// stage 10, part B). Keys are "<namespace>:<kind>/<path>" in lower case, as the files sit
// under assets/<namespace>/textures/<kind>/<path>.png. The file names follow the Java
// Edition from 1.13 on. (Opus 5.6) Checked against the client files of seven versions from
// 1.13 to 26.4.1 (docs/TEXTUREN.md). Blockstates and models are not read: blocks with several faces
// name their faces here (_top, _side, _front).
import { ITEM_ICON_IDS } from '@/lib/itemIcons';
import type { TileName } from '@/replay3d/world/blocks';
import type { ChestFace } from './chest';

export const block = (name: string): string => `minecraft:block/${name}`;
export const item = (name: string): string => `minecraft:item/${name}`;
export const CHEST_KEY = 'minecraft:entity/chest/normal';

/**
 * Fixed tints for textures that the game colours by biome or by dye (grey in the pack).
 * (Opus 5.6) Compared with the game: the plains (colormaps, biome) and undyed leather.
 */
export const TINTS: Readonly<Record<string, string>> = {
  [block('grass_block_top')]: '#91BD59',
  [block('grass_block_side_overlay')]: '#91BD59',
  [block('oak_leaves')]: '#77AB2F',
  [block('water_still')]: '#3F76E4',
  [block('water_flow')]: '#3F76E4',
  [item('leather_boots')]: '#A06540',
};

/** How an item is drawn from a pack: a flat picture, or a block cube from three faces. */
export type ItemSource =
  | { kind: 'flat'; keys: readonly string[]; overlay?: string }
  | { kind: 'cube'; top: readonly string[]; side: readonly string[] };

/** Items whose inventory picture is a block cube. */
const CUBES: Readonly<Record<string, { top: readonly string[]; side: readonly string[] }>> = {
  cobblestone: { top: [block('cobblestone')], side: [block('cobblestone')] },
  oak_planks: { top: [block('oak_planks')], side: [block('oak_planks')] },
  dirt: { top: [block('dirt')], side: [block('dirt')] },
  oak_log: { top: [block('oak_log_top')], side: [block('oak_log')] },
  stone: { top: [block('stone')], side: [block('stone')] },
  grass_block: { top: [block('grass_block_top')], side: [block('grass_block_side')] },
  crafting_table: { top: [block('crafting_table_top')], side: [block('crafting_table_front')] },
};

/** The texture keys for an item id (lower case, without namespace). */
export function itemSource(id: string): ItemSource {
  const name = id.toLowerCase().replace(/^minecraft:/, '');
  const cube = CUBES[name];
  if (cube) return { kind: 'cube', ...cube };
  // Items that are drawn from their block texture in the game (the torch has no item file).
  const keys = [item(name), block(name)];
  // (Opus 5.6) Leather is dyed, its soles and seams are a second picture on top.
  return name === 'leather_boots'
    ? { kind: 'flat', keys, overlay: item('leather_boots_overlay') }
    : { kind: 'flat', keys };
}

/** Materials of the DNA mock that are not in the inventory icon set. */
export const EXTRA_ITEM_IDS = [
  'netherite_sword',
  'elytra',
  'trident',
  'fishing_rod',
  'golden_helmet',
] as const;

/** Every item id VAULT-OS draws somewhere (inventory, HUD, DNA card). */
export const USED_ITEM_IDS: readonly string[] = [...ITEM_ICON_IDS, ...EXTRA_ITEM_IDS];

/** One atlas tile: the texture, an optional tinted overlay on top and the frame of a strip. */
export interface TileSource {
  keys: readonly string[];
  overlay?: string;
  /** Which of up to four evenly spread frames of an animated strip (lava). */
  frame?: number;
  /** (Opus 5.6) The face to cut out of the unfolded chest (textures/chest.ts). */
  chest?: ChestFace;
}

/**
 * Atlas tiles and their pack textures. (Opus 5.6) The chest is cut out of its entity texture,
 * the roof is built of spruce stairs, which look like spruce planks in the game. The sign is
 * drawn nowhere and keeps its placeholder (null).
 */
export const TILE_SOURCES: Readonly<Record<TileName, TileSource | null>> = {
  grassTop: { keys: [block('grass_block_top')] },
  grassSide: { keys: [block('grass_block_side')], overlay: block('grass_block_side_overlay') },
  dirt: { keys: [block('dirt')] },
  stone: { keys: [block('stone')] },
  deepslate: { keys: [block('deepslate')] },
  bedrock: { keys: [block('bedrock')] },
  planks: { keys: [block('oak_planks')] },
  logSide: { keys: [block('oak_log')] },
  logTop: { keys: [block('oak_log_top')] },
  leaves: { keys: [block('oak_leaves')] },
  glass: { keys: [block('glass')] },
  chestSide: { keys: [CHEST_KEY], chest: 'side' },
  chestTop: { keys: [CHEST_KEY], chest: 'top' },
  chestFront: { keys: [CHEST_KEY], chest: 'front' },
  benchTop: { keys: [block('crafting_table_top')] },
  benchSide: { keys: [block('crafting_table_side')] },
  benchFront: { keys: [block('crafting_table_front')] },
  torch: { keys: [block('torch')] },
  lava0: { keys: [block('lava_still')], frame: 0 },
  lava1: { keys: [block('lava_still')], frame: 1 },
  lava2: { keys: [block('lava_still')], frame: 2 },
  lava3: { keys: [block('lava_still')], frame: 3 },
  lampOff: { keys: [block('redstone_lamp')] },
  lampOn: { keys: [block('redstone_lamp_on')] },
  lever: { keys: [block('lever')] },
  pistonHead: { keys: [block('piston_top')] },
  pistonSide: { keys: [block('piston_side')] },
  string: { keys: [item('string')] },
  sign: null,
  // Renamed in 1.17; older packs still call it grass_path_top.
  path: { keys: [block('dirt_path_top'), block('grass_path_top')] },
  roof: { keys: [block('spruce_planks')] },
  redstone: { keys: [block('redstone_dust_dot')] },
  unknown: null,
};

/** Every key VAULT-OS can use, for the preview grid and the report. */
export function usedKeys(): string[] {
  const keys = new Set<string>();
  for (const id of USED_ITEM_IDS) {
    const source = itemSource(id);
    if (source.kind === 'flat') {
      source.keys.forEach((k) => keys.add(k));
      if (source.overlay) keys.add(source.overlay);
    } else [...source.top, ...source.side].forEach((k) => keys.add(k));
  }
  for (const tile of Object.values(TILE_SOURCES)) {
    tile?.keys.forEach((k) => keys.add(k));
    if (tile?.overlay) keys.add(tile.overlay);
  }
  return [...keys];
}
