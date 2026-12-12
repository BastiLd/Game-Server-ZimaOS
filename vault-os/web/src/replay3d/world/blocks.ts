// Block types of the replay world (PLAN 11.3). (Opus 5.5) Every block names its atlas
// tiles; the atlas painter (`atlas.ts`) draws exactly these tiles for each theme.

export const TILE = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  deepslate: 4,
  bedrock: 5,
  planks: 6,
  logSide: 7,
  logTop: 8,
  leaves: 9,
  glass: 10,
  chestSide: 11,
  chestTop: 12,
  chestFront: 13,
  benchTop: 14,
  benchSide: 15,
  benchFront: 16,
  torch: 17,
  lava0: 18,
  lava1: 19,
  lava2: 20,
  lava3: 21,
  lampOff: 22,
  lampOn: 23,
  lever: 24,
  pistonHead: 25,
  pistonSide: 26,
  string: 27,
  sign: 28,
  path: 29,
  roof: 30,
  redstone: 31,
  /** (Opus 5.5) Round after stage 10, part C: the grey crate of a block the replay does not know. */
  unknown: 32,
} as const;
export type TileName = keyof typeof TILE;
export const TILE_COUNT = 33;

export const B = {
  air: 0,
  grass: 1,
  dirt: 2,
  stone: 3,
  deepslate: 4,
  bedrock: 5,
  planks: 6,
  log: 7,
  leaves: 8,
  glass: 9,
  chest: 10,
  bench: 11,
  lava: 12,
  lamp: 13,
  piston: 14,
  path: 15,
  roof: 16,
  /** (Opus 5.5) A block of a vaultscene file without an entry in blockNames.ts. */
  unknown: 17,
} as const;
export type BlockId = (typeof B)[keyof typeof B];

/** How a block is drawn: in the opaque chunk mesh, the cut-out mesh, the lava mesh or not at all. */
export type DrawKind = 'none' | 'opaque' | 'cutout' | 'lava' | 'roof' | 'trace';

export interface BlockDef {
  draw: DrawKind;
  /** Blocks rays, cameras and figures. */
  solid: boolean;
  /** Hides the faces of its neighbours. */
  opaque: boolean;
  /** Ground for the line of sight ("Erde dazwischen"). */
  earth: boolean;
  /** Tiles: top, bottom, sides (and an optional front facing south). */
  tiles: { top: number; bottom: number; side: number; front?: number };
  /** Block light it emits (0 to 15). */
  light: number;
}

const def = (
  draw: DrawKind,
  tiles: BlockDef['tiles'],
  extra: Partial<Omit<BlockDef, 'draw' | 'tiles'>> = {},
): BlockDef => ({
  draw,
  solid: draw !== 'none',
  opaque: draw === 'opaque' || draw === 'roof',
  earth: false,
  light: 0,
  tiles,
  ...extra,
});
const same = (tile: number) => ({ top: tile, bottom: tile, side: tile });

export const BLOCKS: Record<BlockId, BlockDef> = {
  [B.air]: def('none', same(0), { solid: false }),
  [B.grass]: def('opaque', { top: TILE.grassTop, bottom: TILE.dirt, side: TILE.grassSide }, { earth: true }),
  [B.dirt]: def('opaque', same(TILE.dirt), { earth: true }),
  [B.stone]: def('opaque', same(TILE.stone), { earth: true }),
  [B.deepslate]: def('opaque', same(TILE.deepslate), { earth: true }),
  [B.bedrock]: def('opaque', same(TILE.bedrock), { earth: true }),
  [B.planks]: def('opaque', same(TILE.planks)),
  [B.log]: def('opaque', { top: TILE.logTop, bottom: TILE.logTop, side: TILE.logSide }),
  [B.leaves]: def('cutout', same(TILE.leaves)),
  [B.glass]: def('cutout', same(TILE.glass)),
  // Trace objects have meshes of their own (X-ray keeps them opaque, PLAN 11.6).
  [B.chest]: def('trace', {
    top: TILE.chestTop,
    bottom: TILE.chestTop,
    side: TILE.chestSide,
    front: TILE.chestFront,
  }),
  [B.bench]: def('opaque', {
    top: TILE.benchTop,
    bottom: TILE.planks,
    side: TILE.benchSide,
    front: TILE.benchFront,
  }),
  [B.lava]: def('lava', same(TILE.lava0), { solid: false, light: 15 }),
  [B.lamp]: def('trace', same(TILE.lampOff)),
  [B.piston]: def('trace', { top: TILE.pistonSide, bottom: TILE.pistonSide, side: TILE.pistonSide }),
  [B.path]: def('opaque', { top: TILE.path, bottom: TILE.dirt, side: TILE.dirt }, { earth: true }),
  [B.roof]: def('roof', same(TILE.roof)),
  [B.unknown]: def('opaque', same(TILE.unknown)),
};

export const TORCH_LIGHT = 14;
export const LAMP_LIGHT = 12;
