// The steel cabinet with its four drawers and the 37 folders (PLAN 10.1 and 10.2).
import { BoxGeometry, type BufferGeometry, Group, type Material, Mesh, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArchiveFile, DrawerId } from '@/data/types';
import { CAB, DIVIDER, DRAWER, DRAWER_ORDER, drawerY, FOLDER } from '../dims';
import { ATLAS, type Swatch, type UvRect } from '../labels';
import { box, cylinder, merge, pinUv } from './geo';

/**
 * What a pointer can hit; stored in `userData.hit`. (Opus 5.5) Folders carry it on their
 * visible mesh, drawers, pages and the backdrop on invisible hit areas (see pick.ts).
 */
export type Hit =
  | { kind: 'drawer'; drawer: DrawerId }
  | { kind: 'folder'; id: string; drawer: DrawerId }
  | { kind: 'page'; side: 'left' | 'right' }
  | { kind: 'corner'; side: 'left' | 'right' }
  | { kind: 'background' };

export interface FolderSlot {
  kind: 'folder';
  file: ArchiveFile;
  /** Number of the label cell in the atlas. */
  cell: number;
  /** The visible folder; it is its own hit target. */
  mesh: Mesh;
  glow: Mesh;
  /** Rest position inside the drawer group. */
  x: number;
  y: number;
  z: number;
  /** x of the tab relative to the middle of the folder. */
  tabX: number;
}

interface DividerSlot {
  kind: 'divider';
  mesh: Mesh;
}

export interface DrawerRig {
  id: DrawerId;
  index: number;
  group: Group;
  body: Mesh;
  label: Mesh;
  labelGlow: Mesh;
  hit: Mesh;
  folderGroup: Group;
  folders: FolderSlot[];
  dividers: DividerSlot[];
}

/** Maps the +z face of a box geometry (vertices 16..19) to a rectangle of the atlas. */
function mapFrontFace(geometry: BufferGeometry, rect: UvRect, face = 4): void {
  const uv = geometry.getAttribute('uv');
  const start = face * 4;
  uv.setXY(start, rect.u0, rect.v1);
  uv.setXY(start + 1, rect.u1, rect.v1);
  uv.setXY(start + 2, rect.u0, rect.v0);
  uv.setXY(start + 3, rect.u1, rect.v0);
}

function atlasBox(
  size: [number, number, number],
  at: [number, number, number],
  swatch: Swatch,
  front?: { rect: UvRect; face?: number },
): BufferGeometry {
  const geometry = new BoxGeometry(...size);
  pinUv(geometry, ...ATLAS.swatch(swatch));
  if (front) mapFrontFace(geometry, front.rect, front.face);
  geometry.translate(...at);
  return geometry;
}

/** A standing folder: bottom middle at the origin, front cover towards +z. */
export function folderGeometry(drawer: DrawerId, cell: number, tabX: number): BufferGeometry {
  const { w, h, t, cover, tabW, tabH } = FOLDER;
  return merge([
    atlasBox([w, h, cover], [0, h / 2, -t / 2 + cover / 2], drawer),
    atlasBox([w, h, cover], [0, h / 2, t / 2 - cover / 2], drawer),
    atlasBox([w - 0.02, h - 0.004, t - cover * 2], [0.006, h / 2, 0], 'paper'),
    atlasBox([0.004, h, t], [-w / 2 + 0.002, h / 2, 0], drawer),
    atlasBox([tabW, tabH + 0.004, 0.003], [tabX, h + tabH / 2 - 0.002, -t / 2 + 0.0015], drawer, {
      rect: ATLAS.folder(cell),
    }),
  ]);
}

/** Folder tabs cycle left, middle, right. */
const tabXOf = (index: number): number => ((index % 3) - 1) * 0.075;

/** The label plate on a drawer front (aspect 4:1 like its cell in the atlas). */
const PLATE = { w: 0.272, h: 0.068, y: 0.07 } as const;

function dividerGeometry(index: number, tabX: number): BufferGeometry {
  const { w, h, tabW, tabH } = DIVIDER;
  return merge([
    atlasBox([w, h, 0.002], [0, h / 2, 0], 'divider'),
    atlasBox([tabW, tabH + 0.004, 0.003], [tabX, h + tabH / 2 - 0.002, 0], 'divider', {
      rect: ATLAS.divider(index),
    }),
  ]);
}

function shellGeometry(): BufferGeometry {
  const { w, h, d } = CAB;
  const parts: BufferGeometry[] = [
    box([0.02, h, d], [-w / 2 + 0.01, h / 2, 0], { radius: 0.006, uvScale: 2 }),
    box([0.02, h, d], [w / 2 - 0.01, h / 2, 0], { radius: 0.006, uvScale: 2 }),
    box([w, 0.02, d], [0, h - 0.01, 0], { radius: 0.006, uvScale: 2 }),
    box([w, 0.035, d], [0, 0.0175, 0], { color: '#9aa0a8', uvScale: 2 }),
    box([w - 0.04, h, 0.012], [0, h / 2, -d / 2 + 0.006], { color: '#8a9098', uvScale: 2 }),
  ];
  // Rails between the drawer fronts.
  for (let i = 0; i < 3; i += 1) {
    const y = drawerY(i) - DRAWER.pitch / 2;
    parts.push(box([w - 0.04, 0.012, 0.02], [0, y, d / 2 - 0.012], { color: '#7b828b', uvScale: 2 }));
  }
  return merge(parts);
}

function drawerGeometry(): BufferGeometry {
  const { frontW, frontH, frontT, innerW, innerD, floorY } = DRAWER;
  const inner = '#aeb4bc';
  const dark = '#2c3037';
  const trim = '#dfe2e6';
  return merge([
    box([frontW, frontH, frontT], [0, 0, frontT / 2], { radius: 0.006, uvScale: 2 }),
    // Handle recess with a lip.
    box([0.17, 0.04, 0.003], [0, -0.065, frontT + 0.0012], { color: dark }),
    box([0.17, 0.009, 0.014], [0, -0.043, frontT + 0.007], { color: trim, radius: 0.003 }),
    // Label holder: a frame around the plate.
    box([PLATE.w + 0.016, 0.008, 0.006], [0, PLATE.y + PLATE.h / 2 + 0.004, frontT + 0.003], { color: trim }),
    box([PLATE.w + 0.016, 0.008, 0.006], [0, PLATE.y - PLATE.h / 2 - 0.004, frontT + 0.003], { color: trim }),
    box([0.008, PLATE.h + 0.016, 0.006], [-PLATE.w / 2 - 0.004, PLATE.y, frontT + 0.003], { color: trim }),
    box([0.008, PLATE.h + 0.016, 0.006], [PLATE.w / 2 + 0.004, PLATE.y, frontT + 0.003], { color: trim }),
    // Lock.
    cylinder(0.013, 0.013, 0.006, [0.27, 0.11, frontT + 0.003], {
      color: trim,
      rotation: [Math.PI / 2, 0, 0],
    }),
    box([0.003, 0.012, 0.002], [0.27, 0.11, frontT + 0.0065], { color: dark }),
    // Tray with hanging rails.
    box([innerW, 0.008, innerD], [0, floorY - 0.004, -innerD / 2], { color: inner, uvScale: 2 }),
    box([0.008, 0.2, innerD], [-innerW / 2 - 0.004, -0.05, -innerD / 2], { color: inner, uvScale: 2 }),
    box([0.008, 0.2, innerD], [innerW / 2 + 0.004, -0.05, -innerD / 2], { color: inner, uvScale: 2 }),
    box([innerW, 0.2, 0.008], [0, -0.05, -innerD - 0.004], { color: inner, uvScale: 2 }),
    box([0.006, 0.006, innerD], [-innerW / 2 + 0.006, 0.053, -innerD / 2], { color: trim }),
    box([0.006, 0.006, innerD], [innerW / 2 - 0.006, 0.053, -innerD / 2], { color: trim }),
  ]);
}

/** A plane in the xy plane whose UVs cover a rectangle of the atlas. */
function atlasPlane(width: number, height: number, rect: UvRect): BufferGeometry {
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  uv.setXY(0, rect.u0, rect.v1);
  uv.setXY(1, rect.u1, rect.v1);
  uv.setXY(2, rect.u0, rect.v0);
  uv.setXY(3, rect.u1, rect.v0);
  return geometry;
}

/** (Opus 5.5) Where the hover frame sits on a folder: in front of the face of its tab. */
export const tabFrameAt = (tabX: number): [number, number, number] => [
  tabX,
  FOLDER.h + FOLDER.tabH / 2,
  -FOLDER.t / 2 + 0.0036,
];

/**
 * (Opus 5.5) The hover mark: a frame around the tab face (left, right and top bar; the bottom
 * would lie behind the front cover) and a plate over the face for the themes that lighten the
 * tab. Group 0 is the frame, group 1 the plate.
 */
function hoverMarkGeometry(): BufferGeometry {
  const b = 0.004;
  const w = FOLDER.tabW;
  const h = FOLDER.tabH + 0.004;
  const bar = (width: number, height: number, x: number, y: number): BufferGeometry =>
    new PlaneGeometry(width, height).translate(x, y, 0);
  const frame = mergeGeometries([
    bar(b, h + b, -w / 2 - b / 2, b / 2),
    bar(b, h + b, w / 2 + b / 2, b / 2),
    bar(w, b, 0, h / 2 + b / 2),
  ]);
  const plate = new PlaneGeometry(w, h).translate(0, 0, -0.0002);
  const merged = mergeGeometries([frame, plate], true);
  frame.dispose();
  plate.dispose();
  return merged;
}

export interface CabinetMaterials {
  steel: Material;
  labels: Material;
  highlight: Material;
  labelGlow: Material;
  /** (Opus 5.5) Frame and plate of the hover mark. */
  hoverFrame: Material;
  hoverPlate: Material;
}

export class CabinetRig {
  readonly root = new Group();
  readonly shell: Mesh;
  readonly drawers: DrawerRig[] = [];
  /** (Opus 5.5) Frame around the tab of the hovered folder; hangs on that folder's mesh. */
  readonly hoverMark: Mesh;
  private readonly geometries: BufferGeometry[] = [];
  private readonly drawerGeometry: BufferGeometry;

  constructor(files: ArchiveFile[]) {
    this.root.position.set(CAB.x, 0, 0);
    this.shell = new Mesh(this.keep(shellGeometry()));
    this.shell.castShadow = true;
    this.shell.receiveShadow = true;
    this.root.add(this.shell);
    this.drawerGeometry = this.keep(drawerGeometry());
    this.hoverMark = new Mesh(this.keep(hoverMarkGeometry()));
    this.hoverMark.visible = false;
    const hitGeometry = this.keep(new BoxGeometry(DRAWER.frontW + 0.03, DRAWER.frontH + 0.016, 0.07));
    const plateGeometries = DRAWER_ORDER.map((_, index) =>
      this.keep(atlasPlane(PLATE.w, PLATE.h, ATLAS.drawer(index))),
    );
    const glowGeometry = this.keep(new PlaneGeometry(PLATE.w + 0.01, PLATE.h + 0.01));
    const glowBox = this.keep(new BoxGeometry(FOLDER.w + 0.012, FOLDER.h + 0.012, FOLDER.t + 0.012));

    DRAWER_ORDER.forEach((id, index) => {
      const group = new Group();
      group.position.set(0, drawerY(index), CAB.frontZ);
      const body = new Mesh(this.drawerGeometry);
      body.castShadow = true;
      body.receiveShadow = true;
      const label = new Mesh(plateGeometries[index]);
      label.position.set(0, PLATE.y, DRAWER.frontT + 0.0035);
      const labelGlow = new Mesh(glowGeometry);
      labelGlow.position.set(0, PLATE.y, DRAWER.frontT + 0.0045);
      labelGlow.visible = false;
      const hit = new Mesh(hitGeometry);
      hit.position.set(0, 0, 0.02);
      hit.visible = false;
      hit.userData.hit = { kind: 'drawer', drawer: id } satisfies Hit;
      const folderGroup = new Group();
      folderGroup.visible = false;
      group.add(body, label, labelGlow, hit, folderGroup);
      this.root.add(group);

      const drawerFiles = files.filter((file) => file.drawer === id);
      // Slots from the front left to the back right; a divider stands before each group.
      type Plan = { divider: number } | { file: ArchiveFile };
      const plan: Plan[] = [];
      let lastGroup: string | null = null;
      let dividerCount = 0;
      for (const file of drawerFiles) {
        if (id === '2026' && file.group !== lastGroup) {
          plan.push({ divider: dividerCount });
          dividerCount += 1;
          lastGroup = file.group;
        }
        plan.push({ file });
      }
      const count = plan.length;
      const step = Math.min(0.03, 0.385 / Math.max(1, count - 1));
      const folders: FolderSlot[] = [];
      const dividers: DividerSlot[] = [];
      plan.forEach((entry, slot) => {
        const x = count > 1 ? -0.19 + (0.38 * slot) / (count - 1) : 0;
        const z = -0.045 - slot * step;
        const y = DRAWER.floorY + 0.004;
        if ('divider' in entry) {
          // The divider stands just before the first folder of its group: its tab goes to
          // the side where that folder's tab is not, so it does not cover it.
          const nextTabX = tabXOf(folders.length);
          const mesh = new Mesh(this.keep(dividerGeometry(entry.divider, nextTabX < 0 ? 0.065 : -0.065)));
          mesh.position.set(x, y, z);
          mesh.castShadow = true;
          folderGroup.add(mesh);
          dividers.push({ kind: 'divider', mesh });
          return;
        }
        const cell = files.indexOf(entry.file);
        const tabX = tabXOf(folders.length);
        const mesh = new Mesh(this.keep(folderGeometry(id, cell, tabX)));
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // (Opus 5.5) The folder you see is the target: no invisible hit box any more.
        mesh.userData.hit = { kind: 'folder', id: entry.file.id, drawer: id } satisfies Hit;
        const glow = new Mesh(glowBox);
        glow.position.set(0, FOLDER.h / 2, 0);
        glow.visible = false;
        mesh.add(glow);
        folderGroup.add(mesh);
        folders.push({
          kind: 'folder',
          file: entry.file,
          cell,
          mesh,
          glow,
          x,
          y,
          z,
          tabX,
        });
      });
      this.drawers.push({ id, index, group, body, label, labelGlow, hit, folderGroup, folders, dividers });
    });
  }

  applyMaterials(materials: CabinetMaterials): void {
    this.shell.material = materials.steel;
    for (const drawer of this.drawers) {
      drawer.body.material = materials.steel;
      drawer.label.material = materials.labels;
      drawer.labelGlow.material = materials.labelGlow;
      for (const folder of drawer.folders) {
        folder.mesh.material = materials.labels;
        folder.glow.material = materials.highlight;
      }
      for (const divider of drawer.dividers) divider.mesh.material = materials.labels;
    }
    this.hoverMark.material = [materials.hoverFrame, materials.hoverPlate];
  }

  /** (Opus 5.5) Puts the hover frame on a folder, or takes it away. */
  markHover(slot: FolderSlot | null): void {
    const mark = this.hoverMark;
    if (!slot) {
      mark.removeFromParent();
      mark.visible = false;
      return;
    }
    if (mark.parent !== slot.mesh) slot.mesh.add(mark);
    mark.position.set(...tabFrameAt(slot.tabX));
    mark.visible = true;
  }

  drawer(id: DrawerId): DrawerRig | undefined {
    return this.drawers.find((drawer) => drawer.id === id);
  }

  folder(id: string): { drawer: DrawerRig; slot: FolderSlot; index: number } | undefined {
    for (const drawer of this.drawers) {
      const index = drawer.folders.findIndex((slot) => slot.file.id === id);
      const slot = drawer.folders[index];
      if (slot) return { drawer, slot, index };
    }
    return undefined;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }
}
