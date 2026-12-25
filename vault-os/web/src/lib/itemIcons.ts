// Own 16×16 pixel icons for the inventory (PLAN 9.17). They are drawn by small routines
// (shape plus material colours), not copied from any game texture.

export type IconGrid = ReadonlyArray<ReadonlyArray<string | null>>;
type Grid = Array<Array<string | null>>;

interface Material {
  m: string;
  l: string;
  d: string;
}
const OUTLINE = '#1b1b1f';
const MAT = {
  iron: { m: '#c4c7cc', l: '#f2f2f2', d: '#8d9198' },
  diamond: { m: '#5fd9e6', l: '#c9fbff', d: '#2aa3b8' },
  stone: { m: '#8f8f8f', l: '#b5b5b5', d: '#6a6a6a' },
  wood: { m: '#a8743a', l: '#c89858', d: '#6e4a22' },
  gold: { m: '#f2c53d', l: '#fff2a0', d: '#b8860b' },
  leather: { m: '#9a6234', l: '#b98150', d: '#6b4423' },
  coal: { m: '#3a3a40', l: '#5c5c66', d: '#1f1f24' },
  red: { m: '#d0342c', l: '#ff7a6e', d: '#8f1d18' },
  emerald: { m: '#3fbf6a', l: '#a8f0c0', d: '#1f7a40' },
  pearl: { m: '#2a8f7a', l: '#7fe0c8', d: '#14584a' },
} satisfies Record<string, Material>;

const blank = (): Grid => Array.from({ length: 16 }, () => Array<string | null>(16).fill(null));
function put(g: Grid, x: number, y: number, c: string | null): void {
  const row = g[y];
  if (row && x >= 0 && x < 16) row[x] = c;
}
function rect(g: Grid, x: number, y: number, w: number, h: number, c: string | null): void {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) put(g, x + i, y + j, c);
}
function disc(g: Grid, cx: number, cy: number, r: number, c: string): void {
  for (let y = 0; y < 16; y += 1)
    for (let x = 0; x < 16; x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(g, x, y, c);
}
/** Every empty pixel next to a filled one becomes the dark outline. */
function outlined(g: Grid): Grid {
  const out = g.map((row) => [...row]);
  for (let y = 0; y < 16; y += 1)
    for (let x = 0; x < 16; x += 1) {
      if (g[y]?.[x]) continue;
      const near = g[y - 1]?.[x] || g[y + 1]?.[x] || g[y]?.[x - 1] || g[y]?.[x + 1];
      if (near) put(out, x, y, OUTLINE);
    }
  return out;
}

function handle(g: Grid, from = 2, length = 8): void {
  for (let i = 0; i < length; i += 1) {
    put(g, from + i, 15 - from - i, MAT.wood.m);
    put(g, from + i + 1, 15 - from - i, MAT.wood.d);
  }
}
function tool(kind: 'shovel' | 'pickaxe' | 'axe' | 'hoe', mat: Material): Grid {
  const g = blank();
  handle(g);
  if (kind === 'shovel') {
    rect(g, 10, 2, 4, 4, mat.m);
    rect(g, 10, 2, 2, 2, mat.l);
    rect(g, 12, 4, 2, 2, mat.d);
    put(g, 13, 2, null);
    put(g, 10, 5, null);
  } else if (kind === 'pickaxe') {
    const arc: Array<[number, number]> = [
      [4, 4],
      [5, 3],
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 2],
      [10, 3],
      [11, 3],
      [12, 4],
      [12, 5],
      [13, 6],
      [13, 7],
      [13, 8],
      [13, 9],
      [12, 10],
      [11, 11],
    ];
    arc.forEach(([x, y], i) => {
      put(g, x, y, i < 5 ? mat.l : mat.m);
      put(g, x, y + 1, mat.d);
    });
  } else if (kind === 'axe') {
    rect(g, 8, 2, 4, 5, mat.m);
    rect(g, 8, 2, 2, 2, mat.l);
    rect(g, 12, 3, 1, 4, mat.l);
    rect(g, 9, 7, 3, 1, mat.d);
  } else {
    rect(g, 7, 3, 6, 2, mat.m);
    rect(g, 7, 3, 3, 1, mat.l);
    rect(g, 12, 5, 1, 2, mat.d);
  }
  return outlined(g);
}
function sword(mat: Material): Grid {
  const g = blank();
  for (let i = 0; i < 9; i += 1) {
    put(g, 5 + i, 10 - i, mat.m);
    put(g, 6 + i, 10 - i, mat.l);
    put(g, 5 + i, 11 - i, mat.d);
  }
  rect(g, 3, 9, 2, 2, MAT.gold.m);
  rect(g, 5, 11, 2, 2, MAT.gold.m);
  put(g, 4, 11, MAT.gold.d);
  put(g, 3, 12, MAT.wood.m);
  put(g, 2, 13, MAT.wood.d);
  return outlined(g);
}
function ingot(mat: Material): Grid {
  const g = blank();
  for (let y = 6; y <= 10; y += 1) {
    const shift = Math.floor((10 - y) / 2);
    rect(g, 2 + shift, y, 11, 1, y === 6 ? mat.l : y >= 9 ? mat.d : mat.m);
  }
  rect(g, 5, 7, 3, 1, mat.l);
  return outlined(g);
}
function gem(mat: Material): Grid {
  const g = blank();
  const widths = [4, 6, 8, 10, 10, 8, 6, 4, 2];
  widths.forEach((w, i) => {
    rect(g, 8 - w / 2, 3 + i, w, 1, i < 2 ? mat.l : i > 5 ? mat.d : mat.m);
  });
  rect(g, 6, 5, 2, 2, mat.l);
  return outlined(g);
}
function lump(mat: Material, dust = false): Grid {
  const g = blank();
  if (dust) {
    const dots: Array<[number, number]> = [
      [5, 9],
      [6, 8],
      [7, 9],
      [8, 7],
      [9, 9],
      [10, 8],
      [7, 10],
      [9, 10],
      [6, 10],
      [8, 9],
      [10, 10],
      [8, 8],
    ];
    dots.forEach(([x, y], i) => put(g, x, y, i % 3 === 0 ? mat.l : i % 3 === 1 ? mat.m : mat.d));
    return outlined(g);
  }
  disc(g, 7.5, 8, 4.6, mat.m);
  rect(g, 5, 5, 3, 2, mat.l);
  rect(g, 8, 10, 4, 2, mat.d);
  put(g, 4, 9, mat.d);
  return outlined(g);
}
function block(top: string, side: string, dark: string, speck?: string): Grid {
  const g = blank();
  rect(g, 2, 2, 12, 12, side);
  rect(g, 2, 2, 12, 3, top);
  rect(g, 2, 12, 12, 2, dark);
  rect(g, 12, 5, 2, 9, dark);
  if (speck)
    for (const [x, y] of [
      [4, 6],
      [7, 8],
      [9, 6],
      [5, 10],
      [10, 10],
      [7, 11],
    ] as const)
      rect(g, x, y, 2, 1, speck);
  return outlined(g);
}
function log(): Grid {
  const g = blank();
  rect(g, 2, 2, 12, 12, MAT.wood.d);
  for (const x of [4, 7, 10]) rect(g, x, 5, 1, 9, '#523618');
  rect(g, 2, 2, 12, 3, MAT.wood.l);
  rect(g, 5, 3, 6, 1, MAT.wood.m);
  return outlined(g);
}
function torch(): Grid {
  const g = blank();
  rect(g, 7, 7, 2, 7, MAT.wood.m);
  rect(g, 8, 7, 1, 7, MAT.wood.d);
  rect(g, 6, 3, 4, 4, '#f2a23d');
  rect(g, 7, 2, 2, 4, '#ffe066');
  return outlined(g);
}
function food(kind: 'bread' | 'apple' | 'steak'): Grid {
  const g = blank();
  if (kind === 'bread') {
    rect(g, 3, 6, 10, 5, '#c98a3c');
    rect(g, 2, 7, 12, 3, '#c98a3c');
    rect(g, 3, 6, 10, 1, '#e3b062');
    for (const x of [5, 8, 11]) rect(g, x, 7, 1, 2, '#8f5a1e');
    rect(g, 3, 10, 10, 1, '#8f5a1e');
  } else if (kind === 'apple') {
    disc(g, 7.5, 9, 4.3, MAT.red.m);
    rect(g, 5, 6, 2, 2, MAT.red.l);
    rect(g, 9, 11, 2, 2, MAT.red.d);
    rect(g, 7, 3, 1, 3, MAT.wood.d);
    rect(g, 8, 3, 2, 1, '#3f9a3a');
  } else {
    rect(g, 3, 5, 9, 7, '#8a4a2a');
    rect(g, 5, 4, 6, 9, '#8a4a2a');
    rect(g, 5, 6, 5, 4, '#b8674a');
    rect(g, 6, 7, 2, 2, '#e8c8a8');
    rect(g, 11, 9, 2, 3, '#5e2f18');
  }
  return outlined(g);
}
function bucket(): Grid {
  const g = blank();
  rect(g, 3, 5, 10, 2, MAT.iron.l);
  rect(g, 4, 7, 8, 5, MAT.iron.m);
  rect(g, 5, 12, 6, 1, MAT.iron.d);
  rect(g, 10, 7, 2, 5, MAT.iron.d);
  rect(g, 4, 5, 8, 2, '#3d7fd6');
  rect(g, 5, 5, 3, 1, '#8fc0ff');
  return outlined(g);
}
function bow(): Grid {
  const g = blank();
  const arc: Array<[number, number]> = [
    [4, 2],
    [5, 2],
    [6, 3],
    [7, 3],
    [8, 4],
    [9, 5],
    [10, 6],
    [11, 7],
    [11, 8],
    [12, 9],
    [12, 10],
    [12, 11],
  ];
  arc.forEach(([x, y]) => {
    put(g, x, y, MAT.wood.m);
    put(g, x + 1, y, MAT.wood.d);
  });
  for (let i = 0; i < 9; i += 1) put(g, 4 + i, 3 + i, '#e8e8e8');
  return outlined(g);
}
function arrow(): Grid {
  const g = blank();
  for (let i = 0; i < 9; i += 1) put(g, 3 + i, 12 - i, MAT.wood.m);
  rect(g, 11, 2, 3, 3, MAT.iron.m);
  put(g, 13, 2, MAT.iron.l);
  put(g, 11, 4, null);
  rect(g, 2, 12, 2, 2, '#e8e8e8');
  put(g, 4, 13, '#e8e8e8');
  return outlined(g);
}
function armor(kind: 'helmet' | 'chestplate' | 'leggings' | 'boots', mat: Material): Grid {
  const g = blank();
  if (kind === 'helmet') {
    rect(g, 4, 4, 8, 7, mat.m);
    rect(g, 4, 4, 8, 2, mat.l);
    rect(g, 6, 8, 4, 3, null);
    rect(g, 10, 6, 2, 5, mat.d);
  } else if (kind === 'chestplate') {
    rect(g, 4, 3, 8, 10, mat.m);
    rect(g, 2, 3, 2, 5, mat.m);
    rect(g, 12, 3, 2, 5, mat.d);
    rect(g, 6, 3, 4, 2, null);
    rect(g, 5, 6, 3, 2, mat.l);
    rect(g, 9, 9, 3, 4, mat.d);
  } else if (kind === 'leggings') {
    rect(g, 4, 3, 8, 4, mat.m);
    rect(g, 4, 3, 8, 1, mat.l);
    rect(g, 4, 7, 3, 6, mat.m);
    rect(g, 9, 7, 3, 6, mat.d);
  } else {
    rect(g, 3, 6, 3, 6, mat.m);
    rect(g, 2, 10, 4, 2, mat.d);
    rect(g, 10, 6, 3, 6, mat.m);
    rect(g, 10, 10, 4, 2, mat.d);
    rect(g, 3, 6, 3, 1, mat.l);
    rect(g, 10, 6, 3, 1, mat.l);
  }
  return outlined(g);
}
function pearl(): Grid {
  const g = blank();
  disc(g, 7.5, 7.5, 4.6, MAT.pearl.m);
  disc(g, 7.5, 7.5, 2.2, MAT.pearl.d);
  rect(g, 5, 5, 2, 2, MAT.pearl.l);
  return outlined(g);
}

const BUILDERS: Record<string, () => Grid> = {
  iron_shovel: () => tool('shovel', MAT.iron),
  stone_shovel: () => tool('shovel', MAT.stone),
  diamond_pickaxe: () => tool('pickaxe', MAT.diamond),
  iron_pickaxe: () => tool('pickaxe', MAT.iron),
  stone_pickaxe: () => tool('pickaxe', MAT.stone),
  iron_axe: () => tool('axe', MAT.iron),
  stone_hoe: () => tool('hoe', MAT.stone),
  iron_sword: () => sword(MAT.iron),
  bow,
  arrow,
  iron_ingot: () => ingot(MAT.iron),
  gold_ingot: () => ingot(MAT.gold),
  diamond: () => gem(MAT.diamond),
  emerald: () => gem(MAT.emerald),
  coal: () => lump(MAT.coal),
  redstone: () => lump(MAT.red, true),
  ender_pearl: pearl,
  cobblestone: () => block('#b5b5b5', '#8f8f8f', '#6a6a6a', '#6a6a6a'),
  oak_planks: () => block('#c89858', '#a8743a', '#6e4a22', '#8a5c2c'),
  dirt: () => block('#5fa04a', '#8a5a2b', '#5e3c1a', '#6b4423'),
  oak_log: log,
  torch,
  bread: () => food('bread'),
  apple: () => food('apple'),
  cooked_beef: () => food('steak'),
  water_bucket: bucket,
  iron_helmet: () => armor('helmet', MAT.iron),
  iron_chestplate: () => armor('chestplate', MAT.iron),
  iron_leggings: () => armor('leggings', MAT.iron),
  iron_boots: () => armor('boots', MAT.iron),
  leather_boots: () => armor('boots', MAT.leather),
};

/** (Opus 5.6) A real server has far more items than the preview: shape and material by their id. */
const METALS: Record<string, Material> = {
  wooden: MAT.wood,
  stone: MAT.stone,
  iron: MAT.iron,
  chainmail: MAT.iron,
  golden: MAT.gold,
  gold: MAT.gold,
  diamond: MAT.diamond,
  leather: MAT.leather,
  copper: { m: '#c8703f', l: '#f0a878', d: '#8a4522' },
  netherite: { m: '#4a4248', l: '#7a6f78', d: '#2a2428' },
};
const hex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');

function cube(r: number, g: number, b: number): Grid {
  const shade = (factor: number): string => `#${hex(r * factor)}${hex(g * factor)}${hex(b * factor)}`;
  return block(shade(1.25), shade(1), shade(0.65));
}
/** Colours for blocks without a drawing; the first word that fits decides. */
const TONES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^light_blue_|^diamond_/, '#4ac0d8'],
  [/^light_gray_/, '#9a9a94'],
  [/^white_|snow|^quartz|^diorite|^calcite/, '#d4d8d8'],
  [/^black_|obsidian|^coal|blackstone|^netherite/, '#2a2630'],
  [/^gray_|deepslate|bedrock|basalt/, '#505056'],
  [/^brown_|dirt|^podzol|^farmland|^dark_oak/, '#7a5230'],
  [/^red_|^tnt|^redstone|nether|^brick|^crimson/, '#a83028'],
  [/^orange_|^copper|^acacia|pumpkin|lava|^magma/, '#d8722a'],
  [/^yellow_|gold|sand|hay|sponge|glowstone|^end_stone/, '#dcb84a'],
  [/^lime_|grass|leaves|^slime|cactus|^melon|^moss/, '#6aa83a'],
  [/^green_|^emerald|sapling/, '#2f8a4a'],
  [/^cyan_|^warped|^prismarine/, '#2a8a8c'],
  [/^blue_|^lapis|water|ice/, '#3a62b8'],
  [/^purple_|purpur|^amethyst|shulker/, '#8048b0'],
  [/^magenta_/, '#c048b8'],
  [/^pink_|^cherry/, '#e89ab4'],
  [/^birch|^bamboo|^pale_oak/, '#cdb883'],
  [/^oak|^jungle|^mangrove|chest|barrel|crafting|ladder|bookshelf/, '#a8803f'],
  [/^spruce|lectern|loom/, '#75532f'],
  [/^iron|glass/, '#c4ccd0'],
  [/stone|andesite|gravel|furnace|granite|tuff|anvil|hopper|rail|piston|dispenser|dropper/, '#828282'],
];

function guess(id: string): Grid {
  const [, first = '', kind = ''] = /^([a-z]+)_(?:.*_)?([a-z]+)$/.exec(id) ?? [];
  const mat = METALS[first];
  if (kind === 'shovel' || kind === 'pickaxe' || kind === 'axe' || kind === 'hoe')
    return tool(kind, mat ?? MAT.iron);
  if (kind === 'sword') return sword(mat ?? MAT.iron);
  if (kind === 'ingot') return ingot(mat ?? MAT.iron);
  if (kind === 'helmet' || kind === 'chestplate' || kind === 'leggings' || kind === 'boots')
    return armor(kind, mat ?? MAT.iron);
  if (kind === 'log') return log();
  const [, tone] = TONES.find(([word]) => word.test(id)) ?? [];
  if (tone) {
    const value = Number.parseInt(tone.slice(1), 16);
    return cube(value >> 16, (value >> 8) & 255, value & 255);
  }
  let seed = 7;
  for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  return cube((seed & 127) + 64, ((seed >> 7) & 127) + 64, ((seed >> 14) & 127) + 64);
}

export const ITEM_ICON_IDS: readonly string[] = Object.keys(BUILDERS);
const cache = new Map<string, IconGrid>();

/** The pixel grid of an item; ids without an own drawing get one that fits their name. */
export function itemIcon(id: string): IconGrid {
  let grid = cache.get(id);
  if (!grid) {
    grid = BUILDERS[id]?.() ?? guess(id);
    cache.set(id, grid);
  }
  return grid;
}
