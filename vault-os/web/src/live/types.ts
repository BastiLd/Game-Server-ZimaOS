// What the plugin answers (LogReports.java, LiveView.java, Api.java). (Opus 5.6)
import type { Gamemode, Vec3 } from '@/data/types';

export type Right = 'web' | 'lookup' | 'inventory' | 'rollback' | 'admin';

export interface SessionReply {
  session?: string;
  name: string;
  uuid: string;
  now: number;
  rights: Right[];
}

export interface WorldReply {
  name: string;
  kind: string;
  chunks: number;
  entities: number;
  players: number;
  bytes: number | null;
  spawn: Vec3;
  minY: number;
  maxY: number;
}

export interface Metric {
  at: number;
  cpu: number;
  ramMb: number;
  tps: number;
  mspt: number;
  players: number;
  chunks: number;
  entities: number;
}

export interface ServerReply {
  name: string;
  version: string;
  slots: number;
  worlds: WorldReply[];
  online: string[];
  plugin: string;
  now: number;
  startedAt: number;
  ramMaxMb: number;
  recorder: {
    pending: number;
    written: number;
    dropped: number;
    lastBatchMs: number;
    trouble: boolean;
    bytes: number;
  };
  metrics: Metric[];
}

export interface PlayerReply {
  uuid: string;
  name: string;
  staff: boolean;
  firstSeenAt: number;
  lastSeenAt: number;
  sessions: number;
  playtimeMs: number;
}

export interface OnlineReply {
  players: Array<{
    uuid: string;
    name: string;
    since: number;
    gamemode: Gamemode;
    world: string;
    x: number;
    y: number;
    z: number;
    ping: number;
  }>;
  slots: number;
}

export interface SessionRow {
  id: number;
  player: string;
  joinedAt: number;
  leftAt: number | null;
  version: string | null;
  brand: string | null;
  world: string | null;
  spawn: Vec3;
  reason: string | null;
  lastPosition?: Vec3;
  lastWorld?: string;
}

export interface DossierReply {
  sessions: SessionRow[];
  lastPosition?: Vec3;
  lastWorld?: string;
  figures: Record<'mined' | 'placed' | 'opened' | 'chat' | 'deaths', number>;
}

export interface ChatReply {
  rows: Array<{
    kind: 'chat' | 'join' | 'leave';
    id: number;
    at: number;
    player: string;
    name: string | null;
    text: string | null;
  }>;
  more: boolean;
}

/** One entry of the log. `table`: block, container, entity, talk, command (k) or session. */
export interface LogRow {
  table: 'b' | 'c' | 'e' | 't' | 'k' | 's';
  id: number;
  at: number;
  action: number;
  player: string | null;
  source: string | null;
  world?: string;
  x?: number;
  y?: number;
  z?: number;
  before: string | null;
  after: string | null;
  item: string | null;
  amount: number;
  text: string | null;
  undone: boolean;
}

export interface LogPage {
  rows: LogRow[];
  more: boolean;
}

export interface MomentRow {
  id: number;
  at: number;
  kind: string;
  note: string | null;
  stacks: number;
}

export interface ItemReply {
  type: string;
  count: number;
  name?: string;
  enchantments?: string[];
  durability?: number;
  maxDurability?: number;
}

interface MapSpot {
  x: number;
  y: number;
  z: number;
  count: number;
  last: number;
  names: string | null;
}
/** `jumped`: they came here by a teleport, nobody walked the way in between. */
export type TrackPoint = readonly [at: number, x: number, y: number, z: number, jumped?: 1];
export interface MapReply {
  /** `null` between two points: the player was in another world or not on the server. */
  tracks: Record<string, Array<TrackPoint | null>>;
  more: boolean;
  containers: Array<MapSpot & { type: string; takes: number; puts: number }>;
  places: Array<MapSpot & { blown: number; broken: number; placed: number }>;
  kills: Array<MapSpot & { type: string; victim: string | null }>;
}

export interface RollbackReply {
  state: 'idle' | 'counting' | 'waiting' | 'running';
  online: boolean;
  rows: Array<{
    at: number;
    actor: string | null;
    query: string;
    blocks: number;
    items: number;
    entities: number;
    reverted: boolean;
  }>;
}

export interface PreviewReply {
  rows: LogRow[];
  total: number;
  chunks: number;
}

export interface AuditRow {
  id: number;
  at: number;
  actor: string | null;
  action: string;
  target: string | null;
  /** Name of the player the target is the id of. */
  about: string | null;
  ok: boolean;
  web: boolean;
}

export type SizeReply = Record<
  'blocks' | 'containers' | 'entities' | 'chat' | 'commands' | 'minutes' | 'inventories',
  number
>;
