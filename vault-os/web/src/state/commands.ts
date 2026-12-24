// (Opus 5.6) The commands of the console in SERVER_PANEL. They answer like a real server and
// change what the preview can change: players, whitelist, operators, inventories, programs.
import type { AppId } from '@/apps/registry';
import { fmtCoords, fmtDecimal } from '@/data/format';
import { getProvider } from '@/data/current';
import { ITEM_NAMES } from '@/data/items';
import type { ConsoleLevel, Player, Vec3 } from '@/data/types';
import { PLUGIN_NAME } from '@/config/brand';
import { de } from '@/i18n/de';
import { launch } from '@/os/launch';
import { useAdminStore } from './admin';
import { logAudit } from './audit';
import { giveItem } from './inventory';
import { ban, isBanned, kick, mute, pardon, useModerationStore, warn } from './moderation';
import { useServerStore } from './server';

const t = de.commands;

/** Names for Tab, and how each command is written. */
export const COMMAND_USAGE: Readonly<Record<string, string>> = {
  help: 'help',
  list: 'list',
  say: 'say <Text>',
  tell: 'tell <Spieler> <Text>',
  kick: 'kick <Spieler> [Grund]',
  ban: 'ban <Spieler> [Grund]',
  pardon: 'pardon <Spieler>',
  banlist: 'banlist',
  warn: 'warn <Spieler> [Grund]',
  mute: 'mute <Spieler> <Dauer> [Grund]',
  op: 'op <Spieler>',
  deop: 'deop <Spieler>',
  whitelist: 'whitelist list | add <Spieler> | remove <Spieler>',
  gamemode: 'gamemode <survival|creative|adventure|spectator> <Spieler>',
  tp: 'tp <Spieler> <Ziel>',
  give: 'give <Spieler> <Item> [Anzahl]',
  time: 'time query | time set <day|noon|night|midnight|Zahl>',
  weather: 'weather <clear|rain|thunder>',
  difficulty: 'difficulty [peaceful|easy|normal|hard]',
  'save-all': 'save-all',
  seed: 'seed',
  tps: 'tps',
  version: 'version',
  plugins: 'plugins',
  stop: 'stop',
  restart: 'restart',
  lockdown: 'lockdown',
  dna: 'dna [Item-ID]',
  rollback: 'rollback',
  inspect: 'inspect <x> <y> <z>',
  vanish: 'vanish',
  auth: 'auth',
};
export const COMMANDS = Object.keys(COMMAND_USAGE);

/** What Tab offers for the text typed so far: whole lines, best first. */
export function completeCommand(input: string, names: readonly string[]): string[] {
  const parts = input.replace(/^\//, '').split(' ');
  const last = parts[parts.length - 1] ?? '';
  const name = (parts[0] ?? '').toLowerCase();
  if (parts.length === 1) return COMMANDS.filter((entry) => entry.startsWith(name));
  const forms = (COMMAND_USAGE[name] ?? '')
    .split(' | ')
    .map((form) => (form.startsWith(name) ? form : `${name} ${form}`).split(' '));
  const words = forms.flatMap((form) => {
    // Every fixed word before the cursor has to match this form.
    if (parts.slice(1, -1).some((part, i) => /^[a-z]/.test(form[i + 1] ?? '') && form[i + 1] !== part))
      return [];
    const word = form[parts.length - 1];
    if (word === undefined) return [];
    if (word === '<Spieler>' || word === '<Ziel>') return names;
    if (word === '<Item>') return Object.keys(ITEM_NAMES);
    // Fixed words and choices like <clear|rain|thunder>; free text offers nothing.
    return word.includes('|') || !/^[<[]/.test(word) ? (word.match(/[a-z]+/g) ?? []) : [];
  });
  const head = parts.slice(0, -1).join(' ');
  return [...new Set(words)]
    .filter((word) => word.toLowerCase().startsWith(last.toLowerCase()))
    .map((word) => `${head} ${word}`);
}

const world = { ticks: 6000, difficulty: 'normal' };
const TIMES: Readonly<Record<string, number>> = { day: 1000, noon: 6000, night: 13000, midnight: 18000 };
const MODES = ['survival', 'creative', 'adventure', 'spectator'];
const LEVELS = ['peaceful', 'easy', 'normal', 'hard'];

export async function runCommand(text: string): Promise<void> {
  const [first = '', ...args] = text.replace(/^\//, '').split(/\s+/);
  const name = first.toLowerCase();
  const { push, info } = useServerStore.getState();
  const say = (line: string, level: ConsoleLevel = 'info'): void => push(level, line);
  const usage = (): void => say(t.usage(COMMAND_USAGE[name] ?? name), 'warn');
  const players = await getProvider().listPlayers();
  const online = info?.online ?? [];
  const find = (wanted: string | undefined): Player | null => {
    const player = players.find((entry) => entry.name.toLowerCase() === wanted?.toLowerCase());
    if (!player) say(wanted ? t.noPlayer(wanted) : t.usage(COMMAND_USAGE[name] ?? name), 'warn');
    return player ?? null;
  };
  const findOnline = (wanted: string | undefined): Player | null => {
    const player = find(wanted);
    if (player && !online.includes(player.name)) {
      say(t.notOnline(player.name), 'warn');
      return null;
    }
    return player;
  };
  const open = (app: AppId, params?: Record<string, string>, label: string = app): void => {
    say(t.opened(label.toUpperCase()));
    void launch(app, params);
  };
  const rest = (from: number): string => args.slice(from).join(' ');
  const mods = useModerationStore;

  switch (name) {
    case 'help':
    case '?':
      return say(t.help + COMMANDS.join(', '));
    case 'list':
      return say(de.panel.lines.list(online.length, info?.slots ?? 0, online.join(', ')));
    case 'say':
      if (!args.length) return usage();
      return say(t.said(rest(0)), 'chat');
    case 'tell':
    case 'msg':
    case 'w': {
      const player = findOnline(args[0]);
      if (!player) return undefined;
      return args.length > 1 ? say(t.told(player.name, rest(1)), 'chat') : usage();
    }
    case 'kick': {
      const player = findOnline(args[0]);
      if (player) kick(player, rest(1) || t.defaultReason);
      return undefined;
    }
    case 'ban': {
      const player = find(args[0]);
      if (!player) return undefined;
      if (isBanned(player)) return say(t.alreadyBanned(player.name), 'warn');
      return ban(player, rest(1) || t.defaultReason);
    }
    case 'pardon':
    case 'unban': {
      const player = find(args[0]);
      if (!player) return undefined;
      return isBanned(player) ? pardon(player) : say(t.notBanned(player.name), 'warn');
    }
    case 'banlist':
      return say(t.banlist(players.filter(isBanned).map((player) => player.name)));
    case 'warn': {
      const player = find(args[0]);
      if (player) warn(player, rest(1) || t.defaultReason);
      return undefined;
    }
    case 'mute': {
      const player = find(args[0]);
      if (!player) return undefined;
      return args[1] ? mute(player, args[1], rest(2) || t.defaultReason) : usage();
    }
    case 'op':
    case 'deop': {
      const player = find(args[0]);
      if (!player) return undefined;
      mods.setState((s) => ({ ops: { ...s.ops, [player.name]: name === 'op' } }));
      logAudit(de.audit.command, `${name} ${player.name}`);
      return say(t[name](player.name));
    }
    case 'whitelist': {
      const { whitelist } = mods.getState();
      const listed = players.filter((player) => whitelist[player.name] ?? !player.banned);
      if (args[0] === undefined || args[0] === 'list') return say(t.whitelist(listed.map((p) => p.name)));
      if (args[0] !== 'add' && args[0] !== 'remove') return usage();
      const player = find(args[1]);
      if (!player) return undefined;
      const added = args[0] === 'add';
      mods.setState((s) => ({ whitelist: { ...s.whitelist, [player.name]: added } }));
      logAudit(de.audit.command, `whitelist ${args[0]} ${player.name}`);
      return say(added ? t.whitelistAdded(player.name) : t.whitelistRemoved(player.name));
    }
    case 'gamemode': {
      const mode = MODES.find((entry) => entry === args[0]?.toLowerCase());
      if (!mode) return usage();
      const player = findOnline(args[1]);
      return player ? say(t.gamemode(player.name, mode)) : undefined;
    }
    case 'tp':
    case 'teleport': {
      const player = findOnline(args[0]);
      if (!player) return undefined;
      if (args.length < 2) return usage();
      const target = args.length >= 4 ? null : findOnline(args[1]);
      if (args.length < 4 && !target) return undefined;
      return say(t.teleported(player.name, target?.name ?? args.slice(1, 4).join(', ')));
    }
    case 'give': {
      const player = findOnline(args[0]);
      if (!player) return undefined;
      const type = (args[1] ?? '').toLowerCase().replace(/^minecraft:/, '');
      const item = ITEM_NAMES[type];
      const count = args[2] === undefined ? 1 : Number(args[2]);
      if (!item || !Number.isInteger(count) || count < 1 || count > 2304) return usage();
      const placed = await giveItem(player.uuid, type, count);
      logAudit(de.audit.itemGiven, `${player.name}: ${placed}× ${item}`);
      return say(t.given(player.name, placed, item));
    }
    case 'time': {
      if (args[0] === 'set' && args[1] !== undefined) {
        const ticks = TIMES[args[1]] ?? (/^\d{1,8}$/.test(args[1]) ? Number(args[1]) % 24000 : null);
        if (ticks === null) return usage();
        world.ticks = ticks;
        return say(t.timeSet(ticks));
      }
      return args[0] === 'query' || !args.length ? say(t.time(world.ticks)) : usage();
    }
    case 'weather': {
      const kind = (['clear', 'rain', 'thunder'] as const).find((entry) => entry === args[0]);
      return kind ? say(t.weather[kind]) : usage();
    }
    case 'difficulty': {
      if (args[0] !== undefined) {
        const level = LEVELS.find((entry) => entry === args[0]);
        if (!level) return usage();
        world.difficulty = level;
      }
      return say(t.difficulty(world.difficulty));
    }
    case 'save-all':
      return say(t.saved);
    case 'seed': {
      const file = await getProvider().readTextFile('server.properties');
      return say(t.seed(/^level-seed=(.*)$/m.exec(file ?? '')?.[1] ?? ''));
    }
    case 'tps': {
      const { metrics } = useServerStore.getState();
      const mean = (n: number): string => {
        const part = metrics.slice(-n);
        return fmtDecimal(part.reduce((sum, point) => sum + point.tps, 0) / Math.max(1, part.length), 1);
      };
      return say(t.tps(mean(30), mean(150), mean(450)));
    }
    case 'version':
    case 'ver':
      return say(t.version(info?.version ?? ''));
    case 'plugins':
    case 'pl':
      return say(t.plugins([PLUGIN_NAME, 'DekoPlugin']));
    case 'stop':
      return useServerStore.getState().stop();
    case 'restart':
      return useServerStore.getState().restart();
    case 'lockdown':
      return open('lockdown');
    case 'dna':
      return open('dna', args[0] ? { q: args[0] } : undefined);
    case 'rollback':
      return open('rollback');
    case 'inspect': {
      const position = args.slice(0, 3).map(Number);
      if (position.length < 3 || position.some((value) => !Number.isFinite(value))) return usage();
      const at = position as unknown as Vec3;
      const rows = await getProvider().inspectBlock(at);
      say(t.inspected(fmtCoords(at), rows.length), 'plugin');
      for (const row of rows) say(`  ${row.player} ${row.action}: ${row.before} → ${row.after}`, 'plugin');
      return undefined;
    }
    case 'vanish': {
      const admin = useAdminStore.getState();
      admin.setVanish(!admin.vanish);
      return say(admin.vanish ? t.vanishOff : t.vanishOn, 'plugin');
    }
    case 'auth':
      return say(t.authOnlyIngame, 'warn');
    default:
      return say(t.unknown(first), 'warn');
  }
}
