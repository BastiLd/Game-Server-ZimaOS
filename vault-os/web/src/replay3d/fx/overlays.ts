// Lines of the layers (PLAN 11.8): trails (T), item path (I), sight lines (S), redstone
// line (R and X-ray), chunk grid (G) and the vanish ghost (H). (Opus 5.5)
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Line,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
} from 'three';
import type { ReplayData, Vec3 } from '@/data/types';
import { poseAt, type Track } from '../choreo/generate';
import type { RadarRow } from '../choreo/radar';
import { itemDrawPos } from '../choreo/state';
import type { WorldBounds } from '../world/generate';
import { CHUNK, SIGNAL_LEVER_TO_DOOR, SIGNAL_WIRE_TO_LAMP } from '../world/layout';

const TRAIL_MS = 20_000;
const TRAIL_STEP = 500;
const TRAIL_POINTS = TRAIL_MS / TRAIL_STEP + 1;

function dynamicLine(points: number, segments = false): { line: Line; geometry: BufferGeometry } {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(points * 3), 3));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(points * 4), 4));
  const line = segments ? new LineSegments(geometry) : new Line(geometry);
  line.frustumCulled = false;
  return { line, geometry };
}

export interface OverlayMaterials {
  lines: Material;
  linesThrough: Material;
}

export class OverlayRig {
  readonly root = new Group();
  private readonly trails = new Map<string, { line: Line; geometry: BufferGeometry }>();
  private readonly itemPath: { line: Line; geometry: BufferGeometry };
  private readonly itemPoints: Vec3[] = [];
  private readonly sight: { line: Line; geometry: BufferGeometry };
  private readonly signal: { line: Line; geometry: BufferGeometry };
  private readonly grid: { line: Line; geometry: BufferGeometry };
  private readonly ghost: Mesh;
  private readonly ghostGeometry = new OctahedronGeometry(0.6);
  private readonly ghostMaterial = new MeshBasicMaterial({
    color: '#f0c040',
    transparent: true,
    opacity: 0.55,
    wireframe: true,
    fog: false,
  });

  constructor(
    private readonly data: ReplayData,
    private readonly tracks: ReadonlyMap<string, Track>,
    /** (Opus 5.5) Round after stage 10, part C: the bounds of the world in view. */
    private readonly bounds: WorldBounds,
  ) {
    for (const figure of data.figures) {
      if (!figure.inScene) continue;
      const trail = dynamicLine(TRAIL_POINTS);
      this.trails.set(figure.name, trail);
      this.root.add(trail.line);
    }
    // The item path is fixed: sample it once every 250 ms over the data window.
    for (let t = data.dataFrom; t <= data.dataTo; t += 250)
      this.itemPoints.push(itemDrawPos(data, tracks, t));
    this.itemPath = dynamicLine(this.itemPoints.length);
    this.sight = dynamicLine(16, true);
    // Signal line: both paths as segments.
    const segments: Vec3[] = [];
    for (const path of [SIGNAL_LEVER_TO_DOOR, SIGNAL_WIRE_TO_LAMP]) {
      for (let i = 1; i < path.length; i += 1) segments.push(path[i - 1] as Vec3, path[i] as Vec3);
    }
    this.signal = dynamicLine(segments.length, true);
    const sp = this.signal.geometry.getAttribute('position');
    segments.forEach((p, i) => sp.setXYZ(i, p[0], p[1], p[2]));
    this.grid = dynamicLine(256, true);
    this.ghost = new Mesh(this.ghostGeometry, this.ghostMaterial);
    const admin = data.figures.find((f) => !f.inScene)?.waypoints[0]?.position ?? [190, 75, 40];
    this.ghost.position.set(admin[0], admin[1] + 1, admin[2]);
    this.root.add(this.itemPath.line, this.sight.line, this.signal.line, this.grid.line, this.ghost);
  }

  applyMaterials(m: OverlayMaterials): void {
    for (const trail of this.trails.values()) trail.line.material = m.lines;
    this.itemPath.line.material = m.lines;
    this.sight.line.material = m.linesThrough;
    this.signal.line.material = m.linesThrough;
    this.grid.line.material = m.lines;
  }

  update(options: {
    t: number;
    from: number;
    colors: Record<string, Color>;
    itemColor: Color;
    layers: Record<string, boolean>;
    xray: boolean;
    powered: { wire: boolean; lever: boolean };
    radar: { eye: Vec3; rows: RadarRow[] } | null;
    gridAt: Vec3 | null;
    radarBox: { radius: number; height: number };
  }): void {
    const { t, layers } = options;
    // Trails: the last 20 seconds, fading out.
    for (const [name, trail] of this.trails) {
      trail.line.visible = layers.T === true;
      if (!trail.line.visible) continue;
      const track = this.tracks.get(name);
      const color = options.colors[name] ?? new Color('#ffffff');
      const pos = trail.geometry.getAttribute('position');
      const col = trail.geometry.getAttribute('color');
      let count = 0;
      for (let k = TRAIL_POINTS - 1; k >= 0 && track; k -= 1) {
        const at = t - k * TRAIL_STEP;
        if (at < options.from) continue;
        const pose = poseAt(track.samples, at);
        if (!pose.inScene) continue;
        pos.setXYZ(count, pose.vx, pose.y + 0.05, pose.vz);
        col.setXYZW(count, color.r, color.g, color.b, 1 - k / TRAIL_POINTS);
        count += 1;
      }
      trail.geometry.setDrawRange(0, count);
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }

    // Item path up to now.
    this.itemPath.line.visible = layers.I === true;
    if (this.itemPath.line.visible) {
      const pos = this.itemPath.geometry.getAttribute('position');
      const col = this.itemPath.geometry.getAttribute('color');
      const first = Math.max(0, Math.floor((options.from - this.data.dataFrom) / 250));
      const last = Math.min(this.itemPoints.length - 1, Math.floor((t - this.data.dataFrom) / 250));
      let count = 0;
      for (let i = first; i <= last; i += 1) {
        const p = this.itemPoints[i] as Vec3;
        pos.setXYZ(count, p[0], p[1], p[2]);
        col.setXYZW(count, options.itemColor.r, options.itemColor.g, options.itemColor.b, 0.85);
        count += 1;
      }
      this.itemPath.geometry.setDrawRange(0, count);
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }

    // Sight lines from the radar reference: green when free, red otherwise.
    this.sight.line.visible = layers.S === true && options.radar !== null;
    if (this.sight.line.visible && options.radar) {
      const pos = this.sight.geometry.getAttribute('position');
      const col = this.sight.geometry.getAttribute('color');
      let n = 0;
      for (const row of options.radar.rows.slice(0, 8)) {
        const e = options.radar.eye;
        const free = row.sight === 'clear';
        pos.setXYZ(n, e[0], e[1], e[2]);
        pos.setXYZ(n + 1, row.position[0], row.position[1] + 1.5, row.position[2]);
        for (const k of [n, n + 1]) col.setXYZW(k, free ? 0.2 : 1, free ? 0.9 : 0.25, 0.3, 0.9);
        n += 2;
      }
      this.sight.geometry.setDrawRange(0, n);
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }

    // Redstone line: with the layer R and always in the X-ray view.
    this.signal.line.visible = layers.R === true || options.xray;
    if (this.signal.line.visible) {
      const col = this.signal.geometry.getAttribute('color');
      const lever = (SIGNAL_LEVER_TO_DOOR.length - 1) * 2;
      for (let i = 0; i < col.count; i += 1) {
        const on = i < lever ? options.powered.lever : options.powered.wire;
        col.setXYZW(i, on ? 1 : 0.55, on ? 0.2 : 0.08, on ? 0.12 : 0.06, 1);
      }
      col.needsUpdate = true;
    }

    // Chunk grid around the reference and the radar window as a box.
    this.grid.line.visible = layers.G === true && options.gridAt !== null;
    if (this.grid.line.visible && options.gridAt) {
      const pos = this.grid.geometry.getAttribute('position');
      const col = this.grid.geometry.getAttribute('color');
      let n = 0;
      const push = (a: Vec3, b: Vec3, alpha: number): void => {
        if (n + 2 > pos.count) return;
        pos.setXYZ(n, a[0], a[1], a[2]);
        pos.setXYZ(n + 1, b[0], b[1], b[2]);
        col.setXYZW(n, 0.9, 0.9, 0.5, alpha);
        col.setXYZW(n + 1, 0.9, 0.9, 0.5, alpha);
        n += 2;
      };
      const [gx, gy, gz] = options.gridAt;
      const y = Math.floor(gy / CHUNK) * CHUNK;
      const b = this.bounds;
      for (let x = Math.ceil(b.x0 / CHUNK) * CHUNK; x <= b.x1; x += CHUNK)
        push([x, y, b.z0], [x, y, b.z1], 0.5);
      for (let z = Math.ceil(b.z0 / CHUNK) * CHUNK; z <= b.z1; z += CHUNK)
        push([b.x0, y, z], [b.x1, y, z], 0.5);
      const box = (
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
        alpha: number,
      ): void => {
        const c: Vec3[] = [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
          [x0, y0, z1],
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ];
        const e = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
        for (let i = 0; i < e.length; i += 2)
          push(c[e[i] as number] as Vec3, c[e[i + 1] as number] as Vec3, alpha);
      };
      const cx = Math.floor(gx / CHUNK) * CHUNK;
      const cz = Math.floor(gz / CHUNK) * CHUNK;
      box(cx, y, cz, cx + CHUNK, y + CHUNK, cz + CHUNK, 1);
      const { radius, height } = options.radarBox;
      box(gx - radius, gy - height, gz - radius, gx + radius, gy + height, gz + radius, 0.35);
      this.grid.geometry.setDrawRange(0, n);
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }

    this.ghost.visible = layers.H === true;
    this.ghost.rotation.y = t / 1000;
  }

  dispose(): void {
    for (const trail of this.trails.values()) trail.geometry.dispose();
    this.itemPath.geometry.dispose();
    this.sight.geometry.dispose();
    this.signal.geometry.dispose();
    this.grid.geometry.dispose();
    this.ghostGeometry.dispose();
    this.ghostMaterial.dispose();
  }
}
