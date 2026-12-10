// The one door to all data (PLAN 4). Windows only talk to a DataProvider; the prototype
// ships the MockProvider, a later version adds an API provider with the same methods.
import type {
  BatchNode,
  CaseFile,
  ChatFilter,
  ChatLine,
  ItemEventFile,
  ItemFile,
  ItemHit,
  ItemQuery,
  LockdownRecord,
  MovementTrack,
  OnlinePlayer,
  Place,
  Player,
  PresenceDay,
  PresenceResult,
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
}
