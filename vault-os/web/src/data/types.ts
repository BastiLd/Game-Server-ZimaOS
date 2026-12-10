// Data types of the interface. They mirror the planned database schema (PLAN 13.5): each
// interface names its table. Times are epoch milliseconds (UTC), ids are strings.

export type Vec3 = readonly [x: number, y: number, z: number];
export type Uuid = string;
export type PlayerRole = 'player' | 'staff';
export type Gamemode = 'SURVIVAL' | 'CREATIVE' | 'ADVENTURE' | 'SPECTATOR';
export type WorldName = 'world' | 'world_nether' | 'world_the_end';

/** Colours of the 8×8 face of a procedural skin (PLAN 5, "Dummy-Skin"). */
export interface SkinSpec {
  skin: string;
  hair: string;
  eyes: string;
  /** Hood, cap or hair shape that frames the face. */
  headwear: 'hair' | 'hood' | 'cap' | 'band' | 'bald';
  headwearColor: string;
  torso: string;
  torsoAccent: string;
  legs: string;
  shoes: string;
  /** Short description used in files and tooltips. */
  description: string;
}

/** Table `players`. */
export interface Player {
  uuid: Uuid;
  name: string;
  role: PlayerRole;
  /** Part in the case; extras have none. */
  caseRole?: string;
  firstSeenAt: number;
  lastSeenAt: number;
  playtimeHours: number;
  skin: SkinSpec;
  /** Index into the chat colours of the theme. */
  colorIndex: number;
  banned?: boolean;
  warned?: boolean;
}

/** Table `sessions`. `leftAt` null means: still online at mock-now. */
export interface Session {
  id: string;
  playerUuid: Uuid;
  joinedAt: number;
  leftAt: number | null;
  clientVersion: string;
  spawn?: Vec3;
  lastPosition?: Vec3;
  leaveReason?: string;
}

export type PresenceStatus = 'online' | 'joined' | 'left';
/** One row of the presence protocol (ONLINE_TRACKER, PLAN 9.10). */
export interface PresenceRow {
  player: Player;
  status: PresenceStatus;
  /** Start of the session (online) or the moment of joining or leaving. */
  at: number;
  joinedAt: number;
  /** End of the session; null while the player is still online at mock-now. */
  activeUntil: number | null;
  clientVersion: string;
  spawn: Vec3 | null;
  lastPosition: Vec3 | null;
  leaveReason: string | null;
}
export interface PresenceResult {
  from: number;
  to: number;
  rows: PresenceRow[];
}
export interface PresenceBand {
  player: Player;
  sessions: Array<{ from: number; to: number; open: boolean }>;
}
export interface PresenceDay {
  dayStart: number;
  /** Mock-now if it lies in this day: open sessions end here. */
  now: number | null;
  bands: PresenceBand[];
}

/** A player who is online at mock-now (LOCKDOWN, PLAN 9.11). */
export interface OnlinePlayer {
  player: Player;
  since: number;
  gamemode: Gamemode;
  world: WorldName;
  worldLabel: string;
  position: Vec3;
  pingMs: number;
}

export type CaseKind = 'ITM' | 'LOG' | 'LCK' | 'PER';
export type CaseStatus = 'open' | 'closed' | 'archived';
/** Table `cases`. */
export interface CaseFile {
  caseId: string;
  kind: CaseKind;
  title: string;
  status: CaseStatus;
  openedAt: number;
  openedBy: Uuid;
  subjectUuid?: Uuid;
  dnaId?: string;
  hasReplay: boolean;
}

export type ItemState = 'held' | 'container' | 'entity' | 'destroyed';
/** Table `items`. */
export interface ItemRecord {
  dnaId: string;
  caseId: string;
  material: string;
  displayName: string;
  enchantments: string[];
  durability: { current: number; max: number };
  createdAt: number;
  taggedAt: number;
  state: ItemState;
  lastOwnerUuid: Uuid;
}

/** One hit of the DNA search: an item or a batch. */
export interface ItemHit {
  id: string;
  caseId: string;
  label: string;
  lastOwner: string;
  active: boolean;
  kind: 'item' | 'batch';
  lastSeenAt: number;
  position: Vec3;
}

export type ItemEventKind = 'crafted' | 'split' | 'stored' | 'taken' | 'dropped' | 'picked_up' | 'destroyed';
/** Table `item_events`, enriched with what the event file shows (PLAN 9.9). */
export interface ItemEvent {
  id: number;
  at: number;
  dnaId: string;
  kind: ItemEventKind;
  actorUuid: Uuid | null;
  actorName: string | null;
  world: WorldName;
  position: Vec3;
  place: string;
  /** "Truhen-Slot 12 → Hotbar-Slot 4" */
  slots: string | null;
  details: string;
  pingMs: number | null;
  gamemode: Gamemode | null;
  look: { yaw: number; pitch: number; label: string } | null;
  /** Case that documents this event, if any. */
  caseId: string | null;
  entityId: number | null;
}

/** Table `case_witness_snapshots`. */
export interface Witness {
  caseId: string;
  at: number;
  playerUuid: Uuid;
  playerName: string;
  distance: number;
  lineOfSight: 'clear' | 'wall' | 'earth';
  lineOfSightLabel: string;
  inVoiceRange: boolean;
  /** Outside the height window: listed muted and not counted as a witness. */
  muted: boolean;
  sneaking: boolean;
  vanished: boolean;
  status: string;
}

/** A side event of the night shown between the stations of an item. */
export interface SideEvent {
  at: number;
  actorName: string | null;
  position: Vec3 | null;
  text: string;
  details: string;
}

/** Everything DNA_SUCHE shows for one hit (PLAN 9.9). */
export interface ItemFile {
  hit: ItemHit;
  item: ItemRecord;
  events: ItemEvent[];
  sideEvents: SideEvent[];
  /** Chat lines within two minutes of a station. */
  chat: ChatLine[];
  /** Witnesses per event id. */
  witnesses: Record<number, Witness[]>;
  batch: BatchNode | null;
  /** A batch connected to this item through place and suspect, if the item has none itself. */
  relatedBatchId: string | null;
  tracks: MovementTrack[];
  places: Place[];
}

/** The event file of one station ("EREIGNIS-AKTE"). */
export interface ItemEventFile {
  event: ItemEvent;
  item: ItemRecord;
  actor: Player | null;
  /** True when the actor is the subject of the case. */
  actorIsSuspect: boolean;
  witnesses: Witness[];
  next: { event: ItemEvent; deltaMs: number } | null;
  /** Case to open from the event: its own or the one of the item. */
  caseId: string;
}

export interface ItemQuery {
  text?: string;
  player?: string;
  /** "x, y, z" */
  coords?: string;
  from?: number | null;
  to?: number | null;
}

export interface BatchNode {
  batchId: string;
  material: string;
  quantity: number;
  note: string;
  at: number | null;
  children: BatchNode[];
}

export type ChatChannel = 'chat' | 'voice' | 'system';
/** Tables `chat_messages` and `voice_events` in one stream (CHAT_INTERCEPT, PLAN 9.12). */
export interface ChatLine {
  id: string;
  at: number;
  channel: ChatChannel;
  playerUuid: Uuid | null;
  playerName: string | null;
  text: string;
  /** Voice only: duration and who was in range; never any audio. */
  voice?: { durationMs: number; listeners: string[]; level: number };
  /** System only: what happened; the interface words the line. */
  system?: SystemEvent;
  caseId: string | null;
}
export type SystemEvent =
  | { kind: 'join'; name: string }
  | { kind: 'leave'; name: string; reason: string | null }
  | { kind: 'lockdown'; name: string; by: string };

export interface ChatFilter {
  playerUuid?: Uuid | null;
  from?: number | null;
  to?: number | null;
  channels?: ChatChannel[];
}

export type LockdownMode = 'freeze' | 'interrogation';
/** Table `lockdowns` with its attached records. */
export interface LockdownRecord {
  caseId: string;
  targetUuid: Uuid;
  targetName: string;
  startedBy: string;
  startedAt: number;
  movedAt: number;
  mode: LockdownMode;
  reason: string;
  position: Vec3;
  interrogationRoom: Vec3;
  interrogation: Array<{ id: string; at: number; author: string; staff: boolean; text: string }>;
  combatLog: {
    leftAt: number;
    rejoinedAt: number;
    inventoryLocked: boolean;
    npcClone: boolean;
    note: string;
  };
  protocol: Array<{ at: number; actor: string; text: string }>;
}

/** A named place of the case with its coordinates (PLAN 5, "Schlüsselorte"). */
export interface Place {
  id: string;
  name: string;
  position: Vec3;
  /** Axis-aligned box for buildings and rooms. */
  box?: { min: Vec3; max: Vec3 };
  underground: boolean;
  description: string;
}

export interface Waypoint {
  at: number;
  position: Vec3;
  behaviour: string;
}
export interface MovementTrack {
  playerUuid: Uuid;
  playerName: string;
  waypoints: Waypoint[];
}
