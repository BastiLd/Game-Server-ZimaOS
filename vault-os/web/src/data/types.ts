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

// ---- stage 4: server panel (PLAN 9.14) ----------------------------------------------------
export type ServerStatus = 'online' | 'starting' | 'stopping' | 'offline' | 'crashed';
export type ConsoleLevel = 'info' | 'warn' | 'error' | 'chat' | 'plugin' | 'input';

export interface ConsoleTemplate {
  level: ConsoleLevel;
  /** `{p}` is replaced by an online player, `{n}` by a small number. */
  text: string;
  /** Rare lines have a weight below 1. */
  weight: number;
}

export interface WorldInfo {
  name: WorldName;
  sizeMb: number;
  chunks: number;
  entities: number;
}

export interface ServerInfo {
  name: string;
  version: string;
  /** Uptime at mock-now in milliseconds. */
  uptimeMs: number;
  slots: number;
  ramMaxMb: number;
  worlds: WorldInfo[];
  /** Lines that are already in the console when it opens. */
  history: Array<{ at: number; level: ConsoleLevel; text: string }>;
  templates: ConsoleTemplate[];
  /** Names of the players who are online, for `list` and the line pool. */
  online: string[];
}

export interface MetricPoint {
  at: number;
  cpu: number;
  ramMb: number;
  tps: number;
  players: number;
  netInKb: number;
  netOutKb: number;
  chunks: number;
  entities: number;
}

export type FileKind = 'dir' | 'text' | 'nbt' | 'binary';
export interface FileNode {
  /** Path from the server folder, without a leading slash. */
  path: string;
  name: string;
  kind: FileKind;
  sizeBytes: number;
  modifiedAt: number;
  mode: string;
  children?: FileNode[];
}

export type NbtType =
  | 'compound'
  | 'list'
  | 'byte'
  | 'short'
  | 'int'
  | 'long'
  | 'float'
  | 'double'
  | 'string'
  | 'byte_array'
  | 'int_array'
  | 'long_array';
export interface NbtNode {
  id: string;
  name: string;
  type: NbtType;
  value?: string;
  children?: NbtNode[];
}

export interface Backup {
  id: string;
  name: string;
  at: number;
  sizeGb: number;
  kind: 'auto' | 'manual';
  status: 'ok' | 'running';
}

export interface Schedule {
  id: 'backup' | 'cleanup' | 'restart';
  time: string;
  enabled: boolean;
}

// ---- stage 4: players and inventories (PLAN 9.15, 9.17) -----------------------------------
export type LeaveReason = 'quit' | 'timeout' | 'kick' | 'lockdown' | 'online';
export interface DossierSession {
  id: string;
  joinedAt: number;
  leftAt: number | null;
  world: WorldName;
  reason: LeaveReason;
}
export type NoteKind = 'warning' | 'note' | 'mute' | 'ban';
export interface DossierNote {
  id: string;
  kind: NoteKind;
  at: number;
  author: string;
  text: string;
  caseId?: string;
}
export interface DossierStats {
  /** Minutes played on each of the last 14 days, oldest first. */
  days: Array<{ dayStart: number; minutes: number }>;
  blocksMined: number;
  blocksPlaced: number;
  chatMessages: number;
  deaths: number;
  containersOpened: number;
}
export interface PlayerDossier {
  player: Player;
  online: boolean;
  onlineSince: number | null;
  firstJoinAt: number;
  lastSeenAt: number;
  playtimeMinutes: number;
  sessionCount: number;
  clientVersion: string;
  lastPosition: Vec3;
  lastWorld: WorldName;
  /** Spawn of the running session, when the player is online. */
  spawn: Vec3 | null;
  watchlist: boolean;
  /** Address from the documentation range 203.0.113.0/24. */
  ip: string;
  sessions: DossierSession[];
  notes: DossierNote[];
  cases: Array<{ caseId: string; title: string }>;
  /** The person file in the drawer PERSONEN, when one exists. */
  personCaseId: string | null;
  stats: DossierStats;
}

export interface InvItem {
  /** Item type, e.g. "iron_shovel"; also the key of its icon. */
  type: string;
  name: string;
  count: number;
  dnaId?: string;
  batchId?: string;
  enchantments?: string[];
  durability?: readonly [left: number, max: number];
  firstSeen?: { at: number; by: string };
}
export type InvSlot = InvItem | null;
export interface InventoryMoment {
  id: string;
  /** Whose inventory this moment shows (a moment of the case can belong to another player). */
  playerUuid: Uuid;
  playerName: string;
  kind: 'live' | 'join' | 'leave' | 'event';
  at: number;
  /** Short text after the time, e.g. "nach Entnahme". */
  note?: string;
}
export interface InventorySnapshot {
  moment: InventoryMoment;
  hotbar: InvSlot[];
  main: InvSlot[];
  /** Helmet, chestplate, leggings, boots. */
  armor: InvSlot[];
  offhand: InvSlot;
  ender: InvSlot[];
}

// ---- stage 4: map (PLAN 9.16) ----------------------------------------------------------------
export type MapMarkerKind = 'item' | 'trap' | 'lockdown' | 'container' | 'event';
export interface MapMarker {
  id: string;
  kind: MapMarkerKind;
  at: number | null;
  title: string;
  actor: string | null;
  position: Vec3;
  caseId: string | null;
}
export interface MapData {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  places: Place[];
  tracks: MovementTrack[];
  markers: MapMarker[];
  /** Time span of the case that the time bar covers. */
  from: number;
  to: number;
}

// ---- stage 4: rollback (PLAN 9.18) ---------------------------------------------------------
export type RollbackAction = 'break' | 'place' | 'state' | 'container' | 'explosion';
export interface RollbackQuery {
  from: number;
  to: number;
  min: Vec3;
  max: Vec3;
  /** Player names; null means all players (and redstone). */
  players: string[] | null;
  actions: RollbackAction[];
}
export interface RollbackChange {
  id: string;
  at: number;
  block: string;
  /** Kind of the block, picks the tile colour of the layer view. */
  blockKind: 'wire' | 'dust' | 'lamp' | 'lever' | 'piston';
  position: Vec3;
  before: string;
  after: string;
  source: string;
  action: RollbackAction;
}
export interface RollbackPreview {
  changes: RollbackChange[];
  chunks: number;
}

// ---- stage 4: admin tools and alarms (PLAN 9.21, 9.22) ----------------------------------------
export interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  action: string;
  target: string | null;
}
/** One line of the history of a block ("Inspect"). */
export interface InspectEntry {
  at: number;
  player: string;
  action: string;
  before: string;
  after: string;
}
export type AlarmLevel = 'critical' | 'warning' | 'notice' | 'info';
export type AlarmChannel =
  'item-alarm' | 'redstone-falle' | 'lockdown' | 'combat-log' | 'sicherheit' | 'system';
export interface Alarm {
  id: string;
  at: number;
  channel: AlarmChannel;
  level: AlarmLevel;
  title: string;
  fields: Array<{ label: string; value: string }>;
  /** Case file behind "Akte öffnen". */
  caseId: string | null;
  /** Replay is offered for item, trap, lockdown and combat-log alarms. */
  replay: boolean;
  read: boolean;
}

// ---- stage 4: forum (PLAN 9.19) -----------------------------------------------------------------
/** Who may read and write in a section; the preview is signed in as an administrator. */
export type ForumAccess = 'open' | 'staff-writes' | 'author-and-staff' | 'staff-only';
export interface ForumSection {
  id: string;
  name: string;
  description: string;
  access: ForumAccess;
}
export interface ForumPost {
  id: string;
  author: string;
  at: number;
  /** Plain text with the small markup of the editor: **fett**, *kursiv*, `code`, "> " quote, "- " list. */
  text: string;
  /** Seeds of procedural placeholder pictures. */
  pictures?: number[];
}
export interface ForumTopic {
  id: string;
  sectionId: string;
  title: string;
  author: string;
  createdAt: number;
  pinned?: boolean;
  closed?: boolean;
  /** Has posts the reader has not seen yet. */
  fresh?: boolean;
  /** Mark like "In Bearbeitung". */
  status?: string;
  views: number;
  posts: ForumPost[];
  /** Case file shown in the staff box above the topic. */
  linkedCase?: string;
}
export interface ForumMember {
  uuid: string;
  name: string;
  skin: SkinSpec;
  rank: string;
  staff: boolean;
  banned: boolean;
  posts: number;
  memberSince: number;
  signature: string;
}
export interface ForumData {
  sections: ForumSection[];
  topics: ForumTopic[];
  members: ForumMember[];
}

// ---- stage 5: archive (PLAN 10) ---------------------------------------------------------------
export type DrawerId = '2025' | '2026' | 'personen' | 'lockdown';
export type ArchiveGroup = 'ITEM-DNA' | 'LOG & CHAT';

/** Colour key of a timeline node: the acting figure of the case or the system. */
export type ActorTone = 'owner' | 'suspect' | 'accomplice' | 'listener' | 'admin' | 'system' | 'other';

export interface TimelineNode {
  /** Shown as written: "00:30:12.337" or "14.03.2025 21:04". */
  time: string;
  title: string;
  text: string;
  actor: string | null;
  tone: ActorTone;
}

export interface CaseLink {
  caseId: string;
  title: string;
}

/** A mark of the small floor plan on a scene page, in block coordinates (x, z). */
export interface PlanMark {
  x: number;
  z: number;
  label: string;
  kind: 'place' | 'event' | 'player';
}

export interface ArchiveChatLine {
  at: number;
  kind: 'chat' | 'voice' | 'system' | 'staff';
  name: string | null;
  text: string;
  voice?: { durationMs: number; listeners: string[] };
  system?: SystemEvent;
}

export interface RadarRow {
  name: string;
  distance: number;
  lineOfSight: string;
  status: string;
  /** SNEAKING, VANISHED, IN HÖRWEITE … */
  tags: string[];
  muted: boolean;
  inVoiceRange: boolean;
  /** Direction on the scope in degrees, 0 is north, clockwise. */
  bearing: number;
}

/** The eight page types of PLAN 10.5 as a discriminated union. */
export type PageSpec =
  | {
      type: 'cover';
      data: {
        /** "memo" is the closing note at the end of a file. */
        variant: 'cover' | 'memo';
        caseId: string;
        title: string;
        status: CaseStatus;
        openedAt: number;
        officer: string;
        /** Memo only: the closing text, one paragraph per entry. */
        paragraphs: string[];
        /** Memo only: side files. */
        links: CaseLink[];
      };
    }
  | {
      type: 'dnaTrail';
      data: {
        dnaId: string;
        item: string;
        enchantments: string[];
        durability: { current: number; max: number } | null;
        nodes: TimelineNode[];
      };
    }
  | {
      type: 'coords';
      data: {
        heading: string;
        columns: string[];
        rows: string[][];
        /** Compass rose with the view direction of the key row. */
        look: { yaw: number; pitch: number; label: string } | null;
        /** Height bar: named levels in blocks. */
        heights: Array<{ label: string; y: number }>;
        note: string | null;
      };
    }
  | {
      type: 'scene';
      data: {
        heading: string;
        world: string;
        region: string;
        chunk: string;
        position: Vec3;
        daytime: string;
        weather: string;
        nearby: string[];
        plan: {
          min: [number, number];
          max: [number, number];
          boxes: Array<{ min: [number, number]; max: [number, number]; label: string }>;
          marks: PlanMark[];
        };
        hasReplay: boolean;
      };
    }
  | {
      type: 'radar';
      data: {
        heading: string;
        at: number;
        center: Vec3;
        rows: RadarRow[];
      };
    }
  | {
      type: 'protocol';
      data: {
        heading: string;
        nodes: TimelineNode[];
        /** "4,604 s" for the trap; null for procedures without a measured span. */
        duration: string | null;
        /** The shaft sketch of the redstone trap. */
        sketch: 'shaft' | null;
        notes: string[];
      };
    }
  | {
      type: 'chat';
      data: {
        heading: string;
        from: number;
        to: number;
        lines: ArchiveChatLine[];
      };
    }
  | {
      type: 'person';
      data: {
        name: string;
        uuid: Uuid;
        skin: SkinSpec;
        role: string;
        firstJoinAt: number;
        playtimeMinutes: number;
        sessionCount: number;
        warnings: string[];
        notes: string[];
        links: CaseLink[];
      };
    };
export type PageType = PageSpec['type'];

/** A folder of the cabinet (PLAN 10.4, there called CaseFile). */
export interface ArchiveFile {
  id: string;
  kind: CaseKind;
  drawer: DrawerId;
  /** Divider card of drawer 2026. */
  group: ArchiveGroup | null;
  title: string;
  status: CaseStatus;
  openedAt: number;
  /** One of the four fully written files of the case. */
  main: boolean;
  hasReplay: boolean;
  pages: PageSpec[];
}

// ---------------------------------------------------------------------------------------
// REPLAY.exe (PLAN 11). (Opus 5.5) Times inside a replay count in milliseconds since
// 07.12.2026 00:00:00.000 (00:33:40.412 is 2020412); everywhere else times are epoch ms.

export type ReplayRole = 'owner' | 'suspect' | 'accomplice' | 'listener' | 'admin';

/** What a figure does at a waypoint besides standing there (PLAN 11.5, extra waypoints). */
export type ReplayActionKind = 'open' | 'swing' | 'lever' | 'throw' | 'pickup' | 'build' | 'teleport';

export interface ReplayWaypoint {
  /** Replay time. */
  t: number;
  /** Null: the figure leaves the scene here (teleport). */
  position: Vec3 | null;
  behaviour: string;
  /** Fixed view at the waypoint (Minecraft yaw: 0 south, 90 west, 180 north). */
  look?: { yaw: number; pitch: number };
  /** Looks at a place or at another figure (by name). */
  lookAt?: Vec3 | string;
  action?: ReplayActionKind;
}

export interface ReplayFigure {
  name: string;
  uuid: Uuid;
  role: ReplayRole;
  skin: SkinSpec;
  /** False for ADMIN_01: vanished and outside the section, only radar and ghost marker. */
  inScene: boolean;
  waypoints: ReplayWaypoint[];
}

export type ReplayEventKind =
  | 'take'
  | 'mine'
  | 'tripwire'
  | 'lamp'
  | 'lever'
  | 'door'
  | 'drop'
  | 'pickup'
  | 'pin'
  | 'code'
  | 'lockdown'
  | 'server'
  | 'teleport'
  | 'destroy'
  | 'chat'
  | 'voice';

export type ReplayFilter = 'item' | 'trap' | 'lockdown' | 'chat';

export interface ReplayEvent {
  id: string;
  t: number;
  kind: ReplayEventKind;
  filter: ReplayFilter;
  actor: string | null;
  position: Vec3 | null;
  /** Chat text; empty for every other kind (the window builds the text from i18n). */
  text: string;
  /** Slows the auto slow motion down (PLAN 11.7). */
  key: boolean;
  /** Voice lines: speaking time and the people in range. */
  durationMs?: number;
  listeners?: string[];
}

export type ReplayCameraName = 'pov' | 'bodycam' | 'drone' | 'free' | 'marker';

/** One row of the column "Regie ab hier" (PLAN 11.5). */
export interface DirectorCue {
  t: number;
  camera: ReplayCameraName;
  /** Figure name, 'item' or 'chest'. */
  target?: string;
  distance?: number;
  /** Fixed stand point of the free camera. */
  pose?: { position: Vec3; lookAt: Vec3; fov: number };
  xray?: boolean;
  orbit?: { center: Vec3; radius: number; height: number; degPerSecond: number };
}

/** Where the shovel is (PLAN 11.5, "Item-Verlauf"). */
export type ReplayItemState = 'chest' | 'held' | 'entity' | 'thrown' | 'destroyed';
export interface ReplayItemPhase {
  from: number;
  state: ReplayItemState;
  holder: string | null;
  slot: string | null;
}

export interface ReplayData {
  caseId: string;
  /** Window of the case file (PLAN 11.1), already cut to the data. */
  from: number;
  to: number;
  /** Positions exist only here: 00:30:00.000 to 00:38:45.000. */
  dataFrom: number;
  dataTo: number;
  seed: number;
  sampleIntervalMs: number;
  voiceRange: number;
  radar: { radius: number; heightWindow: number; includeStaff: boolean; markVanished: boolean };
  figures: ReplayFigure[];
  events: ReplayEvent[];
  director: DirectorCue[];
  item: { dna: string; entityId: number; label: string; phases: ReplayItemPhase[] };
  /** The two fixed witness snapshots of PLAN 5 with their reference points. */
  radarFixed: { id: 'take' | 'drop'; t: number; position: Vec3; rows: Witness[] }[];
}
