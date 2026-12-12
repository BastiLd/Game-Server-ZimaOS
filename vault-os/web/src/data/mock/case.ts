// The case every screen tells (PLAN 5): places, events, movements and witnesses.
// Coordinates and times of this file are binding.
import {
  BATCH_IDS,
  CASE_IDS,
  DROP_ENTITY_ID,
  ITEM_DNA,
  PLAYERS,
  RADAR_HEIGHT_WINDOW,
  VOICE_RANGE,
} from '@/config/brand';
import { clock } from '../time';
import type {
  BatchNode,
  CaseFile,
  ItemEvent,
  ItemHit,
  ItemRecord,
  MovementTrack,
  Place,
  SideEvent,
  Vec3,
  Witness,
} from '../types';
import { playerByName } from './players';
import { createRng } from './rng';

const uuid = (name: string): string => playerByName(name).uuid;

export const PLACES: readonly Place[] = [
  {
    id: 'hut',
    name: 'Lagerhütte',
    position: [122, 64, -40],
    box: { min: [118, 64, -44], max: [126, 68, -36] },
    underground: false,
    description: 'kleine Holzhütte mit Tür nach Süden, innen die Truhe',
  },
  { id: 'chest', name: 'Truhe', position: [122, 64, -40], underground: false, description: 'Tatort 1' },
  {
    id: 'mine',
    name: 'Mineneingang',
    position: [141, 63, -22],
    underground: false,
    description: 'alte Mine, oben an der Spiralrampe',
  },
  {
    id: 'ramp',
    name: 'Spiralrampe',
    position: [141, 38, -18],
    underground: true,
    description: 'Treppe von Y 63 hinunter nach Y 12',
  },
  {
    id: 'tunnel',
    name: 'Tunnelanfang',
    position: [141, 12, -14],
    underground: true,
    description: 'unten an der Rampe, Tunnel führt nach Osten',
  },
  {
    id: 'piston',
    name: 'Kolbentür',
    position: [144, 12, -14],
    underground: true,
    description: 'zwei Kolben, die den Rückweg versperren',
  },
  {
    id: 'tripwire',
    name: 'Stolperdraht',
    position: [147, 12, -14],
    underground: true,
    description: 'im Tunnel',
  },
  {
    id: 'chamber',
    name: 'Kammer',
    position: [152.5, 12, -11.5],
    box: { min: [150, 12, -14], max: [155, 15, -9] },
    underground: true,
    description: 'Endkammer, Treffpunkt von SpielerX und SpielerY',
  },
  {
    id: 'drop',
    name: 'Drop-Punkt',
    position: [152.14, 12.0, -11.88],
    underground: true,
    description: `Tatort 2, Item-Entity #${DROP_ENTITY_ID}`,
  },
  {
    id: 'lava',
    name: 'Lava-Becken',
    position: [153, 11, -10],
    box: { min: [153, 11, -10], max: [154, 11, -9] },
    underground: true,
    description: 'Südostecke der Kammer, Becken 2×2',
  },
  {
    id: 'niche',
    name: 'Lauscher-Nische',
    position: [146, -8, -16],
    underground: true,
    description: '20 Blöcke unter dem Drop-Punkt, Tiefenschiefer',
  },
  { id: 'lever', name: 'Hebel', position: [146, -7, -17], underground: true, description: 'in der Nische' },
  {
    id: 'lamp',
    name: 'Redstone-Lampe',
    position: [146, -6, -17],
    underground: true,
    description: 'Hinweis für den Lauscher',
  },
  {
    id: 'interrogation',
    name: 'Verhörraum',
    position: [200, 80, 200],
    underground: false,
    description: 'Glasbox hoch in der Luft',
  },
];
export const placeById = (id: string): Place => {
  const place = PLACES.find((p) => p.id === id);
  if (!place) throw new Error(`unknown place: ${id}`);
  return place;
};

export const CASES: readonly CaseFile[] = [
  {
    caseId: CASE_IDS.item,
    kind: 'ITM',
    title: 'Diebstahl einer Eisenschaufel',
    status: 'open',
    openedAt: clock('00:34:10'),
    openedBy: uuid(PLAYERS.admin),
    subjectUuid: uuid(PLAYERS.suspect),
    dnaId: ITEM_DNA,
    hasReplay: true,
  },
  {
    caseId: CASE_IDS.incident,
    kind: 'LOG',
    title: 'Vorfall 00:33:40, Drop in der Kammer',
    status: 'open',
    openedAt: clock('00:34:25'),
    openedBy: uuid(PLAYERS.admin),
    subjectUuid: uuid(PLAYERS.suspect),
    dnaId: ITEM_DNA,
    hasReplay: true,
  },
  {
    caseId: CASE_IDS.lockdown,
    kind: 'LCK',
    title: `Lockdown gegen ${PLAYERS.suspect}`,
    status: 'closed',
    openedAt: clock('00:36:10'),
    openedBy: uuid(PLAYERS.admin),
    subjectUuid: uuid(PLAYERS.suspect),
    hasReplay: true,
  },
  {
    caseId: CASE_IDS.person,
    kind: 'PER',
    title: `Personenakte ${PLAYERS.suspect}`,
    status: 'open',
    openedAt: clock('00:48:00'),
    openedBy: uuid(PLAYERS.admin),
    subjectUuid: uuid(PLAYERS.suspect),
    hasReplay: false,
  },
];

export const MAIN_ITEM: ItemRecord = {
  dnaId: ITEM_DNA,
  caseId: CASE_IDS.item,
  material: 'IRON_SHOVEL',
  displayName: 'Eisenschaufel',
  enchantments: ['Effizienz II'],
  durability: { current: 241, max: 250 },
  createdAt: clock('00:25:00.118'),
  taggedAt: clock('00:25:00.118'),
  state: 'destroyed',
  lastOwnerUuid: uuid(PLAYERS.accomplice),
};

const NW = { yaw: 135, pitch: 35, label: 'Nordwest' };
/** The six stations of the item (PLAN 5, "Ereignisse"). Event #99402 is the drop. */
export const ITEM_EVENTS: readonly ItemEvent[] = [
  {
    id: 99399,
    at: clock('00:25:00.118'),
    dnaId: ITEM_DNA,
    kind: 'crafted',
    actorUuid: uuid(PLAYERS.owner),
    actorName: PLAYERS.owner,
    world: 'world',
    position: [120.4, 64.0, -40.2],
    place: 'Werkbank in der Lagerhütte',
    slots: 'Werkbank → Hotbar-Slot 2',
    details: `Item gecraftet, DNA vergeben (${ITEM_DNA})`,
    pingMs: 31,
    gamemode: 'SURVIVAL',
    look: { yaw: 90, pitch: 40, label: 'West' },
    caseId: null,
    entityId: null,
  },
  {
    id: 99400,
    at: clock('00:28:10.502'),
    dnaId: ITEM_DNA,
    kind: 'stored',
    actorUuid: uuid(PLAYERS.owner),
    actorName: PLAYERS.owner,
    world: 'world',
    position: [122, 64, -40],
    place: 'Truhe in der Lagerhütte',
    slots: 'Hotbar-Slot 2 → Truhen-Slot 12',
    details: 'In Truhe gelegt',
    pingMs: 29,
    gamemode: 'SURVIVAL',
    look: { yaw: 180, pitch: 30, label: 'Nord' },
    caseId: null,
    entityId: null,
  },
  {
    id: 99401,
    at: clock('00:30:12.337'),
    dnaId: ITEM_DNA,
    kind: 'taken',
    actorUuid: uuid(PLAYERS.suspect),
    actorName: PLAYERS.suspect,
    world: 'world',
    position: [122, 64, -40],
    place: 'Truhe in der Lagerhütte',
    slots: 'Truhen-Slot 12 → Hotbar-Slot 4',
    details: 'Aus Truhe genommen',
    pingMs: 24,
    gamemode: 'SURVIVAL',
    look: NW,
    caseId: CASE_IDS.item,
    entityId: null,
  },
  {
    id: 99402,
    at: clock('00:33:40.412'),
    dnaId: ITEM_DNA,
    kind: 'dropped',
    actorUuid: uuid(PLAYERS.suspect),
    actorName: PLAYERS.suspect,
    world: 'world',
    position: [152.14, 12.0, -11.88],
    place: 'Kammer, Drop-Punkt',
    slots: 'Hotbar-Slot 4 → Welt',
    details: 'Item gedroppt (Taste Q)',
    pingMs: 27,
    gamemode: 'SURVIVAL',
    look: { yaw: 315, pitch: 12, label: 'Südost' },
    caseId: CASE_IDS.incident,
    entityId: DROP_ENTITY_ID,
  },
  {
    id: 99403,
    at: clock('00:33:42.540'),
    dnaId: ITEM_DNA,
    kind: 'picked_up',
    actorUuid: uuid(PLAYERS.accomplice),
    actorName: PLAYERS.accomplice,
    world: 'world',
    position: [152.4, 12.0, -11.6],
    place: 'Kammer',
    slots: 'Welt → Inventar-Slot 12',
    details: 'Item aufgehoben',
    pingMs: 42,
    gamemode: 'SURVIVAL',
    look: NW,
    caseId: CASE_IDS.incident,
    entityId: DROP_ENTITY_ID,
  },
  {
    id: 99404,
    at: clock('00:38:40.200'),
    dnaId: ITEM_DNA,
    kind: 'destroyed',
    actorUuid: null,
    actorName: null,
    world: 'world',
    position: [153, 11, -10],
    place: 'Lava-Becken in der Kammer',
    slots: 'Inventar-Slot 12 → Welt → Lava',
    details: `Item in Lava zerstört, letzter Besitzer ${PLAYERS.accomplice}`,
    pingMs: null,
    gamemode: null,
    look: null,
    caseId: CASE_IDS.item,
    entityId: null,
  },
];

/** The other events of the night (PLAN 5), shown between the stations and used by the replay. */
export const SIDE_EVENTS: readonly SideEvent[] = [
  {
    at: clock('00:31:20'),
    actorName: PLAYERS.suspect,
    position: [141, 63, -22],
    text: 'betritt die Mine',
    details: 'schleicht ab hier',
  },
  {
    at: clock('00:33:11.300'),
    actorName: PLAYERS.suspect,
    position: [147, 12, -14],
    text: 'Stolperdraht ausgelöst',
    details: 'Signal läuft durch den Redstone-Schacht',
  },
  {
    at: clock('00:33:12.100'),
    actorName: null,
    position: [146, -6, -17],
    text: 'Redstone-Lampe in der Nische leuchtet',
    details: 'Hinweis für den Lauscher',
  },
  {
    at: clock('00:33:14.200'),
    actorName: PLAYERS.listener,
    position: [146, -7, -17],
    text: 'Hebel umgelegt',
    details: 'Redstone-Leitung leuchtet rot',
  },
  {
    at: clock('00:33:15.904'),
    actorName: null,
    position: [144, 12, -14],
    text: 'Kolbentür schließt',
    details: 'Rückweg versperrt',
  },
  {
    at: clock('00:36:02'),
    actorName: PLAYERS.admin,
    position: null,
    text: 'Sicherheits-PIN bestätigt (Stufe 2)',
    details: 'vor dem Lockdown',
  },
  {
    at: clock('00:36:07'),
    actorName: PLAYERS.admin,
    position: null,
    text: 'In-Game-Code bestätigt (Stufe 3)',
    details: '/auth 482913',
  },
  {
    at: clock('00:36:10.000'),
    actorName: PLAYERS.admin,
    position: [151.0, 12.0, -10.5],
    text: 'Lockdown ausgelöst',
    details: `${PLAYERS.suspect} friert an Ort und Stelle ein, ${CASE_IDS.lockdown}`,
  },
  {
    at: clock('00:36:40.000'),
    actorName: PLAYERS.admin,
    position: [200, 80, 200],
    text: 'In den Verhörraum versetzt',
    details: 'isolierter Verhör-Chat',
  },
  {
    at: clock('00:41:55.320'),
    actorName: PLAYERS.suspect,
    position: [200, 80, 200],
    text: 'Verlässt das Spiel während des Lockdowns',
    details: 'Anti-Combat-Log: Inventar gesperrt, NPC-Klon bleibt stehen',
  },
  {
    at: clock('00:44:03.118'),
    actorName: PLAYERS.suspect,
    position: [200, 80, 200],
    text: 'Betritt das Spiel erneut',
    details: 'sofort wieder im Lockdown',
  },
];

const wp = (time: string, position: Vec3, behaviour: string) => ({ at: clock(time), position, behaviour });
/** Waypoints (PLAN 5, "Bewegungen"); the replay interpolates between them. */
export const MOVEMENTS: readonly MovementTrack[] = [
  {
    playerUuid: uuid(PLAYERS.suspect),
    playerName: PLAYERS.suspect,
    waypoints: [
      wp('00:30:00', [123.5, 64, -38.6], 'steht vor der Truhe'),
      wp('00:30:40', [131.5, 64, -31.0], 'sprintet'),
      wp('00:31:00', [136.0, 63, -26.0], 'geht, schaut sich um'),
      wp('00:31:20', [141.0, 63, -22.0], 'Mineneingang, schleicht ab hier'),
      wp('00:32:14', [141.0, 12, -14.0], 'unten an der Rampe'),
      wp('00:32:40', [146.0, 12, -14.0], 'bleibt stehen, schaut sich um'),
      wp('00:33:11.300', [147.0, 12, -14.0], 'tritt auf den Stolperdraht'),
      wp('00:33:20', [150.0, 12, -13.0], 'sprintet in die Kammer'),
      wp('00:33:38', [152.1, 12, -11.9], 'bleibt stehen, droppt um 00:33:40.412'),
    ],
  },
  {
    playerUuid: uuid(PLAYERS.accomplice),
    playerName: PLAYERS.accomplice,
    waypoints: [
      wp('00:30:00', [150.0, 64, -10.0], 'läuft zur Mine'),
      wp('00:30:41', [141.0, 63, -22.0], 'betritt die Rampe'),
      wp('00:31:40', [155.1, 12, -8.9], 'wartet in der Kammer, Blick Nordwest (Yaw 135°)'),
      wp('00:33:42.540', [152.4, 12, -11.6], 'hebt das Item auf'),
      wp('00:33:50', [153.5, 12, -10.2], 'geht zurück'),
    ],
  },
  {
    playerUuid: uuid(PLAYERS.listener),
    playerName: PLAYERS.listener,
    waypoints: [
      wp('00:30:00', [146, -8, -16], 'schleicht in der Nische, Armschwung beim Hebel um 00:33:14.200'),
    ],
  },
  {
    playerUuid: uuid(PLAYERS.owner),
    playerName: PLAYERS.owner,
    waypoints: [wp('00:30:00', [118.0, 64, -52.0], 'steht nördlich hinter der Hütte, Blick Nord, baut')],
  },
  {
    playerUuid: uuid(PLAYERS.admin),
    playerName: PLAYERS.admin,
    waypoints: [wp('00:30:00', [190, 75, 40], 'unsichtbar (Vanish), bewegt sich nicht')],
  },
];

interface WitnessRow {
  name: string;
  distance: number;
  los: Witness['lineOfSight'];
  losLabel: string;
  /** Height difference to the event in blocks (positive: higher). */
  dy: number;
  sneaking?: boolean;
  vanished?: boolean;
  status: string;
}
const witnesses = (caseId: string, time: string, rows: WitnessRow[]): Witness[] =>
  rows.map((row) => ({
    caseId,
    at: clock(time),
    playerUuid: uuid(row.name),
    playerName: row.name,
    distance: row.distance,
    lineOfSight: row.los,
    lineOfSightLabel: row.losLabel,
    inVoiceRange: row.distance <= VOICE_RANGE,
    muted: Math.abs(row.dy) > RADAR_HEIGHT_WINDOW,
    sneaking: Boolean(row.sneaking),
    vanished: Boolean(row.vanished),
    status: row.status,
  }));

/** Witness radar (PLAN 5): radius 128 blocks, height window ±32 blocks, voice range 48 blocks. */
export const WITNESSES: Readonly<Record<string, Witness[]>> = {
  [CASE_IDS.incident]: witnesses(CASE_IDS.incident, '00:33:40.412', [
    {
      name: PLAYERS.accomplice,
      distance: 4.2,
      los: 'clear',
      losLabel: 'frei',
      dy: 0,
      status: `Blick Nordwest, schaut direkt zu ${PLAYERS.suspect}`,
    },
    {
      name: PLAYERS.listener,
      distance: 21.3,
      los: 'wall',
      losLabel: 'Wand dazwischen',
      dy: -20,
      sneaking: true,
      status: 'SNEAKING',
    },
    {
      name: PLAYERS.owner,
      distance: 74.0,
      los: 'wall',
      losLabel: 'Wand dazwischen',
      dy: 52,
      status: 'außerhalb der Hörweite, 52 Blöcke höher',
    },
    {
      name: PLAYERS.admin,
      distance: 90.0,
      los: 'wall',
      losLabel: 'Wand dazwischen',
      dy: 63,
      vanished: true,
      status: 'VANISHED, außerhalb der Hörweite, 63 Blöcke höher',
    },
  ]),
  [CASE_IDS.item]: witnesses(CASE_IDS.item, '00:30:12.337', [
    {
      name: PLAYERS.owner,
      distance: 12.6,
      los: 'wall',
      losLabel: 'Wand dazwischen (Hütte)',
      dy: 0,
      status: 'baut, Blick Nord',
    },
    {
      name: PLAYERS.accomplice,
      distance: 41.0,
      los: 'wall',
      losLabel: 'Wand dazwischen (Hütte)',
      dy: 0,
      status: 'steht, hält Ausschau (Blick Nordwest zur Hütte)',
    },
    {
      name: PLAYERS.listener,
      distance: 79.6,
      los: 'earth',
      losLabel: 'Erde dazwischen',
      dy: -72,
      sneaking: true,
      status: 'SNEAKING, außerhalb der Hörweite, 72 Blöcke tiefer',
    },
    {
      name: PLAYERS.admin,
      distance: 105.6,
      los: 'wall',
      losLabel: 'Wand dazwischen',
      dy: 11,
      vanished: true,
      status: 'VANISHED',
    },
  ]),
};

/** People in sight for the stations that have no radar snapshot of their own. */
export const EVENT_WITNESSES: Readonly<Record<number, Witness[]>> = {
  99399: [],
  99400: [],
  99401: WITNESSES[CASE_IDS.item] ?? [],
  99402: WITNESSES[CASE_IDS.incident] ?? [],
  99403: witnesses(CASE_IDS.incident, '00:33:42.540', [
    {
      name: PLAYERS.suspect,
      distance: 0.4,
      los: 'clear',
      losLabel: 'frei',
      dy: 0,
      status: 'steht, Blick Südost',
    },
    {
      name: PLAYERS.listener,
      distance: 21.3,
      los: 'wall',
      losLabel: 'Wand dazwischen',
      dy: -20,
      sneaking: true,
      status: 'SNEAKING',
    },
  ]),
  99404: witnesses(CASE_IDS.item, '00:38:40.200', [
    {
      name: PLAYERS.accomplice,
      distance: 1.1,
      los: 'clear',
      losLabel: 'frei',
      dy: 1,
      status: 'steht am Beckenrand',
    },
  ]),
};

/** Batch example for the DNA search (PLAN 5). */
export const BATCH_TREE: BatchNode = {
  batchId: BATCH_IDS.parent,
  material: 'Diamant',
  quantity: 64,
  note: 'Ursprungs-Charge, abgebaut von SpielerA',
  at: clock('00:05:12'),
  children: [
    {
      batchId: BATCH_IDS.child,
      material: 'Diamant',
      quantity: 10,
      note: `entnommen von ${PLAYERS.suspect} um 00:12:31`,
      at: clock('00:12:31'),
      children: [],
    },
    {
      batchId: BATCH_IDS.rest,
      material: 'Diamant',
      quantity: 54,
      note: 'Rest in der Truhe 122, 64, -40',
      at: clock('00:12:31'),
      children: [],
    },
  ],
};

/** Stations of the batch: formed in the chest, then split by the suspect. */
export const BATCH_EVENTS: readonly ItemEvent[] = [
  {
    id: 99311,
    at: clock('00:05:12'),
    dnaId: BATCH_IDS.parent,
    kind: 'stored',
    actorUuid: uuid(PLAYERS.owner),
    actorName: PLAYERS.owner,
    world: 'world',
    position: [122, 64, -40],
    place: 'Truhe in der Lagerhütte',
    slots: 'Inventar-Slot 3 → Truhen-Slot 4',
    details: `Charge gebildet, 64 Diamanten (${BATCH_IDS.parent})`,
    pingMs: 30,
    gamemode: 'SURVIVAL',
    look: { yaw: 180, pitch: 30, label: 'Nord' },
    caseId: null,
    entityId: null,
  },
  {
    id: 99342,
    at: clock('00:12:31'),
    dnaId: BATCH_IDS.parent,
    kind: 'split',
    actorUuid: uuid(PLAYERS.suspect),
    actorName: PLAYERS.suspect,
    world: 'world',
    position: [122, 64, -40],
    place: 'Truhe in der Lagerhütte',
    slots: 'Truhen-Slot 4 → Inventar-Slot 9',
    details: `10 Diamanten entnommen (${BATCH_IDS.child}), Rest ${BATCH_IDS.rest} bleibt in der Truhe`,
    pingMs: 26,
    gamemode: 'SURVIVAL',
    look: NW,
    caseId: null,
    entityId: null,
  },
];

const FILLER_ITEMS = [
  'Diamantspitzhacke',
  'Netheritschwert',
  'Elytren',
  'Bogen',
  'Dreizack',
  'Eisenaxt',
  'Angel',
  'Goldhelm',
] as const;
/**
 * (Opus 5.5) Round after stage 10, part B: the Minecraft material of each filler item, so that
 * a resource pack (item/<material>) can draw it in the DNA search.
 */
export const FILLER_MATERIALS: Readonly<Record<(typeof FILLER_ITEMS)[number], string>> = {
  Diamantspitzhacke: 'DIAMOND_PICKAXE',
  Netheritschwert: 'NETHERITE_SWORD',
  Elytren: 'ELYTRA',
  Bogen: 'BOW',
  Dreizack: 'TRIDENT',
  Eisenaxt: 'IRON_AXE',
  Angel: 'FISHING_ROD',
  Goldhelm: 'GOLDEN_HELMET',
};
const FILLER_OWNERS = [
  'NordwindMC',
  'Lavendel',
  'KaktusKai',
  'Pixelfuchs',
  'BauMeisterTom',
  'Tannenzapfen',
  'LavaLisa',
  'KupferKarl',
] as const;

function buildHits(): ItemHit[] {
  const rng = createRng(2);
  const hits: ItemHit[] = [
    {
      id: ITEM_DNA,
      caseId: CASE_IDS.item,
      label: 'Eisenschaufel, Effizienz II',
      lastOwner: PLAYERS.accomplice,
      active: false,
      kind: 'item',
      lastSeenAt: clock('00:38:40.200'),
      position: [153, 11, -10],
    },
    {
      id: BATCH_IDS.parent,
      caseId: '2026-ITM-04410',
      label: '64 Diamanten (Charge)',
      lastOwner: PLAYERS.suspect,
      active: true,
      kind: 'batch',
      lastSeenAt: clock('00:12:31'),
      position: [122, 64, -40],
    },
  ];
  FILLER_ITEMS.forEach((label, i) => {
    const number = 88492 - (i + 1) * rng.int(7, 61);
    hits.push({
      id: `#DNA-${number}`,
      caseId: `2026-ITM-${number}`,
      label,
      lastOwner: FILLER_OWNERS[i % FILLER_OWNERS.length] as string,
      active: !rng.chance(0.25),
      kind: 'item',
      lastSeenAt: clock('00:00:00') - rng.int(1, 40) * 86400000 + rng.int(0, 86399) * 1000,
      position: [rng.int(-400, 400), rng.int(11, 90), rng.int(-400, 400)],
    });
  });
  return hits;
}
export const ITEM_HITS: readonly ItemHit[] = buildHits();
