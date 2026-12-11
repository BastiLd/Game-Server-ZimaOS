// The one door to all data (PLAN 4). Windows only talk to a DataProvider; the prototype
// ships the MockProvider, a later version adds an API provider with the same methods.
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
  ItemEventFile,
  ItemFile,
  ItemHit,
  ItemQuery,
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
} from './types';

export interface DataProvider {
  /** Mock-now or, later, the server time (epoch ms). */
  now(): number;
  listPlayers(): Promise<Player[]>;
  getPlayer(uuid: string): Promise<Player | null>;
  listCases(): Promise<CaseFile[]>;
  getCase(caseId: string): Promise<CaseFile | null>;
  searchItems(query: ItemQuery): Promise<ItemHit[]>;
  getItemFile(id: string): Promise<ItemFile | null>;
  getItemEvent(eventId: number): Promise<ItemEventFile | null>;
  getBatch(batchId: string): Promise<BatchNode | null>;
  getWitnesses(caseId: string): Promise<Witness[]>;
  queryPresence(from: number, to: number): Promise<PresenceResult>;
  getPresenceDay(dayStart: number): Promise<PresenceDay>;
  listOnlinePlayers(): Promise<{ players: OnlinePlayer[]; slots: number }>;
  getLockdownRecord(caseId: string): Promise<LockdownRecord | null>;
  /** What a locked player answers in the isolated chat of the preview. */
  listInterrogationReplies(targetUuid: string): Promise<string[]>;
  listChat(filter?: ChatFilter): Promise<ChatLine[]>;
  listPlaces(): Promise<Place[]>;
  listMovements(): Promise<MovementTrack[]>;
  // SERVER_PANEL (PLAN 9.14)
  getServerInfo(): Promise<ServerInfo>;
  getMetricHistory(): Promise<MetricPoint[]>;
  getFileTree(): Promise<FileNode>;
  readTextFile(path: string): Promise<string | null>;
  readNbt(path: string): Promise<NbtNode | null>;
  listBackups(): Promise<Backup[]>;
  listSchedules(): Promise<Schedule[]>;
  // SPIELER and INVENTAR (PLAN 9.15, 9.17)
  getDossier(uuid: string): Promise<PlayerDossier | null>;
  listInventoryMoments(uuid: string): Promise<InventoryMoment[]>;
  getInventory(uuid: string, momentId: string): Promise<InventorySnapshot | null>;
  // KARTE (PLAN 9.16)
  getMapData(): Promise<MapData>;
  // ROLLBACK (PLAN 9.18)
  /** The changes a rollback would undo. Answers after exactly 600 ms. */
  previewRollback(query: RollbackQuery): Promise<RollbackPreview>;
  // ADMIN_TOOLS and ALARME (PLAN 9.21, 9.22)
  /** Audit rows, newest first. */
  listAudit(): Promise<AuditEntry[]>;
  inspectBlock(position: Vec3): Promise<InspectEntry[]>;
  /** The alarm feed, oldest first. */
  listAlarms(): Promise<Alarm[]>;
  // FORUM (PLAN 9.19)
  getForum(): Promise<ForumData>;
  // ---- stage 5: archive (PLAN 10) ----
  /** All folders of the cabinet in the order they stand in the drawers. */
  listArchive(): Promise<ArchiveFile[]>;
  /** One folder with all pages. */
  getArchiveFile(id: string): Promise<ArchiveFile | null>;
  // ---- stage 6: replay (PLAN 11) ----
  /** Script of REPLAY.exe for a case: waypoints, events, director and fixed radar rows. */
  getReplay(caseId: string): Promise<ReplayData>;
}
