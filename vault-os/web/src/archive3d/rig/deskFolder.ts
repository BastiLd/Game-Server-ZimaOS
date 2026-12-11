// The folder on the desk pad (PLAN 10.4): cover, the two piles of sheets, the sheets that
// are turning right now and the stamp. Built in the "lying frame": the spine is the z axis
// through the origin, the closed folder lies to the right of it (x > 0), y is up and the
// top edge of the pages points to -z.
import {
  BackSide,
  BoxGeometry,
  type BufferGeometry,
  DoubleSide,
  FrontSide,
  Group,
  type Material,
  Mesh,
  PlaneGeometry,
  type Texture,
} from 'three';
import type { ThemeName } from '@/config/brand';
import type { DrawerId } from '@/data/types';
import { addShaderPatch, type MaterialLibrary } from '@/theme/gfx/materials';
import { FOLDER, PAGE } from '../dims';
import { ATLAS } from '../labels';
import { STAMP_SPOT } from '../pages/render';
import type { Hit } from './cabinet';
import { merge, pinUv } from './geo';

/** Sheets that can turn at the same time, plus the one lying on top of the right pile. */
export const SHEET_POOL = 5;

const CURL_VERTEX = /* glsl */ `
uniform float uFlip;
// A sheet that turns from the right (t = 0) to the left (t = 1): it swings around the spine
// and bends around a roll of 2 to 6 cm. Returns the point for the distance s from the spine.
vec2 curlPoint(float s, float t, out float theta) {
  float phi = 3.14159265 * pow(t, 1.6);
  float tip = 3.14159265 * (1.0 - pow(1.0 - t, 1.6));
  float beta = tip - phi;
  float r = 0.02 + 0.04 * sin(3.14159265 * t);
  float s0 = 0.03 + 0.06 * t;
  float arc = r * beta;
  vec2 dir = vec2(cos(phi), sin(phi));
  if (s <= s0) {
    theta = phi;
    return s * dir;
  }
  vec2 base = s0 * dir;
  if (s <= s0 + arc) {
    float a = (s - s0) / r;
    theta = phi + a;
    return base + r * vec2(sin(phi + a) - sin(phi), cos(phi) - cos(phi + a));
  }
  vec2 end = base + r * vec2(sin(tip) - sin(phi), cos(phi) - cos(tip));
  theta = tip;
  return end + (s - s0 - arc) * vec2(cos(tip), sin(tip));
}
`;

type PageMaterial = Material & { map: Texture | null };

class Sheet {
  readonly mesh: Mesh;
  readonly flip = { value: 0 };
  /** Number of the page this sheet shows, -1: free. */
  index = -1;
  private front: PageMaterial | null = null;
  private back: PageMaterial | null = null;

  constructor(geometry: BufferGeometry) {
    this.mesh = new Mesh(geometry);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.receiveShadow = true;
  }

  build(library: MaterialLibrary, theme: ThemeName): void {
    this.disposeMaterials();
    const make = (side: typeof FrontSide | typeof BackSide): PageMaterial => {
      const material = library.createPage(theme, side, null) as PageMaterial;
      addShaderPatch(material, 'curl', (shader) => {
        shader.uniforms.uFlip = this.flip;
        shader.vertexShader = shader.vertexShader
          .replace('void main() {', `${CURL_VERTEX}\nvoid main() {`)
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
            float curlTheta;
            vec2 curlXY = curlPoint(position.x, uFlip, curlTheta);
            objectNormal = vec3(-sin(curlTheta), cos(curlTheta), 0.0);`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            transformed.xy = vec2(curlXY.x, curlXY.y + position.y);`,
          );
      });
      return material;
    };
    this.front = make(FrontSide);
    this.back = make(BackSide);
    this.mesh.material = [this.front, this.back];
  }

  setTextures(front: Texture, back: Texture): void {
    // Only the first texture changes the shader (map or no map); later ones just swap.
    for (const [material, texture] of [
      [this.front, front],
      [this.back, back],
    ] as const) {
      if (!material || material.map === texture) continue;
      if (!material.map) material.needsUpdate = true;
      material.map = texture;
    }
  }

  disposeMaterials(): void {
    this.front?.dispose();
    this.back?.dispose();
    this.front = null;
    this.back = null;
  }
}

/** A sheet-sized plane lying flat, x from the gap to the page width, top edge at -z. */
function pagePlane(segments: number, left = false): BufferGeometry {
  const geometry = new PlaneGeometry(PAGE.w, PAGE.h, segments, segments > 1 ? 2 : 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((left ? -1 : 1) * (PAGE.gap + PAGE.w / 2), 0, 0);
  return geometry;
}

export interface DeskFolderView {
  /** 0 closed, 1 cover lying open on the left. */
  cover: number;
  /** Number of sheets lying on the left pile. */
  flipped: number;
  /** Sheets in the file. */
  total: number;
  /** Turning sheets and the top sheet of the right pile: page number and progress. */
  sheets: { index: number; t: number }[];
  /** 0: no stamp in the air, 0..1 while it comes down. */
  stamp: number;
}

export class DeskFolderRig {
  readonly root = new Group();
  private readonly hinge = new Group();
  private readonly inner = new Group();
  private readonly backCover: Mesh;
  private readonly frontCover: Mesh;
  private readonly contents: Mesh;
  private readonly rightPile: Mesh;
  private readonly leftPile: Mesh;
  private readonly leftTop: Mesh;
  private readonly stampGroup = new Group();
  private readonly stamp: Mesh;
  private readonly sheets: Sheet[] = [];
  private readonly hits: Mesh[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private pageMaterials: PageMaterial[] = [];
  private coverGeometryKey = '';

  constructor() {
    const { cover } = FOLDER;
    this.backCover = new Mesh();
    this.backCover.castShadow = true;
    this.backCover.receiveShadow = true;
    this.frontCover = new Mesh();
    this.frontCover.castShadow = true;
    this.frontCover.receiveShadow = true;
    // The cover turns around the spine at half the thickness of the closed folder.
    this.hinge.position.set(0, FOLDER.t / 2, 0);
    // Inside `inner` coordinates are those of the open folder, whatever the cover does.
    this.inner.rotation.z = -Math.PI;
    this.hinge.add(this.frontCover, this.inner);

    const lyingY = -FOLDER.t / 2;
    this.contents = new Mesh(this.keep(pagePlane(1, true)));
    this.contents.position.y = lyingY + cover + 0.0002;
    this.contents.receiveShadow = true;
    const pile = this.keep(new BoxGeometry(PAGE.w, 1, PAGE.h));
    this.leftPile = new Mesh(pile);
    this.leftPile.position.x = -(PAGE.gap + PAGE.w / 2);
    this.leftTop = new Mesh(this.keep(pagePlane(1, true)));
    this.leftTop.receiveShadow = true;
    this.inner.add(this.contents, this.leftPile, this.leftTop);

    this.rightPile = new Mesh(pile);
    this.rightPile.position.x = PAGE.gap + PAGE.w / 2;

    const sheetGeometry = this.keep(pagePlane(40));
    // Both faces draw all triangles: group 0 with the front material, group 1 with the back.
    const count = sheetGeometry.index
      ? sheetGeometry.index.count
      : sheetGeometry.getAttribute('position').count;
    sheetGeometry.addGroup(0, count, 0);
    sheetGeometry.addGroup(0, count, 1);
    for (let i = 0; i < SHEET_POOL; i += 1) {
      const sheet = new Sheet(sheetGeometry);
      this.sheets.push(sheet);
    }

    // The stamp comes down on the spot the page renderer prints it on.
    const stampPlane = this.keep(pagePlane(1));
    const spotX = PAGE.gap + STAMP_SPOT.u * PAGE.w;
    const spotZ = -PAGE.h / 2 + STAMP_SPOT.v * PAGE.h;
    stampPlane.translate(-spotX, 0, -spotZ);
    this.stamp = new Mesh(stampPlane);
    this.stampGroup.position.set(spotX, 0, spotZ);
    this.stampGroup.add(this.stamp);
    this.stampGroup.visible = false;

    const hitPage = this.keep(pagePlane(1));
    const corner = this.keep(new PlaneGeometry(0.075, 0.075).rotateX(-Math.PI / 2));
    const addHit = (geometry: BufferGeometry, hit: Hit, x: number, z: number, y: number): void => {
      const mesh = new Mesh(geometry);
      mesh.position.set(x, y, z);
      mesh.visible = false;
      mesh.userData.hit = hit;
      this.hits.push(mesh);
      this.root.add(mesh);
    };
    addHit(hitPage, { kind: 'page', side: 'right' }, 0, 0, 0.012);
    addHit(hitPage, { kind: 'page', side: 'left' }, -(PAGE.gap * 2 + PAGE.w), 0, 0.012);
    const cornerX = PAGE.gap + PAGE.w - 0.0375;
    const cornerZ = PAGE.h / 2 - 0.0375;
    addHit(corner, { kind: 'corner', side: 'right' }, cornerX, cornerZ, 0.013);
    addHit(corner, { kind: 'corner', side: 'left' }, -cornerX, cornerZ, 0.013);

    this.root.add(
      this.backCover,
      this.hinge,
      this.rightPile,
      this.stampGroup,
      ...this.sheets.map((s) => s.mesh),
    );
    this.root.visible = false;
  }

  /** Cover geometry in the colour of the drawer and with the tab of this file. */
  setFile(drawer: DrawerId, cell: number, tabX: number): void {
    const key = `${drawer}:${cell}:${tabX}`;
    if (key === this.coverGeometryKey) return;
    this.coverGeometryKey = key;
    this.backCover.geometry.dispose();
    this.frontCover.geometry.dispose();
    const { w, h, cover, tabW, tabH } = FOLDER;
    const swatch = ATLAS.swatch(drawer);
    const slab = (y: number): BufferGeometry => {
      const geometry = new BoxGeometry(w, cover, h);
      pinUv(geometry, swatch[0], swatch[1]);
      geometry.translate(w / 2, y, 0);
      return geometry;
    };
    // The tab lies flat behind the top edge, its label face up (box face +y is number 2).
    const tab = new BoxGeometry(tabW, 0.003, tabH + 0.004);
    pinUv(tab, swatch[0], swatch[1]);
    const rect = ATLAS.folder(cell);
    const uv = tab.getAttribute('uv');
    uv.setXY(8, rect.u0, rect.v1);
    uv.setXY(9, rect.u1, rect.v1);
    uv.setXY(10, rect.u0, rect.v0);
    uv.setXY(11, rect.u1, rect.v0);
    tab.translate(w / 2 + tabX, 0.0015, -h / 2 - tabH / 2 + 0.002);
    const spine = new BoxGeometry(0.004, FOLDER.t, h);
    pinUv(spine, swatch[0], swatch[1]);
    spine.translate(0.002, FOLDER.t / 2, 0);
    this.backCover.geometry = merge([slab(cover / 2), tab, spine]);
    // Relative to the hinge the cover lies on top of the closed folder.
    this.frontCover.geometry = slab(FOLDER.t / 2 - cover / 2);
  }

  /** Rebuilds the paper materials for a theme. */
  applyTheme(library: MaterialLibrary, theme: ThemeName): void {
    for (const material of this.pageMaterials) material.dispose();
    const labels = library.get('labels', theme);
    const edge = library.get('paperEdge', theme);
    this.backCover.material = labels;
    this.frontCover.material = labels;
    this.rightPile.material = edge;
    this.leftPile.material = edge;
    const flat = (transparent = false): PageMaterial => {
      const material = library.createPage(theme, transparent ? DoubleSide : FrontSide, null) as PageMaterial;
      if (transparent) {
        material.transparent = true;
        material.depthWrite = false;
      }
      this.pageMaterials.push(material);
      return material;
    };
    this.pageMaterials = [];
    this.contents.material = flat();
    this.leftTop.material = flat();
    this.stamp.material = flat(true);
    for (const sheet of this.sheets) sheet.build(library, theme);
  }

  setFixedTextures(contents: Texture, back: Texture, stamp: Texture): void {
    const set = (mesh: Mesh, texture: Texture): void => {
      const material = mesh.material as PageMaterial;
      if (material.map === texture) return;
      if (!material.map) material.needsUpdate = true;
      material.map = texture;
    };
    set(this.contents, contents);
    set(this.leftTop, back);
    set(this.stamp, stamp);
  }

  /**
   * Shows a state of the open folder. `texture` answers with the front of a page; the back
   * of every sheet is the same blank paper.
   */
  update(view: DeskFolderView, texture: (index: number) => Texture, backMirrored: Texture): void {
    const { cover, sheet } = { cover: FOLDER.cover, sheet: PAGE.sheet };
    this.hinge.rotation.z = Math.PI * view.cover;
    const open = view.cover > 0.999;
    // Right pile: fills the closed folder and shrinks by one sheet per turned page.
    const rightTop = FOLDER.t - cover - view.flipped * sheet;
    const rightHeight = Math.max(0.0004, rightTop - cover);
    this.rightPile.scale.y = rightHeight;
    this.rightPile.position.y = cover + rightHeight / 2;
    this.rightPile.visible = view.total - view.flipped > 0;
    // Left pile on the opened cover (inner coordinates: the hinge is the origin).
    const base = -FOLDER.t / 2 + cover;
    const leftHeight = view.flipped * sheet;
    this.leftPile.visible = view.flipped > 0;
    this.leftPile.scale.y = Math.max(0.0001, leftHeight);
    this.leftPile.position.y = base + leftHeight / 2;
    this.leftTop.visible = view.flipped > 0;
    this.leftTop.position.y = base + leftHeight + 0.00015;
    this.contents.visible = view.flipped === 0 && view.cover > 0.02;

    const leftTopY = cover + leftHeight;
    this.sheets.forEach((slot, i) => {
      const item = view.sheets[i];
      // Sheets only exist while the folder is open; closed, the pile stands for them.
      if (!item || view.cover < 0.02) {
        slot.mesh.visible = false;
        slot.index = -1;
        return;
      }
      slot.index = item.index;
      slot.flip.value = item.t;
      slot.setTextures(texture(item.index), backMirrored);
      // Sheets keep their order: low numbers on top at the right, high numbers at the left.
      const order = (1 - item.t) * (view.total - item.index) + item.t * item.index;
      slot.mesh.position.y = rightTop + (leftTopY - rightTop) * item.t + 0.0002 + order * 0.00004;
      slot.mesh.visible = true;
    });

    const flying = view.stamp > 0 && view.stamp < 1;
    this.stampGroup.visible = flying && open;
    if (flying) {
      const ease = view.stamp * view.stamp;
      this.stampGroup.position.y = rightTop + 0.0012 + (1 - ease) * 0.07;
      this.stampGroup.scale.setScalar(1 + (1 - ease) * 0.9);
      (this.stamp.material as Material).opacity = Math.min(1, view.stamp * 2.5);
    }
    for (const hit of this.hits) hit.position.y = rightTop + 0.003;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.pageMaterials) material.dispose();
    for (const sheet of this.sheets) sheet.disposeMaterials();
    this.backCover.geometry.dispose();
    this.frontCover.geometry.dispose();
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }
}
