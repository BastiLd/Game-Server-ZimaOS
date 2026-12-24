// Canvas painter of KARTE.exe (PLAN 9.16). Pure: everything it needs comes in the model,
// so the component only decides when to repaint.
import type { ThemeName } from '@/config/brand';
import type {
  MapData,
  MapMarker,
  MovementTrack,
  OnlinePlayer,
  Place,
  Player,
  Vec3,
  WorldName,
} from '@/data/types';
import { terrainCanvas } from '@/lib/terrain';
import type { PickResult } from '@/state/mapPick';

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
export const SURFACE_Y = 40;

export const LAYER_IDS = [
  'live',
  'tracks',
  'events',
  'containers',
  'trap',
  'lockdown',
  'radius',
  'chunks',
  'grid',
  'labels',
] as const;
export type LayerId = (typeof LAYER_IDS)[number];
export type Level = 'surface' | 'tunnel' | 'niche';

export interface MapView {
  /** Block coordinate in the middle of the canvas. */
  cx: number;
  cz: number;
  /** Pixels per block. */
  zoom: number;
}

export interface MapColors {
  bg: string;
  grid: string;
  build: string;
  lava: string;
  text: string;
  field: string;
  fieldText: string;
  accent: string;
  error: string;
  warn: string;
  info: string;
  gold: string;
  players: string[];
}

export interface PlanLabels {
  tunnel: string;
  door: string;
  wire: string;
  chamber: string;
  lava: string;
  niche: string;
  shaft: string;
  ramp: string;
}

export interface DrawModel {
  theme: ThemeName;
  /** (Opus 5.6) Which world the terrain shows; the overworld when left out. */
  world?: WorldName;
  data: MapData;
  view: MapView;
  width: number;
  height: number;
  dpr: number;
  layers: Record<LayerId, boolean>;
  level: Level;
  players: ReadonlyMap<string, Player>;
  shownTracks: ReadonlySet<string>;
  time: number;
  /** Null while the server is down. */
  live: readonly OnlinePlayer[] | null;
  selectedMarker: string | null;
  point: { x: number; z: number } | null;
  pick: PickResult | null;
  colors: MapColors;
  fontFamily: string;
  fontSize: number;
  plans: PlanLabels;
  radiusLabel: string;
  north: string;
  /**
   * (Opus 5.5) Look of the replay mini map: figures as dots without track lines, and no
   * markers, edge labels or north arrow.
   */
  compact?: boolean;
}

export function readColors(el: Element): MapColors {
  const css = getComputedStyle(el);
  const get = (name: string): string => css.getPropertyValue(name).trim() || '#000000';
  return {
    bg: get('--map-bg'),
    grid: get('--map-grid'),
    build: get('--map-build'),
    lava: get('--map-lava'),
    text: get('--c-field-text'),
    field: get('--c-field'),
    fieldText: get('--c-field-text'),
    accent: get('--c-select-bg'),
    error: get('--c-error'),
    warn: get('--c-warn'),
    info: get('--c-info'),
    gold: get('--gold'),
    players: [0, 1, 2, 3, 4].map((i) => get(`--map-p${i}`)),
  };
}

export const clampZoom = (zoom: number): number => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

export function clampView(view: MapView, data: MapData): MapView {
  const { bounds } = data;
  return {
    zoom: clampZoom(view.zoom),
    cx: Math.max(bounds.minX, Math.min(bounds.maxX, view.cx)),
    cz: Math.max(bounds.minZ, Math.min(bounds.maxZ, view.cz)),
  };
}

/** The view that shows a box of blocks with some air around it. */
export function fitView(
  box: { minX: number; maxX: number; minZ: number; maxZ: number },
  width: number,
  height: number,
  pad = 6,
): MapView {
  const spanX = box.maxX - box.minX + pad * 2;
  const spanZ = box.maxZ - box.minZ + pad * 2;
  const zoom = clampZoom(Math.min(width / spanX, height / spanZ));
  return { cx: (box.minX + box.maxX) / 2, cz: (box.minZ + box.maxZ) / 2, zoom };
}

/** Box around everything that moves or happens in the case. */
export function caseBox(data: MapData): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const points: Vec3[] = [
    ...data.tracks
      .filter((track) => track.waypoints.length > 1)
      .flatMap((track) => track.waypoints.map((w) => w.position)),
    ...data.markers.filter((marker) => marker.kind === 'item').map((marker) => marker.position),
  ];
  if (!points.length) return data.bounds;
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[2]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export const toScreen = (
  view: MapView,
  width: number,
  height: number,
  x: number,
  z: number,
): [number, number] => [(x - view.cx) * view.zoom + width / 2, (z - view.cz) * view.zoom + height / 2];
export const toWorld = (
  view: MapView,
  width: number,
  height: number,
  sx: number,
  sy: number,
): [number, number] => [(sx - width / 2) / view.zoom + view.cx, (sy - height / 2) / view.zoom + view.cz];

/** Where a player is at a time: on the line between the two way points around it. */
export function positionAt(track: MovementTrack, time: number): Vec3 {
  const points = track.waypoints;
  const first = points[0];
  if (!first) return [0, 64, 0];
  if (time <= first.at) return first.position;
  for (let i = 1; i < points.length; i += 1) {
    const to = points[i];
    const from = points[i - 1];
    if (!to || !from) break;
    if (time <= to.at) {
      const k = (time - from.at) / Math.max(1, to.at - from.at);
      return [
        from.position[0] + (to.position[0] - from.position[0]) * k,
        from.position[1] + (to.position[1] - from.position[1]) * k,
        from.position[2] + (to.position[2] - from.position[2]) * k,
      ];
    }
  }
  return (points[points.length - 1] ?? first).position;
}

const onLevel = (level: Level, y: number): boolean =>
  level === 'surface' ? true : level === 'tunnel' ? y >= 0 && y < SURFACE_Y : y < 0;

const layerOf = (marker: MapMarker): LayerId =>
  marker.kind === 'container'
    ? 'containers'
    : marker.kind === 'trap'
      ? 'trap'
      : marker.kind === 'lockdown'
        ? 'lockdown'
        : 'events';

export interface MarkerSpot {
  marker: MapMarker;
  x: number;
  y: number;
}

/** Screen positions of the visible markers. Markers on the same block stand side by side. */
export function markerSpots(
  model: Pick<DrawModel, 'data' | 'view' | 'width' | 'height' | 'layers' | 'level'>,
): MarkerSpot[] {
  const slots = new Map<string, number>();
  const spots: MarkerSpot[] = [];
  for (const marker of model.data.markers) {
    if (!model.layers[layerOf(marker)] || !onLevel(model.level, marker.position[1])) continue;
    const key = `${Math.round(marker.position[0])}:${Math.round(marker.position[2])}`;
    const slot = slots.get(key) ?? 0;
    slots.set(key, slot + 1);
    const [x, y] = toScreen(
      model.view,
      model.width,
      model.height,
      marker.position[0] + 0.5,
      marker.position[2] + 0.5,
    );
    spots.push({ marker, x: x + slot * 16, y });
  }
  return spots;
}

/**
 * (Opus 5.6) Labels are collected while the map is drawn and placed at the end, so that no name
 * covers another one: a label that would, moves to a free spot beside it.
 */
interface Label {
  text: string;
  x: number;
  y: number;
  width: number;
  color?: string;
  /** 'fixed' never moves, 'edge' (coordinates) is left out where there is no room. */
  kind: 'fixed' | 'free' | 'edge';
}
let labels: Label[] = [];

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color?: string,
  kind: Label['kind'] = 'free',
): void {
  labels.push({ text, x, y, width: ctx.measureText(text).width, color, kind });
}

export type LabelBox = readonly [left: number, top: number, right: number, bottom: number];

/** Index of the first wished place whose box touches no taken one, or -1. */
export function freePlace(places: ReadonlyArray<LabelBox>, taken: readonly LabelBox[]): number {
  return places.findIndex((a) =>
    taken.every((b) => a[2] <= b[0] || a[0] >= b[2] || a[3] <= b[1] || a[1] >= b[3]),
  );
}

function placeLabels(ctx: CanvasRenderingContext2D, model: DrawModel): void {
  const { colors, fontSize, width, height } = model;
  const line = fontSize + 6;
  const taken: LabelBox[] = model.compact ? [] : [[width - 38, 6, width - 10, 46]];
  const rank = { fixed: 0, free: 1, edge: 2 } as const;
  for (const item of [...labels].sort((a, b) => rank[a.kind] - rank[b.kind])) {
    const w = item.width;
    if (item.x > width || item.x + w < 0 || item.y < 0 || item.y > height + fontSize) continue;
    const inside = (x: number): number => Math.max(4, Math.min(width - w - 4, x));
    const moves: ReadonlyArray<readonly [number, number]> =
      item.kind === 'free'
        ? [
            [0, 0],
            [0, -line],
            [0, line],
            [-w - 20, 0],
            [0, -2 * line],
            [0, 2 * line],
            [-w - 20, -line],
            [-w - 20, line],
          ]
        : [[0, 0]];
    const spots = moves
      .map(([dx, dy]) => [inside(item.x + dx), item.y + dy] as const)
      .filter(([, y], i) => i === 0 || (y > line && y < height - 6));
    const boxes = spots.map(([x, y]): LabelBox => [x - 3, y - fontSize + 1, x + w + 3, y + 5]);
    const free = freePlace(boxes, taken);
    if (free < 0 && item.kind === 'edge') continue;
    const spot = spots[Math.max(0, free)];
    const box = boxes[Math.max(0, free)];
    if (!spot || !box) continue;
    taken.push(box);
    const [x, y] = spot;
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = colors.field;
    ctx.fillRect(Math.round(x) - 3, Math.round(y) - fontSize + 1, Math.ceil(w) + 6, fontSize + 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = item.color ?? colors.fieldText;
    ctx.fillText(item.text, Math.round(x), Math.round(y) + 1);
  }
  labels = [];
}

function drawMarker(ctx: CanvasRenderingContext2D, model: DrawModel, spot: MarkerSpot, index: number): void {
  const { colors } = model;
  const { marker, x, y } = spot;
  const selected = marker.id === model.selectedMarker;
  const r = selected ? 8 : 6.5;
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? colors.accent : colors.fieldText;
  ctx.fillStyle =
    marker.kind === 'item'
      ? colors.gold
      : marker.kind === 'trap'
        ? colors.error
        : marker.kind === 'lockdown'
          ? colors.warn
          : marker.kind === 'container'
            ? colors.build
            : colors.info;
  ctx.beginPath();
  if (marker.kind === 'item') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  } else if (marker.kind === 'trap') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y + r * 0.8);
    ctx.lineTo(x - r, y + r * 0.8);
    ctx.closePath();
  } else if (marker.kind === 'container' || marker.kind === 'lockdown') {
    ctx.rect(x - r + 1, y - r + 1, r * 2 - 2, r * 2 - 2);
  } else {
    ctx.arc(x, y, r - 1, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  if (marker.kind === 'item' && model.layers.labels) label(ctx, String(index), x - 3, y - r - 4);
}

function drawTrack(
  ctx: CanvasRenderingContext2D,
  model: DrawModel,
  track: MovementTrack,
  color: string,
): void {
  const { view, width, height, level } = model;
  const points = track.waypoints.map((w) => w.position);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    if (!from || !to) continue;
    const below = from[1] < SURFACE_Y && to[1] < SURFACE_Y;
    if (level !== 'surface' && !(onLevel(level, from[1]) && onLevel(level, to[1]))) continue;
    const [x1, y1] = toScreen(view, width, height, from[0], from[2]);
    const [x2, y2] = toScreen(view, width, height, to[0], to[2]);
    ctx.setLineDash(level === 'surface' && below ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 20) continue;
    // Direction arrow in the middle of the segment.
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    ctx.beginPath();
    ctx.moveTo(mx + ux * 6, my + uy * 6);
    ctx.lineTo(mx - ux * 5 - uy * 5, my - uy * 5 + ux * 5);
    ctx.lineTo(mx - ux * 5 + uy * 5, my - uy * 5 - ux * 5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPlans(ctx: CanvasRenderingContext2D, model: DrawModel): void {
  const { view, width, height, colors, level, plans, layers } = model;
  const rect = (x: number, z: number, w: number, d: number): [number, number, number, number] => {
    const [sx, sy] = toScreen(view, width, height, x, z);
    return [sx, sy, w * view.zoom, d * view.zoom];
  };
  const room = (x: number, z: number, w: number, d: number, fill: string): void => {
    const r = rect(x, z, w, d);
    ctx.fillStyle = fill;
    ctx.fillRect(...r);
    ctx.strokeStyle = colors.fieldText;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(...r);
  };
  /** A name next to a part of the plan, tied to it with a thin leader line. */
  const tag = (text: string, x: number, z: number, dx: number, dy: number): void => {
    if (!layers.labels) return;
    const [sx, sy] = toScreen(view, width, height, x, z);
    ctx.strokeStyle = colors.fieldText;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dx + (dx < 0 ? ctx.measureText(text).width : 0), sy + dy - (dy > 0 ? model.fontSize : 0));
    ctx.stroke();
    label(ctx, text, sx + dx, sy + dy, undefined, 'fixed');
  };
  if (level === 'tunnel') {
    // Ramp: a spiral seen from above.
    const [rx, ry] = toScreen(view, width, height, 141.5, -17.5);
    ctx.fillStyle = colors.field;
    ctx.strokeStyle = colors.fieldText;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, 3.5 * view.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, 1.6 * view.zoom, 0, Math.PI * 1.5);
    ctx.stroke();
    room(141, -14, 9, 1, colors.field);
    room(150, -14, 6, 6, colors.field);
    if (layers.trap) {
      room(153, -10, 2, 2, colors.lava);
      // Piston door: a thick bar across the tunnel.
      const door = rect(144, -14.4, 0.5, 1.8);
      ctx.fillStyle = colors.fieldText;
      ctx.fillRect(...door);
      // Tripwire: a dashed line across the tunnel.
      const [wx, wy] = toScreen(view, width, height, 147.5, -14.6);
      ctx.strokeStyle = colors.error;
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx, wy + 2.2 * view.zoom);
      ctx.stroke();
      ctx.setLineDash([]);
      tag(plans.door, 144.25, -12.7, -96, 44);
      tag(plans.wire, 147.5, -14.6, -6, -34);
      tag(plans.lava, 154, -8.2, 14, 40);
    }
    tag(plans.ramp, 139, -20, -84, -22);
    tag(plans.tunnel, 146, -13, -24, 40);
    tag(plans.chamber, 156, -11.5, 22, 4);
  } else if (level === 'niche') {
    room(145, -17, 3, 2, colors.field);
    room(146, -15, 1, 1, colors.warn);
    tag(plans.niche, 148, -16.4, 22, -12);
    tag(plans.shaft, 147, -14.5, 22, 30);
  }
}

function gridStep(zoom: number): number {
  for (const step of [10, 20, 50, 100, 200]) if (step * zoom >= 64) return step;
  return 200;
}

/** Paints the whole map. */
export function drawMap(ctx: CanvasRenderingContext2D, model: DrawModel): void {
  const { view, width, height, data, colors, layers, level, theme } = model;
  const { bounds } = data;
  ctx.setTransform(model.dpr, 0, 0, model.dpr, 0, 0);
  ctx.fillStyle = colors.grid;
  ctx.fillRect(0, 0, width, height);
  ctx.font = `${theme === 'pixel' ? '' : '600 '}${model.fontSize}px ${model.fontFamily}`;
  ctx.textBaseline = 'alphabetic';

  // Terrain, one source pixel per block.
  const buildings = data.places.flatMap((place) =>
    place.box && !place.underground
      ? [{ minX: place.box.min[0], maxX: place.box.max[0], minZ: place.box.min[2], maxZ: place.box.max[2] }]
      : [],
  );
  const terrain = terrainCanvas(theme, bounds, buildings, model.world);
  const [ox, oy] = toScreen(view, width, height, bounds.minX, bounds.minZ);
  const tw = (bounds.maxX - bounds.minX) * view.zoom;
  const th = (bounds.maxZ - bounds.minZ) * view.zoom;
  ctx.imageSmoothingEnabled = theme !== 'pixel';
  ctx.drawImage(terrain, ox, oy, tw, th);
  if (level !== 'surface') {
    // Below ground the surface is only a faint hint.
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(ox, oy, tw, th);
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.max(0, ox), Math.max(0, oy), Math.min(width, tw), Math.min(height, th));
  ctx.clip();

  // Tile grid of the pixel theme.
  if (theme === 'pixel' && view.zoom >= 3) {
    ctx.strokeStyle = colors.fieldText;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const [x0, z0] = toWorld(view, width, height, 0, 0);
    const [x1, z1] = toWorld(view, width, height, width, height);
    for (let x = Math.ceil(x0 / 4) * 4; x <= x1; x += 4) {
      const sx = Math.round(toScreen(view, width, height, x, 0)[0]) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let z = Math.ceil(z0 / 4) * 4; z <= z1; z += 4) {
      const sy = Math.round(toScreen(view, width, height, 0, z)[1]) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const [wx0, wz0] = toWorld(view, width, height, 0, 0);
  const [wx1, wz1] = toWorld(view, width, height, width, height);
  const lines = (step: number, alpha: number, lineWidth: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
      const sx = Math.round(toScreen(view, width, height, x, 0)[0]) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let z = Math.ceil(wz0 / step) * step; z <= wz1; z += step) {
      const sy = Math.round(toScreen(view, width, height, 0, z)[1]) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  if (layers.chunks && view.zoom * 16 >= 10) lines(16, 0.45, 1, colors.fieldText);
  const step = gridStep(view.zoom);
  if (layers.grid) lines(step, 0.8, 1.5, colors.fieldText);

  drawPlans(ctx, model);

  // Lockdown: the interrogation room high above the ground.
  if (layers.lockdown && level === 'surface') {
    const room = data.places.find((place) => place.id === 'interrogation');
    if (room) {
      const [sx, sy] = toScreen(view, width, height, room.position[0] - 3, room.position[2] - 3);
      const size = Math.max(10, 7 * view.zoom);
      ctx.fillStyle = colors.field;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(sx, sy, size, size);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.warn;
      ctx.lineWidth = 3;
      ctx.strokeRect(sx, sy, size, size);
      ctx.strokeStyle = colors.fieldText;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 2, sy - 2, size + 4, size + 4);
    }
  }

  // Witness radius around the chosen point.
  if (layers.radius && model.point) {
    const [sx, sy] = toScreen(view, width, height, model.point.x + 0.5, model.point.z + 0.5);
    ctx.strokeStyle = colors.fieldText;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, 128 * view.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = colors.field;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    if (layers.labels)
      label(ctx, model.radiusLabel, sx + 128 * view.zoom * 0.7 + 6, sy - 128 * view.zoom * 0.7);
  }

  // Tracks and the figures that walk on them.
  if (layers.tracks) {
    for (const track of data.tracks) {
      if (model.compact) break;
      if (!model.shownTracks.has(track.playerUuid)) continue;
      const color =
        colors.players[Math.min(4, model.players.get(track.playerUuid)?.colorIndex ?? 4)] ?? colors.text;
      drawTrack(ctx, model, track, color);
    }
    for (const track of data.tracks) {
      if (!model.shownTracks.has(track.playerUuid)) continue;
      const position = positionAt(track, model.time);
      if (!onLevel(level, position[1])) continue;
      const color =
        colors.players[Math.min(4, model.players.get(track.playerUuid)?.colorIndex ?? 4)] ?? colors.text;
      const [sx, sy] = toScreen(view, width, height, position[0], position[2]);
      ctx.fillStyle = color;
      ctx.strokeStyle = colors.field;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, model.compact ? 5 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (layers.labels) label(ctx, track.playerName, sx + 10, sy + 4, color);
    }
  }

  // Markers of the event tables.
  const spots = model.compact ? [] : markerSpots(model);
  let itemIndex = 0;
  for (const spot of spots) {
    if (spot.marker.kind === 'item') itemIndex += 1;
    drawMarker(ctx, model, spot, itemIndex);
  }

  // Live players.
  if (layers.live && model.live && level === 'surface') {
    for (const online of model.live) {
      const [sx, sy] = toScreen(view, width, height, online.position[0] + 0.5, online.position[2] + 0.5);
      ctx.fillStyle = colors.field;
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (layers.labels) label(ctx, online.player.name, sx + 9, sy + 4);
    }
  }

  // Place names.
  if (layers.labels && level === 'surface') {
    const named = new Set(['spawn', 'hut', 'mine', 'interrogation', 'last-seen']);
    for (const place of data.places as readonly Place[]) {
      if (!named.has(place.id)) continue;
      if (place.id === 'interrogation' && !layers.lockdown) continue;
      const [sx, sy] = toScreen(view, width, height, place.position[0] + 0.5, place.position[2] + 0.5);
      if (place.id === 'spawn' || place.id === 'last-seen' || place.id === 'mine') {
        ctx.fillStyle = colors.fieldText;
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = colors.field;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
      const below = place.id === 'hut' ? -Math.max(12, 5 * view.zoom) - 4 : model.fontSize + 8;
      label(ctx, place.name, sx - ctx.measureText(place.name).width / 2, sy + below);
    }
  }

  // The chosen point.
  if (model.point) {
    const [sx, sy] = toScreen(view, width, height, model.point.x + 0.5, model.point.z + 0.5);
    ctx.strokeStyle = colors.field;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy);
    ctx.lineTo(sx + 9, sy);
    ctx.moveTo(sx, sy - 9);
    ctx.lineTo(sx, sy + 9);
    ctx.stroke();
    ctx.strokeStyle = colors.fieldText;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Selection of "Aus Karte wählen".
  if (model.pick) {
    const [x1, y1] = toScreen(view, width, height, model.pick.minX, model.pick.minZ);
    const [x2, y2] = toScreen(view, width, height, model.pick.maxX + 1, model.pick.maxZ + 1);
    ctx.fillStyle = colors.accent;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colors.field;
    ctx.lineWidth = 4;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  }
  ctx.restore();

  // Coordinate labels along the edges.
  if (layers.grid && !model.compact) {
    for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
      const sx = toScreen(view, width, height, x, 0)[0];
      if (sx > 30 && sx < width - 30) label(ctx, String(x), sx + 4, model.fontSize + 2, undefined, 'edge');
    }
    for (let z = Math.ceil(wz0 / step) * step; z <= wz1; z += step) {
      const sy = toScreen(view, width, height, 0, z)[1];
      if (sy > 30 && sy < height - 10) label(ctx, String(z), 4, sy - 4, undefined, 'edge');
    }
  }

  placeLabels(ctx, model);

  // North arrow.
  if (model.compact) return;
  const nx = width - 24;
  ctx.fillStyle = colors.field;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(nx - 14, 6, 28, 40);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.fieldText;
  ctx.beginPath();
  ctx.moveTo(nx, 10);
  ctx.lineTo(nx + 7, 26);
  ctx.lineTo(nx - 7, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillText(model.north, nx - ctx.measureText(model.north).width / 2, 42);
}
