// The MockProvider (PLAN 4): the case of PLAN 5 plus seeded filler, served with an
// artificial latency of 150 to 600 ms so that every window shows its loading state.
import { CASE_IDS, ITEM_DNA, BATCH_IDS, PLAYERS } from '@/config/brand';
import { distance } from '../format';
import { presenceDay, queryPresence } from '../presence';
import type { DataProvider } from '../provider';
import type {
  ReplayData,
  Alarm,
  ArchiveFile,
  AuditEntry,
  Backup,
  BatchNode,
  CaseFile,
  ChatFilter,
  ChatLine,
  FileNode,
  ForumData,
  InspectEntry,
  InventoryMoment,
  InventorySnapshot,
  ItemEvent,
  ItemEventFile,
  ItemFile,
  ItemHit,
  ItemQuery,
  ItemRecord,
  LockdownRecord,
  MapData,
  MetricPoint,
  MovementTrack,
  NbtNode,
  OnlinePlayer,
  Place,
  Player,
  PlayerDossier,
  PresenceDay,
  PresenceResult,
  RollbackPreview,
  RollbackQuery,
  Schedule,
  ServerInfo,
  Vec3,
  Witness,
} from '../types';
import {
  BATCH_EVENTS,
  BATCH_TREE,
  CASES,
  EVENT_WITNESSES,
  FILLER_MATERIALS,
  ITEM_EVENTS,
  ITEM_HITS,
  MAIN_ITEM,
  MOVEMENTS,
  PLACES,
  SIDE_EVENTS,
  WITNESSES,
} from './case';
import { CHAT_LINES } from './chat';
import { LIVE_REPLIES, LOCKDOWN_RECORD, ONLINE_PLAYERS, SERVER_SLOTS } from './lockdown';
import { MOCK_NOW, PLAYER_LIST, playerByUuid, SESSIONS } from './players';
import { BACKUPS, buildMetricHistory, FILE_TREE, nbtFor, SCHEDULES, SERVER_INFO, TEXT_FILES } from './server';
import { dossierFor } from './dossier';
import { inventoryFor, momentsFor } from './inventory';
import { MAP_DATA } from './map';
import { previewRollback } from './rollback';
import { ALARMS } from './alarms';
import { AUDIT_ROWS, inspectBlock } from './audit';
import { FORUM_DATA } from './forum';
import { ARCHIVE_FILES, archiveFile } from './archive';
import { buildReplay } from './replay';
import { createRng } from './rng';

export const LATENCY_MIN_MS = 150;
export const LATENCY_MAX_MS = 600;
export const ROLLBACK_PREVIEW_MS = 600;
const CHAT_WINDOW_MS = 2 * 60 * 1000;
const COORD_RADIUS = 16;

const clone = <T>(value: T): T => structuredClone(value);

function parseCoords(text: string): Vec3 | null {
  const parts = text
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0] as number, parts[1] as number, parts[2] as number];
}

const fold = (text: string): string => text.trim().toLowerCase();

/** Stations of a filler item, derived from its hit so that every hit opens a plausible file. */
function fillerEvents(hit: ItemHit): ItemEvent[] {
  const number = Number(hit.id.replace(/\D/g, '')) || 0;
  const rng = createRng(1000 + number);
  const base = {
    dnaId: hit.id,
    actorUuid: null,
    actorName: hit.lastOwner,
    world: 'world' as const,
    gamemode: 'SURVIVAL' as const,
    caseId: null,
    entityId: null,
  };
  const start: Vec3 = [
    hit.position[0] + rng.int(-20, 20),
    hit.position[1],
    hit.position[2] + rng.int(-20, 20),
  ];
  const created = hit.lastSeenAt - rng.int(2, 30) * 3600000 - rng.int(0, 3599) * 1000;
  const events: ItemEvent[] = [
    {
      ...base,
      id: 40000 + (number % 50000),
      at: created,
      kind: 'crafted',
      position: start,
      place: 'Werkbank',
      slots: 'Werkbank → Hotbar-Slot 1',
      details: `Item gecraftet, DNA vergeben (${hit.id})`,
      pingMs: rng.int(20, 80),
      look: null,
    },
    {
      ...base,
      id: 40001 + (number % 50000),
      at: hit.lastSeenAt - (hit.active ? 0 : rng.int(60, 600) * 1000),
      kind: 'stored',
      position: hit.position,
      place: 'Truhe',
      slots: `Hotbar-Slot 1 → Truhen-Slot ${rng.int(1, 27)}`,
      details: 'In Truhe gelegt',
      pingMs: rng.int(20, 80),
      look: null,
    },
  ];
  if (!hit.active)
    events.push({
      ...base,
      id: 40002 + (number % 50000),
      at: hit.lastSeenAt,
      kind: 'destroyed',
      actorName: null,
      position: hit.position,
      place: 'unbekannt',
      slots: null,
      details: `Item zerstört, letzter Besitzer ${hit.lastOwner}`,
      pingMs: null,
      gamemode: null,
      look: null,
    });
  return events;
}

export class MockProvider implements DataProvider {
  private readonly rng = createRng(9);

  /** Resolves after the artificial latency with a copy, like a response from a server would. */
  private reply<T>(value: T): Promise<T> {
    const delay = this.rng.int(LATENCY_MIN_MS, LATENCY_MAX_MS);
    return new Promise((resolve) => {
      setTimeout(() => resolve(clone(value)), delay);
    });
  }

  now(): number {
    return MOCK_NOW;
  }

  listPlayers(): Promise<Player[]> {
    return this.reply([...PLAYER_LIST]);
  }

  getPlayer(uuid: string): Promise<Player | null> {
    return this.reply(playerByUuid(uuid) ?? null);
  }

  listCases(): Promise<CaseFile[]> {
    return this.reply([...CASES]);
  }

  getCase(caseId: string): Promise<CaseFile | null> {
    return this.reply(CASES.find((c) => c.caseId === caseId) ?? null);
  }

  private eventsOf(hit: ItemHit): readonly ItemEvent[] {
    if (hit.id === ITEM_DNA) return ITEM_EVENTS;
    if (hit.id === BATCH_IDS.parent) return BATCH_EVENTS;
    return fillerEvents(hit);
  }

  searchItems(query: ItemQuery): Promise<ItemHit[]> {
    const text = fold(query.text ?? '').replace(/^#/, '');
    const player = fold(query.player ?? '');
    const coords = query.coords ? parseCoords(query.coords) : null;
    const hits = ITEM_HITS.filter((hit) => {
      const events = this.eventsOf(hit);
      if (text && ![hit.id, hit.caseId, hit.label].some((field) => fold(field).includes(text))) return false;
      if (
        player &&
        !fold(hit.lastOwner).includes(player) &&
        !events.some((e) => fold(e.actorName ?? '').includes(player))
      )
        return false;
      if (
        query.coords?.trim() &&
        (!coords ||
          ![hit.position, ...events.map((e) => e.position)].some((p) => distance(p, coords) <= COORD_RADIUS))
      )
        return false;
      const first = events[0]?.at ?? hit.lastSeenAt;
      if (query.from != null && hit.lastSeenAt < query.from) return false;
      if (query.to != null && first > query.to) return false;
      return true;
    });
    return this.reply(hits);
  }

  private recordOf(hit: ItemHit, events: readonly ItemEvent[]): ItemRecord {
    if (hit.id === ITEM_DNA) return MAIN_ITEM;
    const created = events[0]?.at ?? hit.lastSeenAt;
    const rng = createRng(2000 + (Number(hit.id.replace(/\D/g, '')) || 0));
    const batch = hit.kind === 'batch';
    const max = batch ? 64 : rng.pick([250, 384, 1561, 2031]);
    return {
      dnaId: hit.id,
      caseId: hit.caseId,
      material: batch
        ? 'DIAMOND'
        : ((FILLER_MATERIALS as Readonly<Record<string, string>>)[hit.label] ?? 'ITEM'),
      displayName: hit.label,
      enchantments:
        batch || rng.chance(0.4)
          ? []
          : [rng.pick(['Haltbarkeit III', 'Effizienz IV', 'Schärfe II', 'Glück I'])],
      durability: { current: batch ? 54 : rng.int(Math.floor(max / 3), max), max },
      createdAt: created,
      taggedAt: created,
      state: hit.active ? 'container' : 'destroyed',
      lastOwnerUuid: PLAYER_LIST.find((p) => p.name === hit.lastOwner)?.uuid ?? '',
    };
  }

  getItemFile(id: string): Promise<ItemFile | null> {
    const hit = ITEM_HITS.find((h) => h.id === id);
    if (!hit) return this.reply(null);
    const events = [...this.eventsOf(hit)];
    const main = hit.id === ITEM_DNA;
    const first = events[0]?.at ?? 0;
    const last = events[events.length - 1]?.at ?? 0;
    const chat = CHAT_LINES.filter((line) => events.some((e) => Math.abs(line.at - e.at) <= CHAT_WINDOW_MS));
    const witnesses: Record<number, Witness[]> = {};
    for (const event of events) witnesses[event.id] = main ? (EVENT_WITNESSES[event.id] ?? []) : [];
    return this.reply<ItemFile>({
      hit,
      item: this.recordOf(hit, events),
      events,
      sideEvents: main ? SIDE_EVENTS.filter((e) => e.at >= first && e.at <= last) : [],
      chat: hit.kind === 'batch' || main ? chat : [],
      witnesses,
      batch: hit.id === BATCH_IDS.parent ? BATCH_TREE : null,
      relatedBatchId: main ? BATCH_IDS.parent : null,
      tracks: main ? [...MOVEMENTS] : [],
      places: [...PLACES],
    });
  }

  getItemEvent(eventId: number): Promise<ItemEventFile | null> {
    for (const hit of ITEM_HITS) {
      const events = this.eventsOf(hit);
      const index = events.findIndex((e) => e.id === eventId);
      const event = events[index];
      if (!event) continue;
      const nextEvent = events[index + 1];
      const actor = event.actorUuid ? (playerByUuid(event.actorUuid) ?? null) : null;
      return this.reply<ItemEventFile>({
        event,
        item: this.recordOf(hit, events),
        actor,
        actorIsSuspect: event.actorName === PLAYERS.suspect,
        witnesses: hit.id === ITEM_DNA ? (EVENT_WITNESSES[eventId] ?? []) : [],
        next: nextEvent ? { event: nextEvent, deltaMs: nextEvent.at - event.at } : null,
        caseId: event.caseId ?? (hit.id === ITEM_DNA ? CASE_IDS.item : hit.caseId),
      });
    }
    return this.reply(null);
  }

  getBatch(batchId: string): Promise<BatchNode | null> {
    return this.reply(batchId === BATCH_TREE.batchId ? BATCH_TREE : null);
  }

  getWitnesses(caseId: string): Promise<Witness[]> {
    return this.reply(WITNESSES[caseId] ?? []);
  }

  queryPresence(from: number, to: number): Promise<PresenceResult> {
    return this.reply(queryPresence(SESSIONS, playerByUuid, from, to, MOCK_NOW));
  }

  getPresenceDay(dayStart: number): Promise<PresenceDay> {
    return this.reply(presenceDay(SESSIONS, PLAYER_LIST, dayStart, MOCK_NOW));
  }

  listOnlinePlayers(): Promise<{ players: OnlinePlayer[]; slots: number }> {
    return this.reply({ players: [...ONLINE_PLAYERS], slots: SERVER_SLOTS });
  }

  getLockdownRecord(caseId: string): Promise<LockdownRecord | null> {
    return this.reply(caseId === LOCKDOWN_RECORD.caseId ? LOCKDOWN_RECORD : null);
  }

  listInterrogationReplies(_targetUuid: string): Promise<string[]> {
    return this.reply([...LIVE_REPLIES]);
  }

  listChat(filter: ChatFilter = {}): Promise<ChatLine[]> {
    const channels = filter.channels;
    const lines = CHAT_LINES.filter(
      (line) =>
        (!filter.playerUuid || line.playerUuid === filter.playerUuid) &&
        (filter.from == null || line.at >= filter.from) &&
        (filter.to == null || line.at <= filter.to) &&
        (!channels || channels.includes(line.channel)),
    );
    return this.reply(lines);
  }

  listPlaces(): Promise<Place[]> {
    return this.reply([...PLACES]);
  }

  listMovements(): Promise<MovementTrack[]> {
    return this.reply([...MOVEMENTS]);
  }

  getServerInfo(): Promise<ServerInfo> {
    return this.reply(SERVER_INFO);
  }

  getMetricHistory(): Promise<MetricPoint[]> {
    return this.reply(buildMetricHistory());
  }

  getFileTree(): Promise<FileNode> {
    return this.reply(FILE_TREE);
  }

  readTextFile(path: string): Promise<string | null> {
    return this.reply(TEXT_FILES[path] ?? null);
  }

  readNbt(path: string): Promise<NbtNode | null> {
    return this.reply(nbtFor(path));
  }

  listBackups(): Promise<Backup[]> {
    return this.reply([...BACKUPS]);
  }

  listSchedules(): Promise<Schedule[]> {
    return this.reply([...SCHEDULES]);
  }

  getDossier(uuid: string): Promise<PlayerDossier | null> {
    return this.reply(dossierFor(uuid));
  }

  listInventoryMoments(uuid: string): Promise<InventoryMoment[]> {
    return this.reply(momentsFor(uuid));
  }

  getInventory(uuid: string, momentId: string): Promise<InventorySnapshot | null> {
    return this.reply(inventoryFor(uuid, momentId));
  }

  getMapData(): Promise<MapData> {
    return this.reply(MAP_DATA);
  }

  previewRollback(query: RollbackQuery): Promise<RollbackPreview> {
    return new Promise((resolve) => {
      setTimeout(() => resolve(clone(previewRollback(query))), ROLLBACK_PREVIEW_MS);
    });
  }

  listAudit(): Promise<AuditEntry[]> {
    return this.reply([...AUDIT_ROWS]);
  }

  inspectBlock(position: Vec3): Promise<InspectEntry[]> {
    return this.reply(inspectBlock(position));
  }

  listAlarms(): Promise<Alarm[]> {
    return this.reply([...ALARMS]);
  }

  getForum(): Promise<ForumData> {
    return this.reply(FORUM_DATA);
  }

  listArchive(): Promise<ArchiveFile[]> {
    return this.reply([...ARCHIVE_FILES]);
  }

  getArchiveFile(id: string): Promise<ArchiveFile | null> {
    return this.reply(archiveFile(id) ?? null);
  }

  getReplay(caseId: string): Promise<ReplayData> {
    return this.reply(buildReplay(caseId));
  }
}
