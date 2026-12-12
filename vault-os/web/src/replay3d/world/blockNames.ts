// (Opus 5.5) Round after stage 10, part C: Minecraft block states of a vaultscene file and the
// blocks of the replay. One table both ways: the exporter writes the first name of a block,
// the reader accepts every listed name (properties in [..] are ignored except for torches).
// The tiles of a block come from blocks.ts; their pack textures from textures/map.ts
// (TILE_SOURCES), the same table as the resource packs. A name that is not listed becomes
// the grey crate (B.unknown) and is counted in the report of the scene.
import { B, type BlockId } from './blocks';
import type { TorchFacing } from './generate';

/** Names per block; the first one is what the exporter writes. */
export const BLOCK_NAMES: Readonly<Record<BlockId, readonly string[]>> = {
  [B.air]: ['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air'],
  [B.grass]: ['minecraft:grass_block'],
  [B.dirt]: ['minecraft:dirt'],
  [B.stone]: ['minecraft:stone'],
  [B.deepslate]: ['minecraft:deepslate[axis=y]'],
  [B.bedrock]: ['minecraft:bedrock'],
  [B.planks]: ['minecraft:oak_planks'],
  [B.log]: ['minecraft:oak_log[axis=y]'],
  [B.leaves]: ['minecraft:oak_leaves[persistent=true]'],
  [B.glass]: ['minecraft:glass'],
  [B.chest]: ['minecraft:chest[facing=south]'],
  [B.bench]: ['minecraft:crafting_table'],
  [B.lava]: ['minecraft:lava'],
  [B.lamp]: ['minecraft:redstone_lamp[lit=false]'],
  [B.piston]: ['minecraft:piston[facing=north]'],
  [B.path]: ['minecraft:dirt_path', 'minecraft:grass_path'],
  // The hut roof of the diorama: stairs fade out like a roof when the camera comes close.
  [B.roof]: ['minecraft:spruce_stairs', 'minecraft:oak_stairs', 'minecraft:dark_oak_stairs'],
  [B.unknown]: [],
};

/** Block name without properties: "minecraft:oak_log[axis=y]" → "minecraft:oak_log". */
export const baseName = (state: string): string => {
  const name = state.trim().toLowerCase();
  const bracket = name.indexOf('[');
  const base = bracket < 0 ? name : name.slice(0, bracket);
  return base.includes(':') ? base : `minecraft:${base}`;
};

const BY_NAME = new Map<string, BlockId>();
for (const [id, names] of Object.entries(BLOCK_NAMES))
  for (const name of names) BY_NAME.set(baseName(name), Number(id) as BlockId);

/** Value of one property of a block state ("facing" of "…[facing=north,lit=false]"). */
export function property(state: string, key: string): string | null {
  const match = new RegExp(`[\\[,]\\s*${key}\\s*=\\s*([a-z0-9_]+)`).exec(state.toLowerCase());
  return match ? (match[1] as string) : null;
}

export interface ResolvedState {
  id: BlockId;
  /** False: not in the table, drawn as the grey crate. */
  known: boolean;
  /** Torches are no cells of the raster but entries of the torch list. */
  torch: TorchFacing | null;
}

/** The replay block of a block state. */
export function resolveState(state: string): ResolvedState {
  const base = baseName(state);
  if (base === 'minecraft:torch') return { id: B.air, known: true, torch: 'up' };
  if (base === 'minecraft:wall_torch') {
    const facing = property(state, 'facing');
    const valid = facing === 'north' || facing === 'south' || facing === 'east' || facing === 'west';
    return { id: B.air, known: true, torch: valid ? facing : 'north' };
  }
  const id = BY_NAME.get(base);
  return id === undefined ? { id: B.unknown, known: false, torch: null } : { id, known: true, torch: null };
}

/** The state the exporter writes for a replay block. */
export const stateOf = (id: BlockId): string => BLOCK_NAMES[id][0] ?? 'minecraft:air';

/** The state of a torch. */
export const torchState = (facing: TorchFacing): string =>
  facing === 'up' ? 'minecraft:torch' : `minecraft:wall_torch[facing=${facing}]`;
