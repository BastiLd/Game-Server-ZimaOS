// The state machine of the archive (PLAN 10.3). It owns the logical state (a small store the
// interface reads), runs the transitions on a timeline and writes the result into the rigs
// once per frame. Nothing in here knows React.
import { Matrix4, type PerspectiveCamera, Quaternion, type Ray, Plane, Vector3 } from 'three';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { SoundId } from '@/audio/engine';
import type { ArchiveFile, DrawerId } from '@/data/types';
import { easeInOutCubic, easeOutCubic, linear, Timeline } from './anim';
import {
  CAB,
  CAMERA_DESK,
  CAMERA_OVERVIEW,
  CAMERA_READ,
  type CameraPose,
  DRAWER,
  DRAWER_ORDER,
  drawerCamera,
  drawerY,
  FOLDER,
  PAGE,
  SPREAD,
  TIMING,
} from './dims';
import type { ArchiveDebug } from './debug';
import type { PageCache } from './pages/cache';
import { pageOmissions } from './pages/render';
import type { CabinetRig, DrawerRig, FolderSlot, Hit } from './rig/cabinet';
import { type DeskFolderRig, SHEET_POOL } from './rig/deskFolder';

export type Phase = 'overview' | 'drawer' | 'folder';

/** Drawers behind the PIN gate. */
export const LOCKED_DRAWERS: readonly DrawerId[] = ['personen', 'lockdown'];

export interface ArchiveUi {
  phase: Phase;
  busy: boolean;
  drawer: DrawerId | null;
  peek: DrawerId | null;
  hover: string | null;
  highlight: string | null;
  /** The file on the desk (set as soon as it leaves the drawer). */
  file: ArchiveFile | null;
  /** Number of the sheet on the right, 0-based. */
  page: number;
  reading: boolean;
  /**
   * Screen position of the tooltip of the hovered folder, in canvas pixels. (Opus 5.5) It
   * stands beside all tabs: `x` is the edge it starts from, `side` the direction it grows
   * in, `room` the width it may take.
   */
  tooltip: { id: string; x: number; y: number; side: 'left' | 'right'; room: number } | null;
  /** A PIN dialog for this drawer is open: the scene is dimmed. */
  pinGate: DrawerId | null;
  /** The camera may be turned by hand (overview at rest). */
  orbit: boolean;
  cursor: 'default' | 'pointer' | 'grab' | 'grabbing';
}

export interface ControllerDeps {
  files: ArchiveFile[];
  loadFile: (id: string) => Promise<ArchiveFile | null>;
  requestPin: (drawer: DrawerId) => Promise<boolean>;
  play: (id: SoundId, options?: { duration?: number; volume?: number }) => void;
  /** Called before a file is drawn for the first time (fonts). */
  prepare: () => Promise<void>;
}

/** What the scene hands over once the WebGL side exists. */
export interface SceneView {
  cabinet: CabinetRig;
  deskFolder: DeskFolderRig;
  pages: PageCache;
  camera: PerspectiveCamera;
  invalidate: () => void;
  /** Freezes the picture for a 150 ms cross-fade (reduced motion). */
  snapshot: () => Promise<void>;
  /** Canvas size in CSS pixels. */
  size: () => { width: number; height: number };
  setLabelGlow: (opacity: number) => void;
  setHighlight: (opacity: number) => void;
  /** (Opus 5.5) Lift of a hovered folder in the active theme, in metres. */
  hoverLift: () => number;
  /** (Opus 5.5) Hooks for the checks, development only. */
  debug?: ArchiveDebug;
}

interface OutFolder {
  slot: FolderSlot;
  drawer: DrawerId;
  startPosition: Vector3;
  startQuaternion: Quaternion;
}

const DESK_POSITION = new Vector3(SPREAD.x, SPREAD.y, SPREAD.z);
const DESK_QUATERNION = new Quaternion();
/** Lying frame of the desk folder to the local frame of a standing folder mesh. */
const LYING_TO_STANDING = new Matrix4()
  .makeTranslation(-FOLDER.w / 2, FOLDER.h / 2, -FOLDER.t / 2)
  .multiply(new Matrix4().makeRotationX(Math.PI / 2));
const DESK_PLANE = new Plane(new Vector3(0, 1, 0), -SPREAD.y);
const IDENTITY = new Matrix4();

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const pullKey = (id: DrawerId): string => `pull:${id}`;
const flipKey = (index: number): string => `flip:${index}`;

export class ArchiveController {
  readonly store: StoreApi<ArchiveUi>;
  private readonly tl = new Timeline(() => this.view?.invalidate());
  private view: SceneView | null = null;
  private reduced = false;
  private out: OutFolder | null = null;
  private readonly unlocked = new Set<DrawerId>();
  private readonly stamped = new Set<string>();
  private queued: (() => void) | null = null;
  private cameraFrom: CameraPose = CAMERA_OVERVIEW;
  private cameraTo: CameraPose = CAMERA_OVERVIEW;
  /** `sound`: (Opus 5.5) the turn at which the drag last rustled. */
  private drag: {
    index: number;
    origin: 0 | 1;
    startX: number;
    moved: boolean;
    t: number;
    sound: number;
  } | null = null;
  private pulse = 0;
  private disposed = false;
  private readonly scratch = { a: new Vector3(), b: new Vector3(), q: new Quaternion() };

  constructor(private readonly deps: ControllerDeps) {
    this.store = createStore<ArchiveUi>(() => ({
      phase: 'overview',
      busy: false,
      drawer: null,
      peek: null,
      hover: null,
      highlight: null,
      file: null,
      page: 0,
      reading: false,
      tooltip: null,
      pinGate: null,
      orbit: true,
      cursor: 'default',
    }));
  }

  /** Values of the timeline for the checks. */
  debug(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const key of this.tl.keys('')) out[key] = Math.round(this.tl.get(key) * 1000) / 1000;
    return out;
  }

  /**
   * (Opus 5.5) Rows that the drawn pages of the open file left to the reading mode, keyed
   * `theme:page number`, for the checks.
   */
  omissions(): Record<string, number> {
    const out: Record<string, number> = {};
    const id = this.store.getState().file?.id;
    if (!id) return out;
    for (const [key, count] of pageOmissions) {
      const [theme, file, page] = key.split(':');
      if (file === id) out[`${theme}:${page}`] = count;
    }
    return out;
  }

  /** (Opus 5.5) Pick, tab positions and the id picture of the open drawer, for the checks. */
  inspect(): ArchiveDebug | null {
    return this.view?.debug ?? null;
  }

  get ui(): ArchiveUi {
    return this.store.getState();
  }

  attach(view: SceneView | null): void {
    this.view = view;
    if (view) {
      this.applyCameraPose(this.cameraTo);
      this.refreshTextures();
      this.apply();
      view.invalidate();
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  dispose(): void {
    this.disposed = true;
    this.view = null;
    this.queued = null;
  }

  // ---- frame ---------------------------------------------------------------------------------

  /**
   * (Opus 5.5) Speed of all animations. The checks set it to 0 for a picture in the middle
   * of a movement, which a software renderer would otherwise only hit by chance.
   */
  timeScale = 1;

  /** Advances the animations by `ms` and writes them into the scene. True: draw again. */
  frame(ms: number): boolean {
    const moving = this.tl.step(Math.min(ms, 100) * this.timeScale);
    // (Opus 5.5) A stopped clock (checks) draws no further pictures by itself; the checks
    // step it by hand.
    if (this.timeScale === 0) {
      this.apply();
      return false;
    }
    if (this.ui.highlight) this.pulse = (this.pulse + ms / TIMING.highlightPulse) % 1;
    this.apply();
    return moving || Boolean(this.ui.highlight && !this.reduced) || Boolean(this.drag);
  }

  private apply(): void {
    const view = this.view;
    if (!view) return;
    const ui = this.ui;
    let glow = 0;
    const pulse = this.reduced ? 1 : 0.5 + 0.5 * Math.sin(this.pulse * Math.PI * 2);
    for (const drawer of view.cabinet.drawers) {
      const pull = this.tl.get(pullKey(drawer.id));
      const lift = this.tl.get(`lift:${drawer.id}`);
      drawer.group.position.set(0, drawerY(drawer.index) + lift * 0.01, CAB.frontZ + pull);
      drawer.folderGroup.visible = pull > 0.1;
      const drawerGlow = this.tl.get(`glow:${drawer.id}`);
      drawer.labelGlow.visible = drawerGlow > 0.01;
      glow = Math.max(glow, drawerGlow);
      if (!drawer.folderGroup.visible) continue;
      // (Opus 5.5) A hovered folder only rises straight up; the highlight of a search hit
      // adds its own lift. Nothing tilts and the neighbours stay at rest (PLAN 10.3 asked
      // for a tilt and a nudge, which pushed the tab down and sideways over its neighbours).
      const rise = view.hoverLift();
      for (const slot of drawer.folders) {
        const id = slot.file.id;
        const hover = this.tl.get(`hover:${id}`);
        const lit = ui.highlight === id;
        slot.mesh.position.set(slot.x, slot.y + rise * hover + (lit ? FOLDER.highlightLift : 0), slot.z);
        slot.mesh.visible = this.out?.slot !== slot;
        slot.glow.visible = lit;
      }
    }
    const marked = ui.hover && ui.phase === 'drawer' ? view.cabinet.folder(ui.hover)?.slot : undefined;
    view.cabinet.markHover(marked && marked.mesh.visible ? marked : null);
    view.setLabelGlow(glow * 0.55);
    view.setHighlight(0.35 + 0.55 * pulse);

    const folder = view.deskFolder;
    const out = this.out;
    folder.root.visible = Boolean(out);
    if (out && ui.file) {
      const fly = this.tl.get('fly');
      folder.root.position.lerpVectors(out.startPosition, DESK_POSITION, fly);
      folder.root.position.y += 0.25 * Math.sin(Math.PI * fly);
      folder.root.quaternion.slerpQuaternions(out.startQuaternion, DESK_QUATERNION, fly);
      const file = ui.file;
      const total = file.pages.length;
      const sheets: { index: number; t: number }[] = [];
      let flipped = 0;
      let top = -1;
      for (let index = 0; index < total; index += 1) {
        const t = this.tl.get(flipKey(index), index < ui.page ? 1 : 0);
        if (t >= 1) flipped += 1;
        else if (t > 0) sheets.push({ index, t });
        else if (top < 0) top = index;
      }
      if (top >= 0) sheets.push({ index: top, t: 0 });
      const stampDone = this.stamped.has(file.id);
      folder.update(
        {
          cover: this.tl.get('cover'),
          flipped,
          total,
          sheets: sheets.slice(0, SHEET_POOL),
          stamp: stampDone ? 0 : this.tl.get('stamp'),
        },
        (index) => view.pages.page(file, index, index === 0 && stampDone),
        view.pages.backMirrored(),
      );
    }

    if (!ui.orbit) {
      const k = this.tl.get('cam', 1);
      const { a, b } = this.scratch;
      a.set(...this.cameraFrom.position).lerp(b.set(...this.cameraTo.position), k);
      view.camera.position.copy(a);
      a.set(...this.cameraFrom.target).lerp(b.set(...this.cameraTo.target), k);
      view.camera.lookAt(a);
    }
  }

  private applyCameraPose(pose: CameraPose): void {
    const view = this.view;
    if (!view) return;
    view.camera.position.set(...pose.position);
    view.camera.lookAt(...pose.target);
  }

  private moveCamera(to: CameraPose, ms: number): Promise<boolean> {
    const view = this.view;
    if (view) {
      // Start from where the camera really is (the overview may have been turned by hand).
      const k = this.tl.get('cam', 1);
      const { a, b } = this.scratch;
      a.set(...this.cameraFrom.target).lerp(b.set(...this.cameraTo.target), k);
      const position = view.camera.position;
      this.cameraFrom = { position: [position.x, position.y, position.z], target: [a.x, a.y, a.z] };
    } else this.cameraFrom = this.cameraTo;
    this.cameraTo = to;
    this.store.setState({ orbit: false });
    this.tl.set('cam', 0);
    return this.tl.to('cam', 1, ms, easeInOutCubic);
  }

  private ms(value: number): number {
    return this.reduced ? 0 : value;
  }

  /** In reduced motion every transition is a jump under a short cross-fade. */
  private async fade(): Promise<void> {
    if (this.reduced && this.view) await this.view.snapshot();
  }

  private kick(): void {
    this.view?.invalidate();
  }

  private setBusy(busy: boolean): void {
    this.store.setState({ busy });
    if (!busy) {
      const next = this.queued;
      this.queued = null;
      next?.();
    }
  }

  /** While something runs, one further request is remembered and all others are dropped. */
  private gate(action: () => void): boolean {
    if (!this.ui.busy) return true;
    this.queued = action;
    return false;
  }

  // ---- drawers -------------------------------------------------------------------------------

  /** DRAWER_PEEK: the hovered drawer comes out a little. */
  peek(id: DrawerId | null): void {
    const ui = this.ui;
    if (ui.busy || ui.phase === 'folder') return;
    const target = id && id !== ui.drawer ? id : null;
    if (target === ui.peek) return;
    if (ui.peek) {
      void this.tl.to(pullKey(ui.peek), 0, this.ms(TIMING.peek), easeOutCubic);
      void this.tl.to(`lift:${ui.peek}`, 0, this.ms(TIMING.peek));
      void this.tl.to(`glow:${ui.peek}`, 0, this.ms(TIMING.peek));
    }
    if (target) {
      void this.tl.to(pullKey(target), DRAWER.peek, this.ms(TIMING.peek), easeOutCubic);
      void this.tl.to(`lift:${target}`, 1, this.ms(TIMING.peek));
      void this.tl.to(`glow:${target}`, 1, this.ms(TIMING.peek));
      this.deps.play('drawer', { duration: 0.2, volume: 0.35 });
    }
    this.store.setState({ peek: target });
    this.kick();
  }

  /** DRAWER_OPEN, behind the PIN gate for two of the drawers. Resolves true when it is open. */
  async openDrawer(id: DrawerId): Promise<boolean> {
    if (this.disposed) return false;
    if (!this.gate(() => void this.openDrawer(id))) return false;
    const ui = this.ui;
    if (ui.phase === 'folder') await this.closeFolder();
    if (this.ui.drawer === id) return true;
    this.setBusy(true);
    if (LOCKED_DRAWERS.includes(id) && !this.unlocked.has(id)) {
      this.store.setState({ pinGate: id });
      const ok = await this.deps.requestPin(id);
      this.store.setState({ pinGate: null });
      if (this.disposed) return false;
      if (!ok) {
        this.setBusy(false);
        return false;
      }
      this.unlocked.add(id);
    }
    await this.fade();
    this.hoverFolder(null, true);
    this.store.setState({ drawer: id, peek: null, highlight: null, phase: 'drawer' });
    for (const other of DRAWER_ORDER) {
      void this.tl.to(`lift:${other}`, 0, this.ms(TIMING.peek));
      void this.tl.to(`glow:${other}`, 0, this.ms(TIMING.peek));
      if (other !== id) void this.tl.to(pullKey(other), 0, this.ms(TIMING.drawerClose));
    }
    this.deps.play('drawer', { duration: TIMING.drawerOpen / 1000 });
    void this.moveCamera(drawerCamera(DRAWER_ORDER.indexOf(id)), this.ms(TIMING.camera));
    this.kick();
    await this.tl.to(pullKey(id), DRAWER.open, this.ms(TIMING.drawerOpen), easeOutCubic);
    this.setBusy(false);
    this.kick();
    return true;
  }

  /** DRAWER_CLOSE: back to the overview. */
  async closeDrawer(): Promise<void> {
    if (!this.gate(() => void this.closeDrawer())) return;
    const id = this.ui.drawer;
    if (!id || this.ui.phase !== 'drawer') return;
    this.setBusy(true);
    await this.fade();
    this.hoverFolder(null, true);
    this.store.setState({ highlight: null });
    this.deps.play('drawer', { duration: 0.4, volume: 0.7 });
    const camera = this.moveCamera(CAMERA_OVERVIEW, this.ms(TIMING.camera));
    this.kick();
    await Promise.all([this.tl.to(pullKey(id), 0, this.ms(TIMING.drawerClose)), camera]);
    if (this.disposed) return;
    this.applyCameraPose(CAMERA_OVERVIEW);
    this.cameraFrom = CAMERA_OVERVIEW;
    this.cameraTo = CAMERA_OVERVIEW;
    // Back at rest the camera may be turned by hand again.
    this.store.setState({ drawer: null, phase: 'overview', orbit: true });
    this.setBusy(false);
    this.kick();
  }

  // ---- folders -------------------------------------------------------------------------------

  /** FOLDER_HOVER from the pointer or the keyboard. */
  hoverFolder(id: string | null, silent = false): void {
    const ui = this.ui;
    if (id === ui.hover) return;
    if (id && (ui.busy || ui.phase !== 'drawer')) return;
    if (ui.hover) void this.tl.to(`hover:${ui.hover}`, 0, this.ms(TIMING.hover));
    let tooltip: ArchiveUi['tooltip'] = null;
    if (id) {
      const found = this.view?.cabinet.folder(id);
      if (!found || found.drawer.id !== ui.drawer) return;
      void this.tl.to(`hover:${id}`, 1, this.ms(TIMING.hover), easeOutCubic);
      if (!silent) this.deps.play('folderLift', { volume: 0.3 });
      tooltip = this.tooltipFor(found.slot, found.drawer);
    }
    this.store.setState({ hover: id, tooltip, highlight: id ? null : ui.highlight });
    this.kick();
  }

  /**
   * (Opus 5.5) The tooltip stands beside the tabs of the open drawer, at the height of the
   * lifted tab, on the side with more room: it never covers a tab and lets the pointer
   * through (CSS), so it cannot get between the mouse and the next folder.
   */
  private tooltipFor(slot: FolderSlot, drawer: DrawerRig): ArchiveUi['tooltip'] {
    const view = this.view;
    if (!view) return null;
    const { width, height } = view.size();
    view.camera.updateMatrixWorld();
    const toScreen = (point: Vector3): [number, number] => {
      point.project(view.camera);
      return [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
    };
    // Rest positions of all tab corners, lifted by the hover where that can matter.
    let left = Infinity;
    let right = -Infinity;
    const lift = view.hoverLift() + FOLDER.highlightLift;
    for (const other of drawer.folders) {
      other.mesh.parent?.updateWorldMatrix(true, false);
      for (const dx of [-1, 1])
        for (const up of [0, lift]) {
          const [x] = toScreen(
            this.scratch.a
              .set(
                other.x + other.tabX + (dx * FOLDER.tabW) / 2,
                other.y + FOLDER.h + FOLDER.tabH + up,
                other.z,
              )
              .applyMatrix4(other.mesh.parent?.matrixWorld ?? IDENTITY),
          );
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
    }
    slot.mesh.parent?.updateWorldMatrix(true, false);
    const [, y] = toScreen(
      this.scratch.a
        .set(slot.x + slot.tabX, slot.y + FOLDER.h + FOLDER.tabH / 2 + view.hoverLift(), slot.z)
        .applyMatrix4(slot.mesh.parent?.matrixWorld ?? IDENTITY),
    );
    const gap = 12;
    const roomRight = width - right - gap * 2;
    const roomLeft = left - gap * 2;
    const side = roomRight >= roomLeft ? 'right' : 'left';
    return {
      id: slot.file.id,
      x: side === 'right' ? right + gap : left - gap,
      y: Math.min(height - 40, Math.max(40, y)),
      side,
      room: Math.max(0, Math.round(side === 'right' ? roomRight : roomLeft)),
    };
  }

  /** FOLDER_FLY and FOLDER_OPEN. */
  async openFolder(id: string): Promise<void> {
    if (this.disposed) return;
    if (!this.gate(() => void this.openFolder(id))) return;
    const view = this.view;
    const found = view?.cabinet.folder(id);
    if (!view || !found || this.ui.phase !== 'drawer' || found.drawer.id !== this.ui.drawer) return;
    this.setBusy(true);
    const [file] = await Promise.all([this.deps.loadFile(id), this.deps.prepare()]);
    if (this.disposed || this.view !== view) return;
    if (!file) {
      this.setBusy(false);
      return;
    }
    await this.fade();
    const { slot, drawer } = found;
    // The desk folder starts exactly where the folder stands (tilted and lifted by the hover).
    slot.mesh.updateWorldMatrix(true, false);
    const start = new Matrix4().multiplyMatrices(slot.mesh.matrixWorld, LYING_TO_STANDING);
    const startPosition = new Vector3();
    const startQuaternion = new Quaternion();
    start.decompose(startPosition, startQuaternion, new Vector3());
    this.out = { slot, drawer: drawer.id, startPosition, startQuaternion };
    view.deskFolder.setFile(drawer.id, slot.cell, slot.tabX);
    this.tl.clear('flip:');
    this.tl.set('fly', 0);
    this.tl.set('cover', 0);
    this.tl.set('stamp', 0);
    this.store.setState({ file, page: 0, hover: null, tooltip: null, highlight: null, reading: false });
    this.tl.set(`hover:${id}`, 0);
    this.refreshTextures();
    this.deps.play('folderLift');
    void this.moveCamera(CAMERA_DESK, this.ms(TIMING.camera));
    this.kick();
    await this.tl.to('fly', 1, this.ms(TIMING.fly));
    this.deps.play('folderDrop');
    await this.tl.to('cover', 1, this.ms(TIMING.coverOpen));
    if (!this.stamped.has(id)) {
      // First opening in this session: the stamp comes down, then it is part of the sheet.
      view.pages.page(file, 0, true);
      await this.tl.to('stamp', 1, this.ms(TIMING.stamp), linear);
      this.deps.play('stamp');
      this.stamped.add(id);
    }
    if (this.disposed) return;
    this.store.setState({ phase: 'folder' });
    view.pages.warm(file, [1, 2], () => false);
    this.setBusy(false);
    this.kick();
  }

  /** FOLDER_CLOSE: cover down, back into the drawer. */
  async closeFolder(): Promise<void> {
    if (!this.gate(() => void this.closeFolder())) return;
    const out = this.out;
    const file = this.ui.file;
    if (!out || !file || this.ui.phase !== 'folder') return;
    this.setBusy(true);
    await this.fade();
    this.drag = null;
    // Sheets in the air settle at once; the piles stand for them while the cover closes.
    for (let index = 0; index < file.pages.length; index += 1) {
      this.tl.set(flipKey(index), index < this.ui.page ? 1 : 0);
    }
    this.store.setState({ reading: false, cursor: 'default' });
    this.deps.play('folderLift');
    this.kick();
    await this.tl.to('cover', 0, this.ms(TIMING.coverClose));
    void this.moveCamera(drawerCamera(DRAWER_ORDER.indexOf(out.drawer)), this.ms(TIMING.camera));
    await this.tl.to('fly', 0, this.ms(TIMING.flyBack));
    this.deps.play('folderDrop', { volume: 0.6 });
    this.out = null;
    this.tl.clear('flip:');
    this.store.setState({ file: null, page: 0, phase: 'drawer' });
    this.setBusy(false);
    this.kick();
  }

  // ---- pages ---------------------------------------------------------------------------------

  /** PAGE_FLIP by key or button: +1 forwards, -1 backwards. */
  flip(direction: 1 | -1): void {
    const ui = this.ui;
    const file = ui.file;
    if (!file || ui.phase !== 'folder' || ui.busy || this.drag) return;
    const total = file.pages.length;
    const turning = this.tl.keys('flip:').filter((key) => this.tl.moving(key)).length;
    if (turning >= SHEET_POOL - 1) return;
    if (direction === 1) {
      if (ui.page >= total - 1) return;
      const index = ui.page;
      this.store.setState({ page: index + 1 });
      this.turn(index, 1);
    } else {
      if (ui.page <= 0) return;
      const index = ui.page - 1;
      this.store.setState({ page: index });
      this.turn(index, 0);
    }
    this.deps.play('pageFlip', { duration: TIMING.flip / 1000 });
    this.warm();
  }

  /** Jumps to a page (table of contents of the reading mode, checks). */
  goToPage(page: number): void {
    const ui = this.ui;
    const file = ui.file;
    if (!file || ui.phase !== 'folder' || ui.busy) return;
    const target = Math.min(file.pages.length - 1, Math.max(0, page));
    if (target === ui.page) return;
    void this.fade().then(() => {
      for (let index = 0; index < file.pages.length; index += 1)
        this.tl.set(flipKey(index), index < target ? 1 : 0);
      this.store.setState({ page: target });
      this.warm();
      this.kick();
    });
  }

  private turn(index: number, target: 0 | 1): void {
    const start = target === 1 ? 0 : 1;
    if (this.reduced) {
      void this.fade().then(() => {
        this.tl.set(flipKey(index), target);
        this.kick();
      });
      return;
    }
    const from = this.tl.get(flipKey(index), start);
    const share = Math.abs(target - from);
    void this.tl.to(flipKey(index), target, TIMING.flip * Math.max(0.25, share), easeInOutCubic, start);
    this.kick();
  }

  private warm(): void {
    const file = this.ui.file;
    if (!file) return;
    const page = this.ui.page;
    this.view?.pages.warm(
      file,
      [page, page + 1, page + 2, page - 1],
      (index) => index === 0 && this.stamped.has(file.id),
    );
  }

  /** Draws the fixed sheets of the open file again (new file or new theme). */
  refreshTextures(): void {
    const view = this.view;
    const file = this.ui.file;
    if (!view || !file) return;
    view.deskFolder.setFixedTextures(view.pages.contents(file), view.pages.back(), view.pages.stamp());
  }

  /** LUPE: to the reading preset and back. */
  toggleReading(on?: boolean): void {
    const ui = this.ui;
    if (ui.phase !== 'folder' || ui.busy) return;
    const reading = on ?? !ui.reading;
    if (reading === ui.reading) return;
    this.store.setState({ reading });
    void this.fade().then(() => {
      void this.moveCamera(reading ? CAMERA_READ : CAMERA_DESK, this.ms(TIMING.camera));
      this.kick();
    });
  }

  /** One level back: reading preset, folder, drawer. */
  back(): void {
    const ui = this.ui;
    if (!this.gate(() => this.back())) return;
    if (ui.reading) this.toggleReading(false);
    else if (ui.phase === 'folder') void this.closeFolder();
    else if (ui.phase === 'drawer') void this.closeDrawer();
  }

  // ---- search and deep links -----------------------------------------------------------------

  /** SEARCH_HIGHLIGHT: opens the drawer of the hit and lets the folder glow. */
  async highlight(id: string): Promise<boolean> {
    const file = this.deps.files.find((entry) => entry.id === id);
    if (!file) return false;
    if (!this.gate(() => void this.highlight(id))) return false;
    if (this.ui.file?.id === id) return true;
    if (this.ui.phase === 'folder') await this.closeFolder();
    if (!(await this.openDrawer(file.drawer))) return false;
    this.pulse = 0;
    this.store.setState({ highlight: id });
    this.deps.play('folderLift', { volume: 0.3 });
    this.kick();
    return true;
  }

  /** Opens a file from anywhere (link from another window, Enter on a search hit). */
  async openFile(id: string): Promise<void> {
    if (this.ui.file?.id === id) return;
    if (!this.gate(() => void this.openFile(id))) return;
    if (!(await this.highlight(id))) return;
    await this.openFolder(id);
  }

  // ---- pointer -------------------------------------------------------------------------------

  pointerMove(hit: Hit | null, ray: Ray): void {
    if (this.drag) {
      this.dragTo(ray);
      return;
    }
    const ui = this.ui;
    let cursor: ArchiveUi['cursor'] = 'default';
    if (hit?.kind === 'drawer') {
      if (ui.phase !== 'folder' && hit.drawer !== ui.drawer) cursor = 'pointer';
      this.peek(hit.drawer);
      this.hoverFolder(null);
    } else if (hit?.kind === 'folder') {
      this.peek(null);
      if (ui.phase === 'drawer' && hit.drawer === ui.drawer && !ui.busy) {
        cursor = 'pointer';
        this.hoverFolder(hit.id);
      }
    } else {
      this.peek(null);
      this.hoverFolder(null);
      if (hit?.kind === 'corner' && ui.phase === 'folder' && this.cornerUsable(hit.side)) cursor = 'grab';
    }
    if (cursor !== ui.cursor) this.store.setState({ cursor });
  }

  private cornerUsable(side: 'left' | 'right'): boolean {
    const ui = this.ui;
    if (!ui.file || ui.busy) return false;
    return side === 'right' ? ui.page < ui.file.pages.length - 1 : ui.page > 0;
  }

  pointerDown(hit: Hit | null, ray: Ray): void {
    if (hit?.kind !== 'corner' || this.ui.phase !== 'folder' || !this.cornerUsable(hit.side)) return;
    const x = this.deskX(ray);
    if (x === null) return;
    const origin = hit.side === 'right' ? 0 : 1;
    const index = origin === 0 ? this.ui.page : this.ui.page - 1;
    this.drag = {
      index,
      origin,
      startX: Math.max(0.03, Math.abs(x)),
      moved: false,
      t: origin,
      sound: origin,
    };
    this.store.setState({ cursor: 'grabbing' });
  }

  /** x of the pointer on the desk, relative to the spine. */
  private deskX(ray: Ray): number | null {
    const point = ray.intersectPlane(DESK_PLANE, this.scratch.a);
    return point ? point.x - SPREAD.x : null;
  }

  private dragTo(ray: Ray): void {
    const drag = this.drag;
    const x = this.deskX(ray);
    if (!drag || x === null) return;
    // The sheet follows the hand: at the start edge t is 0 (or 1), at the far edge the opposite.
    const t = Math.acos(Math.min(1, Math.max(-1, x / drag.startX))) / Math.PI;
    if (!drag.moved && Math.abs(t - drag.origin) < 0.03) return;
    drag.moved = true;
    drag.t = clamp01(t);
    this.tl.set(flipKey(drag.index), drag.t);
    // (Opus 5.5) The rustle follows the drag (PLAN 7): a short one per fifth of the turn.
    if (Math.abs(drag.t - drag.sound) >= 0.2) {
      drag.sound = drag.t;
      this.deps.play('pageFlip', { duration: 0.12, volume: 0.5 });
    }
    this.kick();
  }

  pointerUp(): void {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    this.store.setState({ cursor: 'default' });
    if (!drag.moved) {
      // A click on the corner plays the whole turn.
      this.flip(drag.origin === 0 ? 1 : -1);
      return;
    }
    // Released: the turn completes from 40 % on, otherwise the sheet falls back.
    const forwards = drag.origin === 0 ? drag.t >= 0.4 : drag.t > 0.6;
    this.store.setState({ page: forwards ? drag.index + 1 : drag.index });
    this.turn(drag.index, forwards ? 1 : 0);
    // (Opus 5.5) The last rustle lasts as long as the rest of the turn.
    const rest = Math.abs((forwards ? 1 : 0) - drag.t);
    this.deps.play('pageFlip', { duration: (TIMING.flip / 1000) * Math.max(0.25, rest) });
    this.warm();
  }

  click(hit: Hit | null): void {
    if (!hit || this.drag) return;
    if (hit.kind === 'drawer') {
      if (this.ui.phase === 'folder') this.back();
      else if (hit.drawer !== this.ui.drawer) void this.openDrawer(hit.drawer);
    } else if (hit.kind === 'folder') {
      if (this.ui.phase === 'drawer' && hit.drawer === this.ui.drawer) void this.openFolder(hit.id);
    } else if (hit.kind === 'background') this.back();
  }

  doubleClick(hit: Hit | null): void {
    if (hit?.kind === 'page') this.toggleReading();
  }

  /** Width of one page on the desk: used by the checks to aim at the corner. */
  static readonly pageWidth = PAGE.w + PAGE.gap;
}
