// Mock data of KARTE.exe (PLAN 9.16): markers from the event tables of the case.
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { clock } from '../time';
import type { MapData, MapMarker, Place } from '../types';
import { ITEM_EVENTS, MOVEMENTS, PLACES, SIDE_EVENTS } from './case';

export const MAP_BOUNDS = { minX: -340, maxX: 260, minZ: -100, maxZ: 260 } as const;

const itemMarkers: MapMarker[] = ITEM_EVENTS.map((event) => ({
  id: `item-${event.id}`,
  kind: 'item',
  at: event.at,
  title: `#${event.id} ${event.details}`,
  actor: event.actorName,
  position: event.position,
  caseId: event.caseId ?? CASE_IDS.item,
}));

const sideMarkers: MapMarker[] = SIDE_EVENTS.flatMap((event, i): MapMarker[] => {
  if (!event.position) return [];
  const text = event.text.toLowerCase();
  const kind = text.includes('stolperdraht')
    ? 'trap'
    : text.includes('lockdown') || text.includes('verhör') || text.includes('festgesetzt')
      ? 'lockdown'
      : 'event';
  return [
    {
      id: `side-${i}`,
      kind,
      at: event.at,
      title: event.text,
      actor: event.actorName,
      position: event.position,
      caseId: kind === 'lockdown' ? CASE_IDS.lockdown : CASE_IDS.incident,
    },
  ];
});

const chest = PLACES.find((place) => place.id === 'chest');
const containers: MapMarker[] = chest
  ? [
      {
        id: 'container-chest',
        kind: 'container',
        at: null,
        title: 'Truhe in der Lagerhütte (Slot 12)',
        actor: null,
        position: chest.position,
        caseId: CASE_IDS.item,
      },
    ]
  : [];

/** Two points of section 5 that are no scene of the case but belong on the map. */
const EXTRA_PLACES: Place[] = [
  {
    id: 'spawn',
    name: 'Spawn',
    position: [12, 68, -45],
    underground: false,
    description: 'Spawnpunkt der Welt',
  },
  {
    id: 'last-seen',
    name: `Letzte Position ${PLAYERS.accomplice}`,
    position: [-310, 70, 205],
    underground: false,
    description: 'Verbindung um 17:20:30 verloren',
  },
];

export const MAP_DATA: MapData = {
  bounds: { ...MAP_BOUNDS },
  places: [...PLACES, ...EXTRA_PLACES],
  tracks: [...MOVEMENTS],
  markers: [...itemMarkers, ...sideMarkers, ...containers],
  from: clock('00:25:00'),
  to: clock('00:44:03'),
};
