// German names of blocks, items and creatures. (Opus 5.6) The language files of the game may not be
// shipped with VAULT-OS, so the names are put together from their parts here. What no rule covers
// keeps its English name, which is also what the search with i: understands.
import { CORALS, PATTERNS, RARE_WORDS, RUST } from './germanWords';

const WOODS: Readonly<Record<string, string>> = {
  oak: 'Eichen',
  spruce: 'Fichten',
  birch: 'Birken',
  jungle: 'Tropen',
  acacia: 'Akazien',
  dark_oak: 'Schwarzeichen',
  mangrove: 'Mangroven',
  cherry: 'Kirsch',
  pale_oak: 'Blasseichen',
  bamboo: 'Bambus',
  crimson: 'Karmesin',
  warped: 'Wirr',
};
const NO_TREE = new Set(['bamboo', 'crimson', 'warped']);
/** Parts of a tree: "Eichenstamm". */
const TREE: Readonly<Record<string, string>> = {
  log: 'stamm',
  stem: 'stiel',
  hyphae: 'hyphen',
  wood: 'holz',
  leaves: 'laub',
  sapling: 'setzling',
  roots: 'wurzeln',
  propagule: 'keimling',
  fungus: 'pilz',
  nylium: 'nezel',
  wart_block: 'warzenblock',
};
/** Made of wood: "Eichenholztreppe". */
const TIMBER: Readonly<Record<string, string>> = {
  planks: 'bretter',
  slab: 'stufe',
  stairs: 'treppe',
  fence: 'zaun',
  fence_gate: 'zauntor',
  door: 'tür',
  trapdoor: 'falltür',
  pressure_plate: 'druckplatte',
  button: 'knopf',
  sign: 'schild',
  wall_sign: 'schild',
  hanging_sign: 'hängeschild',
  wall_hanging_sign: 'hängeschild',
  boat: 'boot',
  chest_boat: 'truhenboot',
  shelf: 'regal',
  mosaic: 'mosaik',
  mosaic_slab: 'mosaikstufe',
  mosaic_stairs: 'mosaiktreppe',
};

const COLOURS: Readonly<Record<string, string>> = {
  white: 'Weiß',
  light_gray: 'Hellgrau',
  gray: 'Grau',
  black: 'Schwarz',
  brown: 'Braun',
  red: 'Rot',
  orange: 'Orange',
  yellow: 'Gelb',
  lime: 'Hellgrün',
  green: 'Grün',
  cyan: 'Türkis',
  light_blue: 'Hellblau',
  blue: 'Blau',
  purple: 'Violett',
  magenta: 'Magenta',
  pink: 'Rosa',
};
type Gender = 'e' | 'er' | 'es';
const COLOURED: Readonly<Record<string, readonly [Gender, string]>> = {
  wool: ['e', 'Wolle'],
  carpet: ['er', 'Teppich'],
  concrete: ['er', 'Beton'],
  concrete_powder: ['er', 'Trockenbeton'],
  terracotta: ['e', 'Keramik'],
  glazed_terracotta: ['e', 'glasierte Keramik'],
  stained_glass: ['es', 'Glas'],
  stained_glass_pane: ['e', 'Glasscheibe'],
  bed: ['es', 'Bett'],
  banner: ['es', 'Banner'],
  wall_banner: ['es', 'Banner'],
  candle: ['e', 'Kerze'],
  shulker_box: ['e', 'Shulkerkiste'],
  dye: ['er', 'Farbstoff'],
  bundle: ['es', 'Bündel'],
  harness: ['es', 'Geschirr'],
};

const MATERIALS: Readonly<Record<string, string>> = {
  wooden: 'Holz',
  stone: 'Stein',
  iron: 'Eisen',
  golden: 'Gold',
  gold: 'Gold',
  diamond: 'Diamant',
  netherite: 'Netherit',
  copper: 'Kupfer',
  leather: 'Leder',
  chainmail: 'Ketten',
  turtle: 'Schildkröten',
  emerald: 'Smaragd',
  coal: 'Kohle',
  redstone: 'Redstone-',
  lapis: 'Lapislazuli',
  quartz: 'Quarz',
  amethyst: 'Amethyst',
};
const GEAR: Readonly<Record<string, string>> = {
  sword: 'schwert',
  axe: 'axt',
  pickaxe: 'spitzhacke',
  shovel: 'schaufel',
  hoe: 'hacke',
  spear: 'speer',
  helmet: 'helm',
  chestplate: 'brustplatte',
  leggings: 'beinschutz',
  boots: 'stiefel',
  horse_armor: 'rossharnisch',
  nautilus_armor: 'nautilusharnisch',
  ingot: 'barren',
  nugget: 'klumpen',
  block: 'block',
  ore: 'erz',
  door: 'tür',
  trapdoor: 'falltür',
  bars: 'gitter',
};
/** Shapes of stone: "Bruchsteintreppe". */
const SHAPES: Readonly<Record<string, string>> = {
  slab: 'stufe',
  stairs: 'treppe',
  wall: 'mauer',
  button: 'knopf',
  pressure_plate: 'druckplatte',
};
const BEFORE: Readonly<Record<string, readonly [m: string, plural: string]>> = {
  polished: ['Polierter', 'Polierte'],
  mossy: ['Bemooster', 'Bemooste'],
  cracked: ['Rissiger', 'Rissige'],
  chiseled: ['Gemeißelter', 'Gemeißelte'],
  smooth: ['Glatter', 'Glatte'],
  cut: ['Geschnittener', 'Geschnittene'],
  infested: ['Befallener', 'Befallene'],
};

const STONES: Readonly<Record<string, string>> = {
  stone: 'Stein',
  cobblestone: 'Bruchstein',
  stone_brick: 'Steinziegel',
  stone_bricks: 'Steinziegel',
  brick: 'Ziegel',
  bricks: 'Ziegelsteine',
  granite: 'Granit',
  diorite: 'Diorit',
  andesite: 'Andesit',
  deepslate: 'Tiefenschiefer',
  cobbled_deepslate: 'Bruchtiefenschiefer',
  deepslate_brick: 'Tiefenschieferziegel',
  deepslate_bricks: 'Tiefenschieferziegel',
  deepslate_tile: 'Tiefenschieferfliesen',
  deepslate_tiles: 'Tiefenschieferfliesen',
  tuff: 'Tuffstein',
  tuff_brick: 'Tuffsteinziegel',
  tuff_bricks: 'Tuffsteinziegel',
  sandstone: 'Sandstein',
  basalt: 'Basalt',
  blackstone: 'Schwarzstein',
  prismarine: 'Prismarin',
  nether_brick: 'Netherziegel',
  nether_bricks: 'Netherziegel',
  end_stone: 'Endstein',
  end_stone_brick: 'Endsteinziegel',
  end_stone_bricks: 'Endsteinziegel',
  mud_brick: 'Schlammziegel',
  mud_bricks: 'Schlammziegel',
  purpur: 'Purpur',
  quartz: 'Quarz',
  quartz_bricks: 'Quarzziegel',
  blackstone_brick: 'Schwarzsteinziegel',
  blackstone_bricks: 'Schwarzsteinziegel',
  prismarine_brick: 'Prismarinziegel',
  prismarine_bricks: 'Prismarinziegel',
  resin_brick: 'Harzziegel',
  resin_bricks: 'Harzziegel',
  calcite: 'Kalzit',
};

const WORDS: Readonly<Record<string, string>> = {
  // ground and water
  air: 'Luft',
  cave_air: 'Luft',
  void_air: 'Luft',
  water: 'Wasser',
  lava: 'Lava',
  fire: 'Feuer',
  soul_fire: 'Seelenfeuer',
  bedrock: 'Grundgestein',
  grass_block: 'Grasblock',
  dirt: 'Erde',
  coarse_dirt: 'Grobe Erde',
  rooted_dirt: 'Wurzelerde',
  dirt_path: 'Trampelpfad',
  farmland: 'Ackerboden',
  podzol: 'Podsol',
  mycelium: 'Myzel',
  mud: 'Schlamm',
  clay: 'Ton',
  clay_ball: 'Tonklumpen',
  sand: 'Sand',
  red_sand: 'Roter Sand',
  gravel: 'Kies',
  flint: 'Feuerstein',
  snow: 'Schnee',
  snow_block: 'Schneeblock',
  ice: 'Eis',
  packed_ice: 'Packeis',
  blue_ice: 'Blaueis',
  obsidian: 'Obsidian',
  crying_obsidian: 'Weinender Obsidian',
  glass: 'Glas',
  glass_pane: 'Glasscheibe',
  tinted_glass: 'Getöntes Glas',
  terracotta: 'Keramik',
  moss_block: 'Moosblock',
  netherrack: 'Netherrack',
  nether_portal: 'Netherportal',
  end_portal: 'Endportal',
  soul_sand: 'Seelensand',
  soul_soil: 'Seelenerde',
  magma_block: 'Magmablock',
  glowstone: 'Glowstone',
  sea_lantern: 'Seelaterne',
  ancient_debris: 'Antiker Schrott',
  nether_gold_ore: 'Nethergolderz',
  nether_quartz_ore: 'Netherquarzerz',
  raw_iron: 'Roheisen',
  raw_gold: 'Rohgold',
  raw_copper: 'Rohkupfer',
  spawner: 'Spawner',
  bamboo: 'Bambus',
  // plants
  short_grass: 'Gras',
  tall_grass: 'Hohes Gras',
  fern: 'Farn',
  large_fern: 'Großer Farn',
  dead_bush: 'Toter Busch',
  vine: 'Ranken',
  lily_pad: 'Seerosenblatt',
  dandelion: 'Löwenzahn',
  poppy: 'Mohn',
  sunflower: 'Sonnenblume',
  sugar_cane: 'Zuckerrohr',
  cactus: 'Kaktus',
  kelp: 'Seetang',
  kelp_plant: 'Seetang',
  seagrass: 'Seegras',
  pumpkin: 'Kürbis',
  carved_pumpkin: 'Geschnitzter Kürbis',
  jack_o_lantern: 'Kürbislaterne',
  melon: 'Melone',
  melon_slice: 'Melonenscheibe',
  wheat: 'Weizen',
  wheat_seeds: 'Weizenkörner',
  carrots: 'Karotten',
  carrot: 'Karotte',
  potatoes: 'Kartoffeln',
  potato: 'Kartoffel',
  baked_potato: 'Ofenkartoffel',
  beetroots: 'Rote Beten',
  beetroot: 'Rote Bete',
  nether_wart: 'Netherwarze',
  brown_mushroom: 'Brauner Pilz',
  red_mushroom: 'Roter Pilz',
  cobweb: 'Spinnennetz',
  hay_block: 'Strohballen',
  // things in a house
  chest: 'Truhe',
  trapped_chest: 'Redstone-Truhe',
  ender_chest: 'Endertruhe',
  copper_chest: 'Kupfertruhe',
  barrel: 'Fass',
  furnace: 'Ofen',
  blast_furnace: 'Schmelzofen',
  smoker: 'Räucherofen',
  crafting_table: 'Werkbank',
  crafter: 'Crafter',
  smithing_table: 'Schmiedetisch',
  stonecutter: 'Steinsäge',
  grindstone: 'Schleifstein',
  anvil: 'Amboss',
  chipped_anvil: 'Angeschlagener Amboss',
  damaged_anvil: 'Beschädigter Amboss',
  enchanting_table: 'Zaubertisch',
  brewing_stand: 'Braustand',
  cauldron: 'Kessel',
  bookshelf: 'Bücherregal',
  chiseled_bookshelf: 'Geschnitztes Bücherregal',
  lectern: 'Lesepult',
  loom: 'Webstuhl',
  composter: 'Komposter',
  jukebox: 'Plattenspieler',
  note_block: 'Notenblock',
  shulker_box: 'Shulkerkiste',
  beacon: 'Leuchtfeuer',
  conduit: 'Aquisator',
  bell: 'Glocke',
  ladder: 'Leiter',
  scaffolding: 'Gerüst',
  torch: 'Fackel',
  wall_torch: 'Fackel',
  soul_torch: 'Seelenfackel',
  soul_wall_torch: 'Seelenfackel',
  redstone_torch: 'Redstone-Fackel',
  redstone_wall_torch: 'Redstone-Fackel',
  lantern: 'Laterne',
  soul_lantern: 'Seelenlaterne',
  campfire: 'Lagerfeuer',
  soul_campfire: 'Seelenlagerfeuer',
  candle: 'Kerze',
  flower_pot: 'Blumentopf',
  decorated_pot: 'Verzierter Krug',
  item_frame: 'Rahmen',
  glow_item_frame: 'Leuchtrahmen',
  painting: 'Gemälde',
  armor_stand: 'Rüstungsständer',
  sponge: 'Schwamm',
  wet_sponge: 'Nasser Schwamm',
  slime_block: 'Schleimblock',
  honey_block: 'Honigblock',
  end_rod: 'Endstab',
  dragon_egg: 'Drachenei',
  // redstone
  tnt: 'TNT',
  tnt_minecart: 'TNT-Lore',
  hopper: 'Trichter',
  dispenser: 'Werfer',
  dropper: 'Spender',
  observer: 'Beobachter',
  piston: 'Kolben',
  sticky_piston: 'Klebriger Kolben',
  lever: 'Hebel',
  repeater: 'Redstone-Verstärker',
  comparator: 'Redstone-Komparator',
  redstone_wire: 'Redstone-Leitung',
  redstone_lamp: 'Redstone-Lampe',
  daylight_detector: 'Tageslichtsensor',
  target: 'Zielblock',
  tripwire_hook: 'Haken',
  rail: 'Schiene',
  powered_rail: 'Antriebsschiene',
  detector_rail: 'Sensorschiene',
  activator_rail: 'Aktivierungsschiene',
  light_weighted_pressure_plate: 'Feinwägeplatte',
  heavy_weighted_pressure_plate: 'Grobwägeplatte',
  // items
  stick: 'Stock',
  string: 'Faden',
  feather: 'Feder',
  bone: 'Knochen',
  bone_meal: 'Knochenmehl',
  bone_block: 'Knochenblock',
  charcoal: 'Holzkohle',
  gunpowder: 'Schwarzpulver',
  leather: 'Leder',
  paper: 'Papier',
  book: 'Buch',
  writable_book: 'Buch und Feder',
  written_book: 'Beschriebenes Buch',
  enchanted_book: 'Verzaubertes Buch',
  name_tag: 'Namensschild',
  lead: 'Leine',
  saddle: 'Sattel',
  map: 'Leere Karte',
  filled_map: 'Karte',
  compass: 'Kompass',
  clock: 'Uhr',
  shears: 'Schere',
  flint_and_steel: 'Feuerzeug',
  fire_charge: 'Feuerkugel',
  fishing_rod: 'Angel',
  crossbow: 'Armbrust',
  trident: 'Dreizack',
  mace: 'Streitkolben',
  shield: 'Schild',
  elytra: 'Elytren',
  totem_of_undying: 'Totem der Unsterblichkeit',
  firework_rocket: 'Feuerwerksrakete',
  bucket: 'Eimer',
  lava_bucket: 'Lavaeimer',
  milk_bucket: 'Milcheimer',
  powder_snow_bucket: 'Pulverschneeeimer',
  glass_bottle: 'Glasflasche',
  potion: 'Trank',
  splash_potion: 'Wurftrank',
  lingering_potion: 'Verweiltrank',
  experience_bottle: 'Erfahrungsfläschchen',
  golden_apple: 'Goldener Apfel',
  enchanted_golden_apple: 'Verzauberter goldener Apfel',
  golden_carrot: 'Goldene Karotte',
  beef: 'Rohes Rindfleisch',
  porkchop: 'Rohes Schweinefleisch',
  cooked_porkchop: 'Gebratenes Schweinefleisch',
  mutton: 'Rohes Hammelfleisch',
  cooked_mutton: 'Gebratenes Hammelfleisch',
  chicken: 'Huhn',
  cooked_chicken: 'Gebratenes Hühnchen',
  rotten_flesh: 'Verrottetes Fleisch',
  egg: 'Ei',
  snowball: 'Schneeball',
  slime_ball: 'Schleimball',
  ender_eye: 'Enderauge',
  end_crystal: 'Enderkristall',
  blaze_rod: 'Lohenrute',
  blaze_powder: 'Lohenstaub',
  ghast_tear: 'Ghastträne',
  nether_star: 'Netherstern',
  netherite_scrap: 'Netheritplatten',
  netherite_upgrade_smithing_template: 'Netheritaufwertung',
  lapis_lazuli: 'Lapislazuli',
  quartz: 'Netherquarz',
  amethyst_shard: 'Amethystscherbe',
  sugar: 'Zucker',
  cookie: 'Keks',
  cake: 'Kuchen',
  // creatures and vehicles
  player: 'Spieler',
  cow: 'Kuh',
  mooshroom: 'Mooshroom',
  pig: 'Schwein',
  sheep: 'Schaf',
  goat: 'Ziege',
  rabbit: 'Kaninchen',
  horse: 'Pferd',
  donkey: 'Esel',
  mule: 'Maultier',
  llama: 'Lama',
  camel: 'Dromedar',
  wolf: 'Wolf',
  cat: 'Katze',
  ocelot: 'Ozelot',
  fox: 'Fuchs',
  parrot: 'Papagei',
  bee: 'Biene',
  turtle: 'Schildkröte',
  frog: 'Frosch',
  axolotl: 'Axolotl',
  squid: 'Tintenfisch',
  bat: 'Fledermaus',
  villager: 'Dorfbewohner',
  wandering_trader: 'Fahrender Händler',
  iron_golem: 'Eisengolem',
  snow_golem: 'Schneegolem',
  allay: 'Hilfsgeist',
  zombie: 'Zombie',
  zombie_villager: 'Zombiedorfbewohner',
  husk: 'Wüstenzombie',
  drowned: 'Ertrunkener',
  skeleton: 'Skelett',
  stray: 'Eiswanderer',
  creeper: 'Creeper',
  spider: 'Spinne',
  cave_spider: 'Höhlenspinne',
  enderman: 'Enderman',
  witch: 'Hexe',
  slime: 'Schleim',
  phantom: 'Phantom',
  blaze: 'Lohe',
  ghast: 'Ghast',
  piglin: 'Piglin',
  zombified_piglin: 'Zombifizierter Piglin',
  wither: 'Wither',
  wither_skeleton: 'Witherskelett',
  ender_dragon: 'Enderdrache',
  boat: 'Boot',
  minecart: 'Lore',
  chest_minecart: 'Güterlore',
  hopper_minecart: 'Trichterlore',
  furnace_minecart: 'Antriebslore',
};

/** The longest start of `id` that is a key of `table`, with what follows it. */
function split(id: string, table: Readonly<Record<string, string>>): [start: string, rest: string] | null {
  for (let cut = id.lastIndexOf('_'); cut > 0; cut = id.lastIndexOf('_', cut - 1)) {
    const start = id.slice(0, cut);
    if (start in table) return [start, id.slice(cut + 1)];
  }
  return null;
}

const small = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
/** "Redstone-" + "erz" is written "Redstone-Erz". */
const join = (start: string, end: string): string =>
  start.endsWith('-') ? start + end.charAt(0).toUpperCase() + end.slice(1) : start + end;

function wooden(id: string): string | null {
  const stripped = id.startsWith('stripped_');
  const parts = split(stripped ? id.slice('stripped_'.length) : id, WOODS);
  if (!parts) return null;
  const [kind, rest] = parts;
  const wood = WOODS[kind] ?? '';
  const tree = TREE[rest];
  if (tree) {
    const name = wood + tree;
    if (!stripped) return name;
    return `${tree === 'holz' ? 'Entrindetes' : tree === 'hyphen' ? 'Entrindete' : 'Entrindeter'} ${name}`;
  }
  const made = TIMBER[rest];
  return made ? `${wood}${NO_TREE.has(kind) ? '' : 'holz'}${made}` : null;
}

function coloured(id: string): string | null {
  const parts = split(id, COLOURS);
  // "light_gray_wool" must not be read as the colour "light" of something.
  const thing = parts ? COLOURED[parts[1]] : undefined;
  if (!parts || !thing) return null;
  const colour = COLOURS[parts[0]] ?? '';
  if (colour === 'Magenta' || colour === 'Rosa') return `${colour} ${thing[1]}`;
  return `${colour === 'Orange' ? 'Orang' : colour}${thing[0]} ${thing[1]}`;
}

function stony(id: string): string | null {
  if (id in STONES) return STONES[id] ?? null;
  const parts = split(id, STONES);
  const shape = parts ? SHAPES[parts[1]] : undefined;
  if (parts && shape) return `${STONES[parts[0]]}${shape}`;
  const first = id.slice(0, id.indexOf('_'));
  const before = BEFORE[first];
  const rest = before ? stony(id.slice(first.length + 1)) : null;
  if (!before || !rest) return null;
  // With a shape the adjective would need the gender of the shape: "Bruchsteinstufe (bemoost)".
  if (/(stufe|treppe|mauer|platte|knopf)$/.test(rest))
    return `${rest} (${small(before[1]).replace(/e$/, '')})`;
  return `${/(ziegel|steine|fliesen)$/.test(rest) ? before[1] : before[0]} ${rest}`;
}

function made(id: string): string | null {
  if (id.startsWith('deepslate_') && id.endsWith('_ore')) {
    const ore = made(id.slice('deepslate_'.length));
    return ore ? `Tiefenschiefer-${ore}` : null;
  }
  const parts = split(id, MATERIALS);
  const end = parts ? GEAR[parts[1]] : undefined;
  return parts && end ? join(MATERIALS[parts[0]] ?? '', end) : null;
}

/** "Kupfertreppe" with "oxidiert", and "Kupfertreppe (oxidiert)" with "gewachst". */
const note = (name: string, more: string): string =>
  name.endsWith(')') ? `${name.slice(0, -1)}, ${more})` : `${name} (${more})`;

/** Kinds that differ from another block only in one word: waxed, rusty, red, in a pot. */
function kindOf(id: string): string | null {
  const first = id.slice(0, id.indexOf('_'));
  const rest = id.slice(first.length + 1);
  const with_ = (base: string, more: string): string | null => {
    const name = germanName(base);
    return name ? note(name, more) : null;
  };
  if (first === 'waxed') return with_(rest, 'gewachst');
  if (RUST[first]) return with_(rest, RUST[first] ?? '');
  if (first === 'potted') {
    const plant = germanName(rest);
    return plant ? `${plant} im Topf` : null;
  }
  if (id === 'red_sandstone') return 'Roter Sandstein';
  if (id.includes('red_sandstone')) return with_(id.replace('red_', ''), 'rot');
  if (id.startsWith('red_nether_brick_')) return with_(rest, 'rot');
  if (id.startsWith('dark_prismarine_')) return with_(rest, 'dunkel');
  return null;
}

function coral(id: string): string | null {
  const [, dead, kind, rest] = /^(dead_)?([a-z]+)_coral(?:_(block|fan|wall_fan))?$/.exec(id) ?? [];
  const start = CORALS[kind ?? ''];
  if (!start) return null;
  const [name, ending] = !rest
    ? [`${start}koralle`, 'e']
    : [`${start}korallen${rest === 'block' ? 'block' : 'fächer'}`, 'er'];
  return dead ? `Abgestorben${ending} ${name}` : name;
}

/** Eggs, records, patterns, heads on a wall, cakes with a candle. */
function special(id: string): string | null {
  if (id.endsWith('_spawn_egg')) {
    const creature = germanName(id.slice(0, -'_spawn_egg'.length));
    return creature ? `Spawn-Ei (${creature})` : null;
  }
  if (id.startsWith('music_disc_'))
    return `Schallplatte „${id.slice('music_disc_'.length).replaceAll('_', ' ')}“`;
  for (const [ending, name] of PATTERNS)
    if (id.endsWith(ending)) return `${name} (${id.slice(0, -ending.length).replaceAll('_', ' ')})`;
  if (/_wall_(head|skull)$/.test(id)) return germanName(id.replace('_wall', ''));
  if (id.endsWith('_candle_cake')) {
    const colour = COLOURS[id.slice(0, -'_candle_cake'.length)];
    return colour ? `Kuchen mit Kerze (${small(colour)})` : null;
  }
  return null;
}

/** The German name of `oak_stairs`, or null when no rule covers it. */
export function germanName(id: string): string | null {
  return (
    WORDS[id] ??
    RARE_WORDS[id] ??
    kindOf(id) ??
    wooden(id) ??
    coloured(id) ??
    stony(id) ??
    made(id) ??
    coral(id) ??
    special(id)
  );
}
