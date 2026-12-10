// Mock data of SERVER_PANEL.exe (PLAN 9.14): console pool, files, NBT, backups, schedules.
import { CLIENT_VERSION, PLAYERS, PLUGIN_NAME, SERVER_NAME } from '@/config/brand';
import { at, CASE_DAY_START, DAY_MS } from '../time';
import type {
  Backup,
  ConsoleLevel,
  ConsoleTemplate,
  FileNode,
  MetricPoint,
  NbtNode,
  NbtType,
  Schedule,
  ServerInfo,
} from '../types';
import { CONFIG_YML } from './configYml.generated';
import { ONLINE_PLAYERS, SERVER_SLOTS } from './lockdown';
import { MOCK_NOW, PLAYER_LIST, playerByName } from './players';
import { createRng } from './rng';

const V = `[${PLUGIN_NAME}]`;
const line = (level: ConsoleLevel, text: string, weight = 1): ConsoleTemplate => ({ level, text, weight });

/** At least 40 templates (PLAN 9.14); `{p}` is an online player, `{n}` a small number. */
export const CONSOLE_TEMPLATES: readonly ConsoleTemplate[] = [
  line('chat', '<{p}> hat jemand noch Eichenholz übrig?'),
  line('chat', '<{p}> bin gleich am Marktplatz'),
  line('chat', '<{p}> wer kommt mit in die Mine?'),
  line('chat', '<{p}> danke fürs Brot!'),
  line('chat', '<{p}> mein Hafen ist fast fertig'),
  line('chat', '<{p}> brauche noch zwei Eisenbarren'),
  line('chat', '<{p}> gute Nacht zusammen'),
  line('chat', '<{p}> wo war nochmal der Spawn?'),
  line('chat', '<{p}> schaut euch den Leuchtturm an'),
  line('chat', '<{p}> ich pflanze heute Weizen nach'),
  line('chat', '<{p}> tausche Kohle gegen Kupfer'),
  line('chat', '<{p}> der Fluss ist endlich überbrückt'),
  line('info', '{p} hat den Fortschritt [Steinzeit] erzielt'),
  line('info', '{p} hat den Fortschritt [Heiße Ware] erzielt', 0.5),
  line('info', '{p} hat den Fortschritt [Bäckermeister] erzielt', 0.5),
  line('info', 'Saved the game'),
  line('info', "Saving chunks for level 'world'"),
  line('info', "Saving chunks for level 'world_nether'", 0.6),
  line('info', 'ThreadedAnvilChunkStorage (world): All chunks are saved'),
  line('info', '[Autosave] Welt gesichert in {n}{n} ms'),
  line('info', '{p} lost connection: Disconnected', 0.3),
  line('info', '{p} joined the game', 0.3),
  line('info', 'Villager-Handel abgeschlossen bei {p}', 0.6),
  line('info', '{n} Chunks entladen (world)'),
  line('info', '{n}{n} Entities in world_nether', 0.6),
  line('info', 'Garbage Collection: {n}{n} ms Pause'),
  line('info', 'Keepalive von {p}: {n}{n} ms'),
  line('info', 'Spawn-Chunks bleiben geladen (world)', 0.5),
  line('warn', "Can't keep up! Is the server overloaded? Running {n}{n}{n} ms or {n} ticks behind", 0.25),
  line('warn', '{p} moved too quickly!', 0.4),
  line('warn', 'Trichter-Kette bei -112, 63, 40 arbeitet am Limit', 0.3),
  line('warn', 'Chunk (8, -2) brauchte {n}{n} ms zum Laden', 0.4),
  line('error', 'Could not pass event InventoryClickEvent to DekoPlugin v0.3 (Vorschau)', 0.12),
  line('plugin', `${V} {n} Container-Zugriffe protokolliert`),
  line('plugin', `${V} {n}{n} Bewegungspunkte geschrieben`),
  line('plugin', `${V} Inventar-Snapshot für {p} gespeichert`),
  line('plugin', `${V} DNA vergeben: Diamantspitzhacke (#DNA-6041{n})`, 0.5),
  line('plugin', `${V} Charge erfasst: {n}{n}× Eisenbarren`, 0.6),
  line('plugin', `${V} Chat-Zeile protokolliert ({p})`),
  line('plugin', `${V} Radar-Abfrage in {n} ms beantwortet`, 0.6),
  line('plugin', `${V} Warteschlange leer, {n}{n} Ereignisse geschrieben`),
  line('plugin', `${V} Watchlist: ${PLAYERS.suspect} bewegt sich (Oberwelt)`, 0.4),
  line('plugin', `${V} Voice-Metadaten: {p} spricht {n} s`, 0.5),
  line('plugin', `${V} Datenbank-Latenz {n} ms`),
];

const ONLINE_NAMES = ONLINE_PLAYERS.map((row) => row.player.name);

function buildHistory(): ServerInfo['history'] {
  const rng = createRng(41);
  const rows: ServerInfo['history'] = [];
  let time = MOCK_NOW - 95 * 1000;
  while (time < MOCK_NOW - 2000) {
    const template = rng.pick(CONSOLE_TEMPLATES);
    if (template.weight >= 0.5 && template.level !== 'error') {
      rows.push({
        at: time,
        level: template.level,
        text: template.text
          .replace(/\{p\}/g, () => rng.pick(ONLINE_NAMES))
          .replace(/\{n\}/g, () => String(rng.int(1, 9))),
      });
    }
    time += rng.int(1500, 4200);
  }
  return rows;
}

export const SERVER_INFO: ServerInfo = {
  name: SERVER_NAME,
  version: `Paper ${CLIENT_VERSION} (Mock)`,
  uptimeMs: ((3 * 24 + 14) * 3600 + 22 * 60 + 7) * 1000,
  slots: SERVER_SLOTS,
  ramMaxMb: 8192,
  worlds: [
    { name: 'world', sizeMb: 1412, chunks: 1184, entities: 642 },
    { name: 'world_nether', sizeMb: 318, chunks: 96, entities: 71 },
    { name: 'world_the_end', sizeMb: 54, chunks: 0, entities: 0 },
  ],
  history: buildHistory(),
  templates: [...CONSOLE_TEMPLATES],
  online: ONLINE_NAMES,
};

/** Four minutes of history, one point every two seconds (PLAN 9.14 "Ressourcen"). */
export const METRIC_STEP_MS = 2000;
export const METRIC_POINTS = 120;

export function nextMetric(previous: MetricPoint | null, time: number, random: () => number): MetricPoint {
  const drift = (value: number, target: number, spread: number, pull = 0.12): number =>
    value + (target - value) * pull + (random() - 0.5) * spread;
  const p = previous ?? {
    at: time,
    cpu: 38,
    ramMb: 5222,
    tps: 19.9,
    players: ONLINE_NAMES.length,
    netInKb: 42,
    netOutKb: 118,
    chunks: 1280,
    entities: 713,
  };
  return {
    at: time,
    cpu: Math.min(96, Math.max(8, drift(p.cpu, 38, 9))),
    ramMb: Math.min(7900, Math.max(3800, drift(p.ramMb, 5222, 90, 0.05))),
    tps: Math.min(20, Math.max(17.5, drift(p.tps, 19.9, 0.18, 0.3))),
    players: ONLINE_NAMES.length,
    netInKb: Math.max(4, drift(p.netInKb, 42, 14)),
    netOutKb: Math.max(10, drift(p.netOutKb, 118, 30)),
    chunks: Math.round(Math.max(900, drift(p.chunks, 1280, 10))),
    entities: Math.round(Math.max(300, drift(p.entities, 713, 12))),
  };
}

export function buildMetricHistory(): MetricPoint[] {
  const rng = createRng(42);
  const points: MetricPoint[] = [];
  let previous: MetricPoint | null = null;
  for (let i = METRIC_POINTS - 1; i >= 0; i -= 1) {
    previous = nextMetric(previous, MOCK_NOW - i * METRIC_STEP_MS, rng.next);
    points.push(previous);
  }
  // The header of the panel shows these values at mock-now (PLAN 9.14).
  const last = points[points.length - 1];
  if (last) Object.assign(last, { cpu: 38, ramMb: 5222, tps: 19.9 });
  return points;
}

// ---- files ------------------------------------------------------------------------------------
const KB = 1024;
const MB = 1024 * KB;
const suspect = playerByName(PLAYERS.suspect);

const SERVER_PROPERTIES = `#Minecraft server properties (Mock)
#Mon Dec 07 03:00:14 CET 2026
motd=${SERVER_NAME} \\u2013 Vanilla mit Herz
server-port=25565
max-players=${SERVER_SLOTS}
online-mode=true
white-list=true
enforce-whitelist=true
difficulty=normal
gamemode=survival
hardcore=false
pvp=true
view-distance=10
simulation-distance=8
spawn-protection=16
level-name=world
level-seed=88492
allow-nether=true
allow-flight=false
enable-command-block=false
max-tick-time=60000
`;

const PAPER_GLOBAL = `# Paper global configuration (Mock)
_version: 29
chunk-loading-basic:
  autoconfig-send-distance: true
  player-max-chunk-load-rate: 100.0
timings:
  enabled: false
watchdog:
  early-warning-delay: 10000
  early-warning-every: 5000
messages:
  kick:
    connection-throttle: Bitte warte kurz, bevor du dich erneut verbindest.
    flying-player: Fliegen ist auf diesem Server nicht erlaubt.
`;

const staffEntry = (name: string, level: number): string =>
  `  {\n    "uuid": "${playerByName(name).uuid}",\n    "name": "${name}",\n    "level": ${level},\n    "bypassesPlayerLimit": true\n  }`;
const OPS_JSON = `[\n${staffEntry(PLAYERS.admin, 4)}\n]\n`;
const WHITELIST_JSON = `[\n${PLAYER_LIST.filter((p) => !p.banned)
  .map((p) => `  { "uuid": "${p.uuid}", "name": "${p.name}" }`)
  .join(',\n')}\n]\n`;

const LATEST_LOG = SERVER_INFO.history
  .map((row) => {
    const d = new Date(row.at + 3600000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    const ss = String(d.getUTCSeconds()).padStart(2, '0');
    const level = row.level === 'warn' ? 'WARN' : row.level === 'error' ? 'ERROR' : 'INFO';
    return `[${hh}:${mm}:${ss} ${level}]: ${row.text}`;
  })
  .join('\n');

export const TEXT_FILES: Readonly<Record<string, string>> = {
  'server.properties': SERVER_PROPERTIES,
  'ops.json': OPS_JSON,
  'whitelist.json': WHITELIST_JSON,
  'paper-global.yml': PAPER_GLOBAL,
  [`plugins/${PLUGIN_NAME}/config.yml`]: CONFIG_YML,
  'logs/latest.log': `${LATEST_LOG}\n`,
};

const NIGHT = at(3, 0, 14);
const day = (offset: number, h = 3, m = 0, s = 12): number =>
  CASE_DAY_START - offset * DAY_MS + (h * 3600 + m * 60 + s) * 1000;

function file(
  path: string,
  kind: FileNode['kind'],
  sizeBytes: number,
  modifiedAt: number,
  mode = 'rw-r--r--',
): FileNode {
  return { path, name: path.split('/').pop() ?? path, kind, sizeBytes, modifiedAt, mode };
}
function dir(path: string, children: FileNode[], modifiedAt = NIGHT): FileNode {
  return {
    path,
    name: path.split('/').pop() ?? path,
    kind: 'dir',
    sizeBytes: children.reduce((sum, child) => sum + child.sizeBytes, 0),
    modifiedAt,
    mode: 'rwxr-xr-x',
    children,
  };
}
const text = (path: string, modifiedAt: number): FileNode =>
  file(path, 'text', new TextEncoder().encode(TEXT_FILES[path] ?? '').length, modifiedAt);

const playerData = (worldDir: string): FileNode =>
  dir(
    `${worldDir}/playerdata`,
    ONLINE_PLAYERS.map((row, i) =>
      file(
        `${worldDir}/playerdata/${row.player.uuid}.dat`,
        'nbt',
        4200 + i * 317,
        MOCK_NOW - (i + 1) * 61000,
      ),
    ),
    MOCK_NOW - 61000,
  );

export const BACKUP_NAMES = Array.from({ length: 6 }, (_, i) => {
  const d = new Date(CASE_DAY_START - i * DAY_MS + 3600000 * 2);
  return `backup-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}-0300.zip`;
});
const BACKUP_SIZES_GB = [1.84, 1.83, 1.81, 1.8, 1.78, 1.77];

const MANUAL_BACKUP: Backup = {
  id: 'vor-rollback-test.zip',
  name: 'vor-rollback-test.zip',
  at: day(2, 16, 41, 8),
  sizeGb: 1.8,
  kind: 'manual',
  status: 'ok',
};

export const BACKUPS: readonly Backup[] = [
  ...BACKUP_NAMES.map((name, i): Backup => ({
    id: name,
    name,
    at: day(i),
    sizeGb: BACKUP_SIZES_GB[i] ?? 1.75,
    kind: 'auto',
    status: 'ok',
  })),
  MANUAL_BACKUP,
].sort((a, b) => b.at - a.at);

export const FILE_TREE: FileNode = dir('', [
  dir('world', [
    file('world/level.dat', 'nbt', 2890, MOCK_NOW - 46000),
    playerData('world'),
    dir('world/region', [
      file('world/region/r.0.-1.mca', 'binary', 8.4 * MB, MOCK_NOW - 46000, 'rw-r--r--'),
      file('world/region/r.0.0.mca', 'binary', 11.2 * MB, MOCK_NOW - 46000),
      file('world/region/r.-1.0.mca', 'binary', 6.9 * MB, MOCK_NOW - 3 * 3600000),
    ]),
  ]),
  dir('world_nether', [file('world_nether/level.dat', 'nbt', 1420, MOCK_NOW - 46000)], MOCK_NOW - 46000),
  dir('world_the_end', [file('world_the_end/level.dat', 'nbt', 1388, day(3, 21, 14, 2))], day(3, 21, 14, 2)),
  dir('plugins', [
    dir(`plugins/${PLUGIN_NAME}`, [
      text(`plugins/${PLUGIN_NAME}/config.yml`, day(1, 18, 22, 40)),
      file(`plugins/${PLUGIN_NAME}/data.db`, 'binary', 412 * MB, MOCK_NOW - 4000),
    ]),
  ]),
  dir('logs', [
    text('logs/latest.log', MOCK_NOW - 2000),
    file('logs/2026-12-06-1.log.gz', 'binary', 184 * KB, day(1, 23, 59, 58)),
  ]),
  dir(
    'backups',
    BACKUPS.map((backup) => file(`backups/${backup.name}`, 'binary', backup.sizeGb * 1024 * MB, backup.at)),
  ),
  dir('crash-reports', [], day(9, 14, 2, 11)),
  text('server.properties', NIGHT),
  text('ops.json', day(12, 20, 5, 0)),
  text('whitelist.json', day(4, 19, 30, 21)),
  text('paper-global.yml', day(30, 11, 12, 9)),
]);

export const SCHEDULES: readonly Schedule[] = [
  { id: 'backup', time: '03:00', enabled: true },
  { id: 'cleanup', time: '03:30', enabled: true },
  { id: 'restart', time: '04:00', enabled: true },
];

// ---- NBT ----------------------------------------------------------------------------------------
let nbtCounter = 0;
const nbt = (name: string, type: NbtType, value?: string, children?: NbtNode[]): NbtNode => {
  nbtCounter += 1;
  return { id: `n${nbtCounter}`, name, type, value, children };
};
const slotItem = (slot: number, id: string, count: number, extra: NbtNode[] = []): NbtNode =>
  nbt(`[${slot}]`, 'compound', undefined, [
    nbt('Slot', 'byte', String(slot)),
    nbt('id', 'string', id),
    nbt('count', 'int', String(count)),
    ...extra,
  ]);

/** The player file of SpielerX (PLAN 9.14, "NBT-Editor"). */
function suspectNbt(): NbtNode {
  return nbt(`${suspect.uuid}.dat`, 'compound', undefined, [
    nbt('DataVersion', 'int', '4189'),
    nbt('Pos', 'list', undefined, [
      nbt('[0]', 'double', '14.0'),
      nbt('[1]', 'double', '70.0'),
      nbt('[2]', 'double', '-41.0'),
    ]),
    nbt('Rotation', 'list', undefined, [nbt('[0]', 'float', '-92.4'), nbt('[1]', 'float', '8.1')]),
    nbt('Dimension', 'string', 'minecraft:overworld'),
    nbt('Health', 'float', '20.0'),
    nbt('foodLevel', 'int', '20'),
    nbt('foodSaturationLevel', 'float', '4.2'),
    nbt('XpLevel', 'int', '17'),
    nbt('XpP', 'float', '0.38'),
    nbt('playerGameType', 'int', '0'),
    nbt('OnGround', 'byte', '1'),
    nbt('Fire', 'short', '-20'),
    nbt('SelectedItemSlot', 'int', '0'),
    nbt('UUID', 'int_array', '[2082364048, 992825194, -1639904117, 711745299]'),
    nbt('LastDeathLocation', 'compound', undefined, [
      nbt('dimension', 'string', 'minecraft:overworld'),
      nbt('pos', 'int_array', '[61, 11, -88]'),
    ]),
    nbt('bukkit', 'compound', undefined, [
      nbt('firstPlayed', 'long', '1789396212000'),
      nbt('lastPlayed', 'long', '1796667630000'),
      nbt('lastKnownName', 'string', PLAYERS.suspect),
    ]),
    nbt('Inventory', 'list', undefined, [
      slotItem(0, 'minecraft:diamond_pickaxe', 1, [
        nbt('components', 'compound', undefined, [
          nbt('minecraft:damage', 'int', '212'),
          nbt('minecraft:enchantments', 'compound', undefined, [
            nbt('minecraft:efficiency', 'int', '3'),
            nbt('minecraft:unbreaking', 'int', '2'),
          ]),
          nbt('minecraft:custom_data', 'compound', undefined, [
            nbt('PublicBukkitValues', 'compound', undefined, [nbt('vaultlog:dna', 'string', 'DNA-60417')]),
          ]),
        ]),
      ]),
      slotItem(1, 'minecraft:iron_sword', 1, [
        nbt('components', 'compound', undefined, [nbt('minecraft:damage', 'int', '41')]),
      ]),
      slotItem(2, 'minecraft:torch', 37),
      slotItem(3, 'minecraft:bread', 12),
      slotItem(4, 'minecraft:cobblestone', 64),
      slotItem(5, 'minecraft:oak_planks', 48),
      slotItem(8, 'minecraft:water_bucket', 1),
      slotItem(9, 'minecraft:iron_ingot', 19),
      slotItem(10, 'minecraft:coal', 33),
      slotItem(17, 'minecraft:redstone', 14),
      slotItem(103, 'minecraft:iron_helmet', 1),
      slotItem(102, 'minecraft:iron_chestplate', 1),
    ]),
    nbt('EnderItems', 'list', undefined, [
      slotItem(0, 'minecraft:diamond', 3),
      slotItem(1, 'minecraft:emerald', 9),
    ]),
    nbt('recipeBook', 'compound', undefined, [
      nbt('isGuiOpen', 'byte', '0'),
      nbt('isFilteringCraftable', 'byte', '1'),
    ]),
    nbt('SeenCredits', 'byte', '0'),
    nbt('Score', 'int', '1904'),
    nbt('SleepTimer', 'short', '0'),
    nbt('abilities', 'compound', undefined, [
      nbt('flying', 'byte', '0'),
      nbt('mayfly', 'byte', '0'),
      nbt('walkSpeed', 'float', '0.1'),
      nbt('flySpeed', 'float', '0.05'),
    ]),
    nbt('Attributes', 'byte_array', '[4 Bytes]'),
    nbt('SpawnTimes', 'long_array', '[1796667630000, 1796583044118]'),
  ]);
}

function genericPlayerNbt(fileName: string, seed: number): NbtNode {
  const rng = createRng(500 + seed);
  return nbt(fileName, 'compound', undefined, [
    nbt('DataVersion', 'int', '4189'),
    nbt('Pos', 'list', undefined, [
      nbt('[0]', 'double', `${rng.int(-300, 240)}.5`),
      nbt('[1]', 'double', `${rng.int(60, 80)}.0`),
      nbt('[2]', 'double', `${rng.int(-80, 240)}.5`),
    ]),
    nbt('Health', 'float', `${rng.int(12, 20)}.0`),
    nbt('foodLevel', 'int', String(rng.int(11, 20))),
    nbt('XpLevel', 'int', String(rng.int(2, 31))),
    nbt('playerGameType', 'int', '0'),
    nbt('Inventory', 'list', undefined, [
      slotItem(0, 'minecraft:stone_pickaxe', 1),
      slotItem(1, 'minecraft:bread', rng.int(2, 20)),
      slotItem(2, 'minecraft:torch', rng.int(4, 64)),
      slotItem(3, 'minecraft:oak_log', rng.int(4, 64)),
    ]),
  ]);
}

function levelNbt(fileName: string): NbtNode {
  return nbt(fileName, 'compound', undefined, [
    nbt('Data', 'compound', undefined, [
      nbt('LevelName', 'string', 'world'),
      nbt('DataVersion', 'int', '4189'),
      nbt('Difficulty', 'byte', '2'),
      nbt('hardcore', 'byte', '0'),
      nbt('DayTime', 'long', '48211740'),
      nbt('Time', 'long', '312889412'),
      nbt('SpawnX', 'int', '12'),
      nbt('SpawnY', 'int', '68'),
      nbt('SpawnZ', 'int', '-45'),
      nbt('raining', 'byte', '0'),
      nbt('GameRules', 'compound', undefined, [
        nbt('keepInventory', 'string', 'false'),
        nbt('doFireTick', 'string', 'true'),
        nbt('playersSleepingPercentage', 'string', '50'),
      ]),
    ]),
  ]);
}

export function nbtFor(path: string): NbtNode | null {
  const name = path.split('/').pop() ?? path;
  if (!name.endsWith('.dat')) return null;
  if (name === 'level.dat') return levelNbt(name);
  if (name.startsWith(suspect.uuid)) return suspectNbt();
  const index = ONLINE_PLAYERS.findIndex((row) => name.startsWith(row.player.uuid));
  return genericPlayerNbt(name, Math.max(0, index));
}
