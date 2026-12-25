// Terrain and signs of KARTE.exe on a real server. Pure drawing; Map.tsx decides when. (Opus 5.6)
import { toScreen, type MapView } from '@/apps/map/draw';
import { call, pathOf } from './api';
import type { MapReply, OnlineReply, TrackPoint } from './types';

/** Chunks per side of one picture, so that a full map is a few dozen pictures and not thousands. */
const PIECE = 16;
const SIDE = PIECE * 16;
const PER_REQUEST = 64;
/** Below this zoom the terrain is only drawn as far as it is already there. */
export const TERRAIN_ZOOM = 0.5;
const AGAIN_MS = 60_000;

const chunkOf = (block: number): number => Math.floor(block / 16);

/** The terrain of one world: asks for what is in view, nearest first, and keeps it. */
export class Terrain {
  private readonly pieces = new Map<string, HTMLCanvasElement>();
  private readonly known = new Map<string, number>();
  private wanted: string[] = [];
  private busy = false;
  private closed = false;

  constructor(
    private readonly world: string,
    private readonly onChange: () => void,
  ) {}

  close(): void {
    this.closed = true;
  }

  look(view: MapView, width: number, height: number): void {
    if (view.zoom < TERRAIN_ZOOM) {
      this.wanted = [];
      return;
    }
    const halfX = width / 2 / view.zoom;
    const halfZ = height / 2 / view.zoom;
    const now = performance.now();
    const list: Array<{ key: string; far: number }> = [];
    for (let z = chunkOf(view.cz - halfZ); z <= chunkOf(view.cz + halfZ); z += 1)
      for (let x = chunkOf(view.cx - halfX); x <= chunkOf(view.cx + halfX); x += 1) {
        const key = `${x},${z}`;
        const at = this.known.get(key);
        if (at === undefined || now - at > AGAIN_MS)
          list.push({ key, far: Math.hypot(x * 16 + 8 - view.cx, z * 16 + 8 - view.cz) });
      }
    this.wanted = list.sort((a, b) => a.far - b.far).map((one) => one.key);
    void this.work();
  }

  private async work(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      while (!this.closed && this.wanted.length) {
        const chunks = this.wanted.splice(0, PER_REQUEST);
        const answer = await call<Record<string, string>>(
          pathOf('/terrain', { world: this.world, chunks: chunks.join(';') }),
        );
        for (const [key, pixels] of Object.entries(answer)) {
          this.known.set(key, performance.now());
          if (pixels) this.paint(key, pixels);
        }
        if (!this.closed) this.onChange();
      }
    } catch {
      // The next look at the map asks again.
      this.wanted = [];
    } finally {
      this.busy = false;
    }
  }

  private paint(key: string, pixels: string): void {
    const [x = 0, z = 0] = key.split(',').map(Number);
    const px = Math.floor(x / PIECE);
    const pz = Math.floor(z / PIECE);
    let piece = this.pieces.get(`${px},${pz}`);
    if (!piece) {
      piece = document.createElement('canvas');
      piece.width = SIDE;
      piece.height = SIDE;
      this.pieces.set(`${px},${pz}`, piece);
    }
    const rgb = atob(pixels);
    const image = new ImageData(16, 16);
    for (let i = 0; i < 256; i += 1) {
      const color = [0, 1, 2].map((part) => rgb.charCodeAt(i * 3 + part));
      // Black means nothing but air down to the bottom (the End).
      if (color.some(Boolean)) image.data.set([...color, 255], i * 4);
    }
    piece.getContext('2d')?.putImageData(image, (x - px * PIECE) * 16, (z - pz * PIECE) * 16);
  }

  draw(ctx: CanvasRenderingContext2D, view: MapView, width: number, height: number): void {
    ctx.imageSmoothingEnabled = view.zoom < 1;
    const side = SIDE * view.zoom;
    for (const [key, piece] of this.pieces) {
      const [px = 0, pz = 0] = key.split(',').map(Number);
      const [x, y] = toScreen(view, width, height, px * SIDE, pz * SIDE);
      if (x > width || y > height || x + side < 0 || y + side < 0) continue;
      // Whole pixels, otherwise thin lines show between the pieces.
      const left = Math.round(x);
      const top = Math.round(y);
      ctx.drawImage(piece, left, top, Math.round(x + side) - left, Math.round(y + side) - top);
    }
  }
}

export interface Spot {
  kind: 'live' | 'container' | 'place' | 'kill';
  key: string;
  x: number;
  y: number;
  z: number;
}

export interface Layers {
  live: boolean;
  tracks: boolean;
  containers: boolean;
  places: boolean;
  kills: boolean;
}

/** Where somebody was at a time, or null while they were gone or in another world. */
export function placeAt(track: ReadonlyArray<TrackPoint | null>, time: number): TrackPoint | null {
  let before: TrackPoint | null = null;
  for (const point of track) {
    if (point && point[0] > time) {
      if (!before) return null;
      if (point[4]) return before;
      const k = (time - before[0]) / Math.max(1, point[0] - before[0]);
      const mix = (i: 1 | 2 | 3): number => (before ? before[i] + (point[i] - before[i]) * k : 0);
      return [time, mix(1), mix(2), mix(3)];
    }
    before = point;
  }
  // Somebody standing still sends one point a minute, so the last one holds until then.
  return before && time - before[0] < 65_000 ? before : null;
}

/** Everything that can be clicked in the shown layers. */
export function spotsOf(
  data: MapReply | null,
  live: OnlineReply['players'],
  layers: Layers,
  hidden: ReadonlySet<string>,
): Spot[] {
  const list = (kind: Spot['kind'], rows: ReadonlyArray<{ x: number; y: number; z: number }>): Spot[] =>
    rows.map(({ x, y, z }, i) => ({
      kind,
      key: `${kind}:${x},${y},${z}:${kind === 'kill' ? i : ''}`,
      x,
      y,
      z,
    }));
  return [
    ...(layers.places ? list('place', data?.places ?? []) : []),
    ...(layers.containers ? list('container', data?.containers ?? []) : []),
    ...(layers.kills ? list('kill', data?.kills ?? []) : []),
    ...(layers.live
      ? live
          .filter((row) => !hidden.has(row.uuid))
          .map((row) => ({ kind: 'live' as const, key: `live:${row.uuid}`, x: row.x, y: row.y, z: row.z }))
      : []),
  ];
}

export interface Drawing {
  view: MapView;
  width: number;
  height: number;
  dpr: number;
  terrain: Terrain | null;
  data: MapReply | null;
  live: OnlineReply['players'];
  layers: Layers;
  hidden: ReadonlySet<string>;
  names: ReadonlyMap<string, string>;
  colourOf: (uuid: string) => string;
  /** Null: the figures of the tracks are not shown, only who is there now. */
  time: number | null;
  spots: readonly Spot[];
  selected: string | null;
  mark: { x: number; z: number } | null;
  colours: { bg: string; text: string; paper: string; gold: string; error: string; info: string };
  font: string;
}

export function drawLive(ctx: CanvasRenderingContext2D, d: Drawing): void {
  const at = (x: number, z: number): [number, number] => toScreen(d.view, d.width, d.height, x, z);
  ctx.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
  ctx.fillStyle = d.colours.bg;
  ctx.fillRect(0, 0, d.width, d.height);
  d.terrain?.draw(ctx, d.view, d.width, d.height);
  ctx.font = d.font;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (d.layers.tracks && d.data)
    for (const [uuid, track] of Object.entries(d.data.tracks)) {
      if (d.hidden.has(uuid)) continue;
      const path = new Path2D();
      let open = false;
      for (const point of track) {
        if (!point || (d.time !== null && point[0] > d.time)) {
          open = false;
          continue;
        }
        const [x, y] = at(point[1], point[3]);
        if (open && !point[4]) path.lineTo(x, y);
        else path.moveTo(x, y);
        open = true;
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 4;
      ctx.stroke(path);
      ctx.strokeStyle = d.colourOf(uuid);
      ctx.lineWidth = 2;
      ctx.stroke(path);
    }

  const box = (x: number, y: number, size: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    ctx.strokeRect(Math.round(x - size / 2) + 0.5, Math.round(y - size / 2) + 0.5, size - 1, size - 1);
  };
  for (const spot of d.spots) {
    const [x, y] = at(spot.x + 0.5, spot.z + 0.5);
    if (x < -20 || y < -20 || x > d.width + 20 || y > d.height + 20) continue;
    if (spot.kind === 'place') {
      const row = d.data?.places.find((one) => one.x === spot.x && one.y === spot.y && one.z === spot.z);
      ctx.beginPath();
      ctx.arc(x, y, Math.min(11, 3 + Math.sqrt(row?.count ?? 1)), 0, Math.PI * 2);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = row?.blown ? d.colours.error : d.colours.info;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (spot.kind === 'container') box(x, y, 9, d.colours.gold);
    else if (spot.kind === 'kill') {
      box(x, y, 11, '#ffffff');
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 3);
      ctx.lineTo(x + 3, y + 3);
      ctx.moveTo(x + 3, y - 3);
      ctx.lineTo(x - 3, y + 3);
      ctx.stroke();
    }
    if (spot.key === d.selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(x - 10, y - 10, 20, 20);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 10, y - 10, 20, 20);
    }
  }

  const labels: Array<{ left: number; top: number; wide: number }> = [];
  const figure = (x: number, z: number, uuid: string): void => {
    const [sx, sy] = at(x, z);
    if (sx < -60 || sy < -20 || sx > d.width + 60 || sy > d.height + 20) return;
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = d.colourOf(uuid);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    const name = d.names.get(uuid) ?? '?';
    const wide = ctx.measureText(name).width + 8;
    // The label moves to the left of the figure where the right edge would cut it off.
    const left = sx + 10 + wide > d.width ? sx - 10 - wide : sx + 10;
    // Two people at the same place: the second name goes below the first.
    let top = sy - 9;
    while (
      labels.some(
        (one) => left < one.left + one.wide && one.left < left + wide && Math.abs(one.top - top) < 19,
      )
    )
      top += 19;
    labels.push({ left, top, wide });
    ctx.fillStyle = d.colours.paper;
    ctx.fillRect(left, top, wide, 18);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(left) + 0.5, Math.round(top) + 0.5, Math.round(wide), 18);
    ctx.fillStyle = d.colours.text;
    ctx.fillText(name, left + 4, top + 10);
  };
  if (d.time !== null) {
    for (const [uuid, track] of Object.entries(d.data?.tracks ?? {})) {
      const point = d.hidden.has(uuid) ? null : placeAt(track, d.time);
      if (point) figure(point[1], point[3], uuid);
    }
  } else if (d.layers.live)
    for (const row of d.live) if (!d.hidden.has(row.uuid)) figure(row.x, row.z, row.uuid);

  if (d.mark) {
    const [x, y] = at(d.mark.x + 0.5, d.mark.z + 0.5);
    for (const [colour, wide] of [
      ['#ffffff', 5],
      [d.colours.error, 2],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        ctx.moveTo(x + dx * 9, y + dy * 9);
        ctx.lineTo(x + dx * 18, y + dy * 18);
      }
      ctx.stroke();
    }
  }
}
