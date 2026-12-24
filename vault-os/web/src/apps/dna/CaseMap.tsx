'use client';

import { useMemo } from 'react';
import { fmtCoords } from '@/data/format';
import type { ItemEvent, MovementTrack, Place, Player, Vec3 } from '@/data/types';
import { de } from '@/i18n/de';
import { cx } from '@/ui';
import s from './dna.module.css';

const t = de.dna;
const PAD = 6;
/** Standing figures this close to the scene still belong on the map. */
const NEAR = 16;
const SURFACE_Y = 60;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Places that are drawn as part of another one and get no marker of their own. */
const MERGED = new Set(['chest', 'drop', 'lever', 'lamp']);

export interface CaseMapProps {
  size: number;
  places: readonly Place[];
  tracks: readonly MovementTrack[];
  events: readonly ItemEvent[];
  players: ReadonlyMap<string, Player>;
  showPath: boolean;
  /** The small preview has no letters, grid labels or legend. */
  compact?: boolean;
}

interface Bounds {
  x0: number;
  z0: number;
  span: number;
}

function boundsOf(points: Vec3[]): Bounds {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[2]);
  const minX = Math.min(...xs) - PAD;
  const minZ = Math.min(...zs) - PAD;
  const span = Math.max(Math.max(...xs) + PAD - minX, Math.max(...zs) + PAD - minZ, 40);
  return { x0: Math.floor(minX), z0: Math.floor(minZ), span: Math.ceil(span) };
}

/** Top view of the scene: north is up, one grid cell is eight blocks. */
export function CaseMap({ size, places, tracks, events, players, showPath, compact = false }: CaseMapProps) {
  const model = useMemo(() => {
    const moving = tracks.filter((track) => track.waypoints.length > 1);
    const core: Vec3[] = [
      ...events.map((e) => e.position),
      ...moving.flatMap((track) => track.waypoints.map((w) => w.position)),
    ];
    const rough = boundsOf(core.length ? core : [[0, 64, 0]]);
    const near = tracks
      .filter((track) => track.waypoints.length === 1)
      .map((track) => (track.waypoints[0] as { position: Vec3 }).position)
      .filter(
        (p) =>
          p[0] >= rough.x0 - NEAR &&
          p[0] <= rough.x0 + rough.span + NEAR &&
          p[2] >= rough.z0 - NEAR &&
          p[2] <= rough.z0 + rough.span + NEAR,
      );
    const bounds = boundsOf(core.length ? [...core, ...near] : [[0, 64, 0]]);
    const inside = (p: Vec3): boolean =>
      p[0] >= bounds.x0 &&
      p[0] <= bounds.x0 + bounds.span &&
      p[2] >= bounds.z0 &&
      p[2] <= bounds.z0 + bounds.span;
    const visiblePlaces = places.filter((place) => !MERGED.has(place.id) && inside(place.position));
    const outside = tracks.filter(
      (track) => track.waypoints.length === 1 && !inside((track.waypoints[0] as { position: Vec3 }).position),
    );
    return { bounds, inside, visiblePlaces, outside };
  }, [events, places, tracks]);

  const { bounds, inside, visiblePlaces, outside } = model;
  const k = size / bounds.span;
  const px = (x: number): number => (x - bounds.x0) * k;
  const pz = (z: number): number => (z - bounds.z0) * k;
  const colour = (uuid: string): string => `var(--map-p${Math.min(4, players.get(uuid)?.colorIndex ?? 4)})`;
  const firstLine = Math.ceil(bounds.x0 / 8) * 8;
  const firstRow = Math.ceil(bounds.z0 / 8) * 8;
  const lines = Array.from(
    { length: Math.floor((bounds.x0 + bounds.span - firstLine) / 8) + 1 },
    (_, i) => firstLine + i * 8,
  );
  const rows = Array.from(
    { length: Math.floor((bounds.z0 + bounds.span - firstRow) / 8) + 1 },
    (_, i) => firstRow + i * 8,
  );

  // Stations that share a block are laid out side by side.
  const stationSlots = new Map<string, number>();
  const stations = events.map((event, i) => {
    const key = `${Math.round(event.position[0])}:${Math.round(event.position[2])}`;
    const slot = stationSlots.get(key) ?? 0;
    stationSlots.set(key, slot + 1);
    return { event, number: i + 1, slot };
  });
  const box = compact ? 7 : 15;

  return (
    <div className={cx(s.mapWrap, compact && s.mapCompact)}>
      <svg
        className={s.map}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={t.mapAria}
      >
        <rect width={size} height={size} className={s.mapBg} />
        {lines.map((x) => (
          <line key={`x${x}`} x1={px(x)} x2={px(x)} y1={0} y2={size} className={s.mapGrid} />
        ))}
        {rows.map((z) => (
          <line key={`z${z}`} y1={pz(z)} y2={pz(z)} x1={0} x2={size} className={s.mapGrid} />
        ))}
        {compact
          ? null
          : lines
              .filter((x, i) => i % 2 === 1 && px(x) < size - 34)
              .map((x) => (
                <text key={`lx${x}`} x={px(x) + 3} y={13} className={s.mapAxis}>
                  {x}
                </text>
              ))}
        {compact
          ? null
          : rows
              .filter((z, i) => i % 2 === 1 && pz(z) > 24)
              .map((z) => (
                <text key={`lz${z}`} x={3} y={pz(z) - 3} className={s.mapAxis}>
                  {z}
                </text>
              ))}
        {visiblePlaces.map((place) =>
          place.box ? (
            <rect
              key={place.id}
              x={px(place.box.min[0])}
              y={pz(place.box.min[2])}
              width={(place.box.max[0] - place.box.min[0] + 1) * k}
              height={(place.box.max[2] - place.box.min[2] + 1) * k}
              className={cx(s.mapBuild, place.underground && s.mapBelow, place.id === 'lava' && s.mapLava)}
            />
          ) : place.id === 'ramp' ? (
            <circle
              key={place.id}
              cx={px(place.position[0] + 0.5)}
              cy={pz(place.position[2] + 0.5)}
              r={4 * k}
              className={cx(s.mapBuild, s.mapBelow)}
            />
          ) : (
            <rect
              key={place.id}
              x={px(place.position[0] + 0.5) - 3}
              y={pz(place.position[2] + 0.5) - 3}
              width={6}
              height={6}
              className={s.mapPoint}
            />
          ),
        )}
        {showPath
          ? tracks.map((track) => {
              const stroke = colour(track.playerUuid);
              const points = track.waypoints.map((w) => w.position);
              const last = points[points.length - 1] as Vec3;
              if (!inside(last)) return null;
              return (
                <g key={track.playerUuid} data-map-track={track.playerName}>
                  {points.slice(1).map((to, i) => {
                    const from = points[i] as Vec3;
                    const below = from[1] < SURFACE_Y && to[1] < SURFACE_Y;
                    return (
                      <line
                        key={i}
                        x1={px(from[0])}
                        y1={pz(from[2])}
                        x2={px(to[0])}
                        y2={pz(to[2])}
                        stroke={stroke}
                        className={cx(s.mapPath, below && s.mapPathBelow)}
                      />
                    );
                  })}
                  <circle
                    cx={px(last[0])}
                    cy={pz(last[2])}
                    r={compact ? 3 : 5}
                    fill={stroke}
                    className={s.mapFigure}
                  />
                </g>
              );
            })
          : null}
        {stations.map(({ event, number, slot }) => (
          <g
            key={event.id}
            transform={`translate(${px(event.position[0]) - box / 2 + slot * (box + 1)}, ${pz(event.position[2]) - box - 4})`}
          >
            <rect width={box} height={box} className={s.mapStation} />
            {compact ? null : (
              <text x={box / 2} y={box - 3} textAnchor="middle" className={s.mapStationText}>
                {number}
              </text>
            )}
          </g>
        ))}
        {compact
          ? null
          : visiblePlaces.map((place, i) => {
              const anchor: Vec3 = place.box
                ? [place.box.min[0], 0, place.box.max[2] + 1]
                : [place.position[0] + 0.5, 0, place.position[2] + 0.5];
              return (
                <text
                  key={place.id}
                  x={px(anchor[0]) + (place.box ? 2 : -4)}
                  y={pz(anchor[2]) + (place.box ? 14 : 18)}
                  className={s.mapLetter}
                >
                  {LETTERS[i]}
                </text>
              );
            })}
        {compact ? null : (
          <g transform={`translate(${size - 26}, 8)`} aria-hidden="true">
            <path d="M10 0 L18 18 L10 13 L2 18 Z" className={s.mapNorth} />
            <text x={10} y={33} textAnchor="middle" className={s.mapAxis}>
              {t.mapNorth}
            </text>
          </g>
        )}
      </svg>
      {compact ? null : (
        <div className={s.legend}>
          <h4 className={s.legendTitle}>{t.mapLegend}</h4>
          <ul className={s.legendList}>
            {visiblePlaces.map((place, i) => (
              <li key={place.id}>
                <span className={s.legendKey}>{LETTERS[i]}</span>
                {place.name} <span className={s.legendCoords}>{fmtCoords(place.position)}</span>
              </li>
            ))}
          </ul>
          {showPath && tracks.length > 0 ? (
            <ul className={s.legendList} data-map-people="true">
              {tracks.map((track) => {
                const last = track.waypoints[track.waypoints.length - 1];
                return (
                  <li key={track.playerUuid}>
                    <span className={s.legendFigure} style={{ background: colour(track.playerUuid) }} />
                    {track.playerName}
                    <span className={s.legendCoords}>{last ? fmtCoords(last.position) : ''}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <ul className={s.legendList}>
            <li>
              <span className={cx(s.legendLine)} /> {t.mapAbove}
            </li>
            <li>
              <span className={cx(s.legendLine, s.legendLineBelow)} /> {t.mapBelow}
            </li>
            <li>
              <span className={s.legendStation} /> {t.mapStation}
            </li>
          </ul>
          {!showPath ? <p className={s.legendNote}>{t.mapPathOff}</p> : null}
          {tracks.length === 0 ? <p className={s.legendNote}>{t.mapNoTrack}</p> : null}
          {outside.length > 0 ? (
            <p className={s.legendNote}>
              {t.mapOutside(outside.map((track) => track.playerName).join(', '))}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
