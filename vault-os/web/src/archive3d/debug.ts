// (Opus 5.5) Development hooks of the 3D archive for the checks (`window.__archive.inspect()`).
// Nothing in here runs in the export: ArchiveCanvas builds it only in development.
//
// - `pick(x, y)` asks the same pick rule as the pointer events, at rest, without a mouse.
// - `tabs()` projects the visible middle of every tab of the open drawer with the camera.
// - `idMap()` draws every folder of the open drawer as one flat colour, without light and
//   without post-processing, with the same camera: the picture of what is visible where.
import {
  Color,
  LinearSRGBColorSpace,
  type Material,
  MeshBasicMaterial,
  NoToneMapping,
  type Object3D,
  type PerspectiveCamera,
  Raycaster,
  type Scene,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { DrawerId } from '@/data/types';
import { FOLDER } from './dims';
import { pickHit } from './pick';
import type { CabinetRig, Hit } from './rig/cabinet';

export interface TabPoint {
  id: string;
  /** Slot of the folder in its drawer, front to back. */
  index: number;
  /** Middle of the visible tab face in canvas CSS pixels. */
  x: number;
  y: number;
  /** Bounding box of the tab face on screen: left, top, right, bottom. */
  box: [number, number, number, number];
}

export interface IdMap {
  width: number;
  height: number;
  /** Folder ids; a pixel value v > 0 means `ids[v - 1]`, 0 means no folder. */
  ids: string[];
  /** One byte per CSS pixel, rows from the top. */
  data: Uint8Array;
}

export interface ArchiveDebug {
  /** Brings the world matrices up to date after a frame stepped by hand. */
  sync: () => void;
  pick: (x: number, y: number) => Hit | null;
  tabs: () => TabPoint[];
  idMap: () => IdMap | null;
}

interface DebugDeps {
  gl: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  root: Object3D;
  cabinet: CabinetRig;
  openDrawer: () => DrawerId | null;
}

/** The visible face of a tab, in the local frame of its folder mesh. */
export function tabFaceCenter(tabX: number, target = new Vector3()): Vector3 {
  return target.set(tabX, FOLDER.h + FOLDER.tabH / 2, -FOLDER.t / 2 + 0.003);
}

export function createArchiveDebug(deps: DebugDeps): ArchiveDebug {
  const { gl, scene, camera, root, cabinet } = deps;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const point = new Vector3();
  const size = (): { width: number; height: number } => ({
    width: gl.domElement.clientWidth,
    height: gl.domElement.clientHeight,
  });

  return {
    sync() {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
    },

    pick(x, y) {
      const { width, height } = size();
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      pointer.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      return pickHit(raycaster.intersectObject(root, true));
    },

    tabs() {
      const drawer = cabinet.drawer(deps.openDrawer() ?? '2025');
      if (!drawer || !deps.openDrawer()) return [];
      const { width, height } = size();
      camera.updateMatrixWorld();
      const toScreen = (local: Vector3): [number, number] => {
        local.project(camera);
        return [((local.x + 1) / 2) * width, ((1 - local.y) / 2) * height];
      };
      return drawer.folders.map((slot, index) => {
        slot.mesh.updateWorldMatrix(true, false);
        const [x, y] = toScreen(tabFaceCenter(slot.tabX, point).applyMatrix4(slot.mesh.matrixWorld));
        const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const) {
          tabFaceCenter(slot.tabX, point);
          point.x += (dx * FOLDER.tabW) / 2;
          point.y += (dy * FOLDER.tabH) / 2;
          const [cx, cy] = toScreen(point.applyMatrix4(slot.mesh.matrixWorld));
          box[0] = Math.min(box[0], cx);
          box[1] = Math.min(box[1], cy);
          box[2] = Math.max(box[2], cx);
          box[3] = Math.max(box[3], cy);
        }
        return { id: slot.file.id, index, x, y, box };
      });
    },

    idMap() {
      const open = deps.openDrawer();
      const drawer = open ? cabinet.drawer(open) : undefined;
      if (!drawer) return null;
      const { width, height } = size();
      const ids = drawer.folders.map((slot) => slot.file.id);
      const black = new MeshBasicMaterial({ color: 0x000000 });
      const flat = ids.map(
        (_, index) =>
          new MeshBasicMaterial({
            color: new Color().setRGB((index + 1) / 255, 128 / 255, 0, LinearSRGBColorSpace),
          }),
      );
      const owner = new Map<Object3D, number>();
      drawer.folders.forEach((slot, index) => slot.mesh.traverse((node) => owner.set(node, index)));
      const saved: {
        node: Object3D & { material: Material | Material[] };
        material: Material | Material[];
      }[] = [];
      scene.traverse((node) => {
        const withMaterial = node as Object3D & { material?: Material | Material[] };
        if (!withMaterial.material) return;
        saved.push({
          node: withMaterial as Object3D & { material: Material | Material[] },
          material: withMaterial.material,
        });
        const index = owner.get(node);
        withMaterial.material = index === undefined ? black : flat[index];
      });
      const target = new WebGLRenderTarget(width, height);
      const before = {
        target: gl.getRenderTarget(),
        toneMapping: gl.toneMapping,
        background: scene.background,
        fog: scene.fog,
        override: scene.overrideMaterial,
        clear: gl.getClearColor(new Color()),
        alpha: gl.getClearAlpha(),
        shadows: gl.shadowMap.enabled,
        autoClear: gl.autoClear,
      };
      const data = new Uint8Array(width * height);
      try {
        scene.background = null;
        scene.fog = null;
        scene.overrideMaterial = null;
        gl.toneMapping = NoToneMapping;
        gl.shadowMap.enabled = false;
        gl.autoClear = true;
        gl.setClearColor(0x000000, 1);
        gl.setRenderTarget(target);
        gl.render(scene, camera);
        const rgba = new Uint8Array(width * height * 4);
        gl.readRenderTargetPixels(target, 0, 0, width, height, rgba);
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const at = ((height - 1 - y) * width + x) * 4;
            const r = rgba[at] ?? 0;
            const g = rgba[at + 1] ?? 0;
            data[y * width + x] = Math.abs(g - 128) <= 3 && r >= 1 && r <= ids.length ? r : 0;
          }
        }
      } finally {
        gl.setRenderTarget(before.target);
        gl.toneMapping = before.toneMapping;
        gl.shadowMap.enabled = before.shadows;
        gl.autoClear = before.autoClear;
        gl.setClearColor(before.clear, before.alpha);
        scene.background = before.background;
        scene.fog = before.fog;
        scene.overrideMaterial = before.override;
        for (const entry of saved) entry.node.material = entry.material;
        target.dispose();
        black.dispose();
        for (const material of flat) material.dispose();
      }
      return { width, height, ids, data };
    },
  };
}
