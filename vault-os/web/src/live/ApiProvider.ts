// The data layer of the windows that are the same in both builds, answered by the plugin. What
// the plugin does not record is refused, so it can never be mistaken for a result. (Opus 5.6)
import { queryPresence, presenceDay } from '@/data/presence';
import type { DataProvider } from '@/data/provider';
import { DAY_MS } from '@/data/time';
import type {
  InventoryMoment,
  InventorySnapshot,
  InvSlot,
  OnlinePlayer,
  Player,
  Session,
  WorldName,
} from '@/data/types';
import { live as t } from '@/i18n/p13/live';
import { call, pathOf, shared } from './api';
import { blockName, colourIndex, faceOf, rankPlayers, worldName } from './names';
import { serverNow } from './session';
import { useLiveServer } from './server';
import type { ItemReply, MomentRow, OnlineReply, PlayerReply, SessionRow } from './types';

export const toPlayer = (row: PlayerReply): Player => ({
  uuid: row.uuid,
  name: row.name,
  role: row.staff ? 'staff' : 'player',
  firstSeenAt: row.firstSeenAt,
  lastSeenAt: row.lastSeenAt,
  playtimeHours: row.playtimeMs / 3_600_000,
  skin: faceOf(row.uuid),
  // The themes have five player colours.
  colorIndex: colourIndex(row.uuid) % 5,
});

const roster = shared(5000, async () => {
  const rows = await call<PlayerReply[]>('/players');
  rankPlayers(rows);
  return rows;
});

const toSession = (row: SessionRow): Session => ({
  id: String(row.id),
  playerUuid: row.player,
  joinedAt: row.joinedAt,
  leftAt: row.leftAt,
  clientVersion: row.version ?? '?',
  spawn: row.spawn,
  lastPosition: row.lastPosition,
  leaveReason: t.leaving[row.reason ?? ''] ?? row.reason ?? undefined,
});

export const readSessions = (from: number, to: number): Promise<SessionRow[]> =>
  call<SessionRow[]>(pathOf('/sessions', { from, to }));

export function toItem(item: ItemReply | null): InvSlot {
  if (!item) return null;
  return {
    type: item.type,
    name: item.name ? `${item.name} (${blockName(item.type)})` : blockName(item.type),
    count: item.count,
    enchantments: item.enchantments?.map((text) => {
      const [key = '', level = ''] = text.split(' ');
      return level === '1' ? blockName(key) : `${blockName(key)} ${level}`;
    }),
    durability:
      item.maxDurability !== undefined && item.durability !== undefined
        ? [item.durability, item.maxDurability]
        : undefined,
  };
}

const refuse = (): Promise<never> => Promise.reject(new Error('VaultLog does not record this yet'));

export class ApiProvider implements DataProvider {
  now = serverNow;

  async listPlayers(): Promise<Player[]> {
    return (await roster()).map(toPlayer);
  }

  async getPlayer(uuid: string): Promise<Player | null> {
    return (await this.listPlayers()).find((player) => player.uuid === uuid) ?? null;
  }

  async queryPresence(from: number, to: number) {
    const [players, rows] = await Promise.all([this.listPlayers(), readSessions(from, to)]);
    const byId = new Map(players.map((player) => [player.uuid, player]));
    return queryPresence(rows.map(toSession), (uuid) => byId.get(uuid), from, to, serverNow());
  }

  async getPresenceDay(dayStart: number) {
    const [players, rows] = await Promise.all([
      this.listPlayers(),
      readSessions(dayStart, dayStart + DAY_MS - 1),
    ]);
    return presenceDay(rows.map(toSession), players, dayStart, serverNow());
  }

  async listOnlinePlayers(): Promise<{ players: OnlinePlayer[]; slots: number }> {
    const [players, online] = await Promise.all([
      this.listPlayers(),
      useLiveServer.getState().online ?? call<OnlineReply>('/online'),
    ]);
    const byId = new Map(players.map((player) => [player.uuid, player]));
    return {
      slots: online.slots,
      players: online.players.flatMap((row) => {
        const player = byId.get(row.uuid);
        return player
          ? [
              {
                player,
                since: row.since,
                gamemode: row.gamemode,
                world: row.world as WorldName,
                worldLabel: worldName(row.world),
                position: [row.x, row.y, row.z] as const,
                pingMs: row.ping,
              },
            ]
          : [];
      }),
    };
  }

  async listInventoryMoments(uuid: string): Promise<InventoryMoment[]> {
    const [player, rows] = await Promise.all([
      this.getPlayer(uuid),
      call<MomentRow[]>(pathOf('/moments', { player: uuid })),
    ]);
    const base = { playerUuid: uuid, playerName: player?.name ?? '' };
    const online = useLiveServer.getState().online?.players.some((row) => row.uuid === uuid);
    return [
      ...(online ? [{ ...base, id: 'live', kind: 'live' as const, at: serverNow() }] : []),
      ...rows.map((row) => ({
        ...base,
        id: String(row.id),
        kind: 'event' as const,
        at: row.at,
        note: t.inventory.kinds[row.kind] ?? row.note ?? row.kind,
      })),
    ];
  }

  async getInventory(uuid: string, momentId: string): Promise<InventorySnapshot | null> {
    const [player, rows] = await Promise.all([
      this.getPlayer(uuid),
      call<Array<ItemReply | null>>(pathOf('/inventory', { player: uuid, moment: momentId })),
    ]);
    const slots = Array.from({ length: 68 }, (_, i) => toItem(rows[i] ?? null));
    return {
      moment: {
        id: momentId,
        playerUuid: uuid,
        playerName: player?.name ?? '',
        kind: momentId === 'live' ? 'live' : 'event',
        at: serverNow(),
      },
      hotbar: slots.slice(0, 9),
      main: slots.slice(9, 36),
      armor: slots.slice(36, 40).reverse(),
      offhand: slots[40] ?? null,
      ender: slots.slice(41),
    };
  }

  listCases = refuse;
  getCase = refuse;
  searchItems = refuse;
  getItemFile = refuse;
  getItemEvent = refuse;
  getBatch = refuse;
  getWitnesses = refuse;
  getLockdownRecord = refuse;
  listInterrogationReplies = refuse;
  listChat = refuse;
  listPlaces = refuse;
  listMovements = refuse;
  getServerInfo = refuse;
  getMetricHistory = refuse;
  getFileTree = refuse;
  readTextFile = refuse;
  readNbt = refuse;
  listBackups = refuse;
  listSchedules = refuse;
  getDossier = refuse;
  getMapData = refuse;
  previewRollback = refuse;
  listAudit = refuse;
  inspectBlock = refuse;
  listAlarms = refuse;
  getForum = refuse;
  listArchive = refuse;
  getArchiveFile = refuse;
  getReplay = refuse;
}
