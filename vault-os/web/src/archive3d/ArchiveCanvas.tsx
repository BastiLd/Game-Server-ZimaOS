'use client';

// The WebGL side of ARCHIV_2026.exe: an R3F canvas with frameloop "demand". The office is
// built by the rigs (plain three.js objects), React Three Fiber provides the canvas, the
// frame loop, the pointer events and the post chain of the theme.
import { OrbitControls } from '@react-three/drei';
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ACESFilmicToneMapping,
  Color,
  Group,
  type Material,
  NoToneMapping,
  PCFShadowMap,
  type PerspectiveCamera,
  PMREMGenerator,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { useStore } from 'zustand';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ThemeName } from '@/config/brand';
import { createRng } from '@/data/mock/rng';
import type { ArchiveFile } from '@/data/types';
import { de } from '@/i18n/de';
import { MaterialLibrary } from '@/theme/gfx/materials';
import { hasPostChain, PostChain } from '@/theme/gfx/post/chains';
import { GFX_PROFILES } from '@/theme/gfx/profiles';
import { type GfxLevel, QUALITY_SPECS, type QualitySpec } from '@/theme/gfx/quality';
import { type MeterMode, QualityMeter } from '@/theme/gfx/autoQuality';
import { precompile } from '@/theme/gfx/compile';
import { watchContext } from '@/theme/gfx/context';
import { debugMode, frameDone, registerCanvas } from '@/theme/gfx/registry';
import { STILL_MS } from '@/os/saver/draw';
import type { ArchiveController, SceneView } from './controller';
import { createArchiveDebug } from './debug';
import { CAMERA_OVERVIEW, FOV, HOVER_LIFT, ORBIT } from './dims';
import { paintAtlas } from './labels';
import { PageCache } from './pages/cache';
import { ensurePageFonts } from './pages/fonts';
import { pickHit } from './pick';
import { CabinetRig, type Hit } from './rig/cabinet';
import { CrtRig } from './rig/crt';
import { DeskFolderRig } from './rig/deskFolder';
import { OfficeRig } from './rig/office';

export interface ArchiveCanvasProps {
  controller: ArchiveController;
  files: ArchiveFile[];
  theme: ThemeName;
  level: Exclude<GfxLevel, 'off'>;
  /** (Opus 5.5) What the frame meter of the auto quality may do (PLAN 12.8). */
  meter: MeterMode;
  /** Reduced motion: no wobble, no flicker, cross-fades instead of flights. */
  still: boolean;
  /** False while the window is minimized: nothing is drawn. */
  visible: boolean;
  /** The camera is in (or on its way to) the reading preset. */
  reading: boolean;
  /** Reports the first finished frame. */
  onReady: () => void;
  /** A picture of the last frame for the 150 ms cross-fade. */
  onSnapshot: (url: string) => void;
  onContext: (lost: boolean) => void;
}

interface Rigs {
  root: Group;
  library: MaterialLibrary;
  cabinet: CabinetRig;
  office: OfficeRig;
  deskFolder: DeskFolderRig;
  /** (Opus 5.5) Screen of the CRT monitor (P2). */
  crt: CrtRig;
  pages: PageCache;
  environment: Texture;
  atlases: Map<ThemeName, Texture>;
}

function buildRigs(gl: WebGLRenderer, files: ArchiveFile[], theme: ThemeName, spec: QualitySpec): Rigs {
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const library = new MaterialLibrary({ anisotropy: Math.min(4, anisotropy) });
  const cabinet = new CabinetRig(files);
  const office = new OfficeRig();
  const deskFolder = new DeskFolderRig();
  const crt = new CrtRig();
  const root = new Group();
  root.add(office.root, cabinet.root, deskFolder.root, crt.screen);
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  const pages = new PageCache({ theme, factor: spec.pageFactor, capacity: spec.pageCache, anisotropy });
  return { root, library, cabinet, office, deskFolder, crt, pages, environment, atlases: new Map() };
}

function disposeRigs(rigs: Rigs): void {
  rigs.cabinet.dispose();
  rigs.office.dispose();
  rigs.deskFolder.dispose();
  rigs.crt.dispose();
  rigs.pages.dispose();
  rigs.library.dispose();
  rigs.environment.dispose();
  for (const atlas of rigs.atlases.values()) atlas.dispose();
  rigs.atlases.clear();
}

const drawerTexts = (): string[] => [
  de.archive.drawers['2025'],
  de.archive.drawers['2026'],
  de.archive.drawers.personen,
  de.archive.drawers.lockdown,
];

/** Paints (or repaints) the label atlas of a theme and hands it to the material library. */
function paintLabels(rigs: Rigs, files: ArchiveFile[], theme: ThemeName, anisotropy: number): void {
  rigs.atlases.get(theme)?.dispose();
  const atlas = paintAtlas(
    theme,
    {
      folders: files.map((file) => ({ id: file.id, title: file.title })),
      dividers: ['ITEM-DNA', 'LOG & CHAT'],
      drawers: drawerTexts(),
    },
    anisotropy,
  );
  rigs.atlases.set(theme, atlas);
  rigs.library.setLabels(theme, atlas);
}

/** Everything that changes with the theme or the quality level, in one go (PLAN 12.1). */
function applyLook(
  rigs: Rigs,
  gl: WebGLRenderer,
  scene: Scene,
  theme: ThemeName,
  spec: QualitySpec,
  files: ArchiveFile[],
): void {
  const profile = GFX_PROFILES[theme];
  const { library } = rigs;
  if (!rigs.atlases.has(theme)) paintLabels(rigs, files, theme, 4);
  const get = (slot: Parameters<MaterialLibrary['get']>[0]): Material => library.get(slot, theme);
  rigs.cabinet.applyMaterials({
    steel: get('steel'),
    labels: get('labels'),
    highlight: get('highlight'),
    labelGlow: get('labelGlow'),
    hoverFrame: get('hoverFrame'),
    hoverPlate: get('hoverPlate'),
  });
  rigs.office.applyMaterials({
    wall: get('wall'),
    floor: get('floor'),
    wood: get('wood'),
    pad: get('pad'),
    prop: get('prop'),
    lampGlow: get('lampGlow'),
    neonGlow: get('neonGlow'),
  });
  rigs.office.applyProfile(profile, spec.shadows);
  rigs.pages.configure({
    theme,
    factor: spec.pageFactor,
    capacity: spec.pageCache,
    anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()),
  });
  rigs.deskFolder.applyTheme(library, theme);
  // (Opus 5.5) The calm still frame first; the Stage animates it unless motion is reduced.
  rigs.crt.applyTheme(theme, STILL_MS);
  const composer = hasPostChain(theme, spec);
  gl.toneMapping = profile.toneMapping === 'aces' && !composer ? ACESFilmicToneMapping : NoToneMapping;
  gl.toneMappingExposure = profile.exposure;
  gl.shadowMap.enabled = spec.shadows && profile.shadows;
  gl.shadowMap.type = PCFShadowMap;
  gl.shadowMap.needsUpdate = true;
  scene.background = new Color(profile.background);
  scene.environment = profile.environment > 0 ? rigs.environment : null;
  scene.environmentIntensity = profile.environment;
}

function setOpacity(material: Material, opacity: number): void {
  material.opacity = opacity;
}

interface StageProps extends Omit<ArchiveCanvasProps, 'visible' | 'onContext'> {
  spec: QualitySpec;
}

function Stage({
  controller,
  files,
  theme,
  level,
  meter,
  spec,
  still,
  reading,
  onReady,
  onSnapshot,
}: StageProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);
  const orbit = useStore(controller.store, (ui) => ui.orbit);
  const pending = useRef<(() => void) | null>(null);
  const ready = useRef(false);
  const lookRef = useRef({ theme, level });
  useEffect(() => {
    lookRef.current = { theme, level };
  }, [theme, level]);

  // The rigs live as long as the canvas; theme and quality only change their look.
  const [rigs] = useState(() => buildRigs(gl, files, theme, spec));
  useEffect(() => () => disposeRigs(rigs), [rigs]);

  useEffect(() => {
    const release = registerCanvas('archive', {
      gl,
      theme: () => lookRef.current.theme,
      quality: () => lookRef.current.level,
    });
    return () => release?.();
  }, [gl]);

  useEffect(() => {
    applyLook(rigs, gl, scene, theme, spec, files);
    controller.refreshTextures();
    precompile(gl, scene, camera);
    invalidate();
    // Labels drawn before the fonts arrived are painted once more.
    let alive = true;
    void ensurePageFonts(theme).then(() => {
      if (!alive) return;
      paintLabels(rigs, files, theme, 4);
      invalidate();
    });
    return () => {
      alive = false;
    };
  }, [rigs, gl, scene, camera, theme, spec, files, controller, invalidate]);

  // The pixel theme snaps vertices to the grid of the small picture.
  useEffect(() => {
    const dpr = gl.getPixelRatio();
    rigs.library.setRenderSize(size.width * dpr, size.height * dpr);
    invalidate();
  }, [rigs, gl, size, theme, level, invalidate]);

  useEffect(() => {
    const view: SceneView = {
      cabinet: rigs.cabinet,
      deskFolder: rigs.deskFolder,
      pages: rigs.pages,
      camera,
      invalidate: () => invalidate(),
      snapshot: () =>
        new Promise<void>((resolve) => {
          const timer = window.setTimeout(() => {
            pending.current = null;
            resolve();
          }, 250);
          pending.current = () => {
            window.clearTimeout(timer);
            resolve();
          };
          invalidate();
        }),
      size: () => ({ width: gl.domElement.clientWidth, height: gl.domElement.clientHeight }),
      setLabelGlow: (opacity) => setOpacity(rigs.library.get('labelGlow', lookRef.current.theme), opacity),
      setHighlight: (opacity) => setOpacity(rigs.library.get('highlight', lookRef.current.theme), opacity),
      hoverLift: () => HOVER_LIFT[lookRef.current.theme],
      debug:
        process.env.NODE_ENV === 'development'
          ? createArchiveDebug({
              gl,
              scene,
              camera,
              root: rigs.root,
              cabinet: rigs.cabinet,
              openDrawer: () => controller.ui.drawer,
            })
          : undefined,
    };
    controller.attach(view);
    return () => controller.attach(null);
  }, [controller, rigs, camera, gl, scene, invalidate]);

  useEffect(() => {
    controller.setReducedMotion(still || spec.reducedMotion);
  }, [controller, still, spec.reducedMotion]);

  // Watercolor lines wobble on twos: twelve frames a second also while nothing else moves.
  const profile = GFX_PROFILES[theme];
  useEffect(() => {
    if (!profile.onTwos || still) return;
    const timer = window.setInterval(() => invalidate(), 1000 / 12);
    return () => window.clearInterval(timer);
  }, [profile.onTwos, still, invalidate]);

  // The neon tube flickers every 20 to 60 seconds for 150 ms (realistic theme only).
  useEffect(() => {
    if (!profile.neonFlicker || still) return;
    const rng = createRng(1288);
    let timer = 0;
    const schedule = (): void => {
      timer = window.setTimeout(
        () => {
          rigs.office.setNeon(0.3);
          invalidate();
          timer = window.setTimeout(() => {
            rigs.office.setNeon(1);
            invalidate();
            schedule();
          }, 150);
        },
        (20 + rng.next() * 40) * 1000,
      );
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      rigs.office.setNeon(1);
    };
  }, [profile.neonFlicker, still, rigs, invalidate]);

  // (Opus 5.5) The CRT runs the screensaver of the theme at five pictures a second. Reduced
  // motion keeps the still frame of applyLook, and in the reading preset the screen is out
  // of view, so nothing is redrawn there.
  useEffect(() => {
    if (still || spec.reducedMotion || reading) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      rigs.crt.draw(STILL_MS + performance.now() - start);
      invalidate();
    }, 200);
    return () => window.clearInterval(timer);
  }, [rigs, theme, still, spec.reducedMotion, reading, invalidate]);

  // A drag of a page corner may end anywhere.
  useEffect(() => {
    const up = (): void => controller.pointerUp();
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [controller]);

  // (Opus 5.5) Frame meter of the auto quality; a theme switch or a camera flight pauses it.
  const [meterRig] = useState(() => new QualityMeter('archive', meter, level));
  useEffect(() => meterRig.update(meter, level), [meterRig, meter, level]);
  useEffect(() => {
    meterRig.attach(gl.domElement);
    return () => meterRig.attach(null);
  }, [meterRig, gl]);
  useEffect(() => meterRig.pause(performance.now()), [meterRig, theme]);
  useEffect(
    () =>
      controller.store.subscribe((ui, before) => {
        if (ui.phase !== before.phase) meterRig.pause(performance.now());
      }),
    [controller, meterRig],
  );

  const composer = hasPostChain(theme, spec);
  useFrame((state, delta) => {
    if (controller.frame(delta * 1000)) state.invalidate();
  }, -1);
  useFrame((state) => {
    if (meterRig.frame(performance.now())) state.invalidate();
  }, 3);
  // Without a post chain this callback draws the picture itself (a positive priority
  // switches the automatic render of R3F off, which the after-frame work below needs).
  useFrame((state) => {
    if (!composer) state.gl.render(state.scene, state.camera);
  }, 1);
  useFrame((state) => {
    frameDone('archive');
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
    const done = pending.current;
    if (done) {
      pending.current = null;
      onSnapshot(state.gl.domElement.toDataURL('image/jpeg', 0.82));
      done();
    }
  }, 2);

  const first = (event: ThreeEvent<MouseEvent>): Hit | null => {
    // (Opus 5.5) One pick rule for every pointer event (pick.ts); the handler sits on the
    // root, so it runs once per event.
    event.stopPropagation();
    return pickHit(event.intersections);
  };

  return (
    <>
      <primitive
        object={rigs.root}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => controller.pointerMove(first(event), event.ray)}
        onPointerDown={(event: ThreeEvent<PointerEvent>) => controller.pointerDown(first(event), event.ray)}
        onClick={(event: ThreeEvent<MouseEvent>) => controller.click(first(event))}
        onDoubleClick={(event: ThreeEvent<MouseEvent>) => controller.doubleClick(first(event))}
      />
      <OrbitControls
        enabled={orbit}
        target={CAMERA_OVERVIEW.target as [number, number, number]}
        enablePan={false}
        enableDamping={false}
        rotateSpeed={0.4}
        zoomSpeed={0.5}
        minDistance={ORBIT.minDistance}
        maxDistance={ORBIT.maxDistance}
        minAzimuthAngle={-ORBIT.azimuth}
        maxAzimuthAngle={ORBIT.azimuth}
        minPolarAngle={BASE_POLAR - ORBIT.polar}
        maxPolarAngle={BASE_POLAR + ORBIT.polar}
      />
      <PostChain
        key={`${theme}:${level}:${still ? 's' : 'm'}`}
        theme={theme}
        spec={spec}
        scene="archive"
        still={still}
      />
    </>
  );
}

/** Polar angle of the overview camera around its target. */
const BASE_POLAR = Math.atan2(
  Math.hypot(
    CAMERA_OVERVIEW.position[0] - CAMERA_OVERVIEW.target[0],
    CAMERA_OVERVIEW.position[2] - CAMERA_OVERVIEW.target[2],
  ),
  CAMERA_OVERVIEW.position[1] - CAMERA_OVERVIEW.target[1],
);

export default function ArchiveCanvas(props: ArchiveCanvasProps) {
  const { theme, level, visible, reading, onContext } = props;
  const spec = QUALITY_SPECS[level];
  const profile = GFX_PROFILES[theme];
  const [epoch, setEpoch] = useState(0);
  const debug = useMemo(() => debugMode(), []);
  // (Opus 5.5) Acceptance C3 wants the pages readable in every theme. At a third of the
  // resolution the pixel theme turns the print into noise, so the reading preset draws at
  // one canvas pixel per CSS pixel. The page keeps its pixel fonts and the palette.
  const pixelFactor =
    profile.pixelFactor === null ? null : reading ? 1 : profile.pixelFactor + spec.pixelFactorExtra;
  const dpr =
    pixelFactor !== null
      ? 1 / pixelFactor
      : Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio, spec.dprMax);
  return (
    <Canvas
      key={epoch}
      frameloop={visible ? 'demand' : 'never'}
      dpr={dpr}
      shadows={false}
      gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: debug }}
      camera={{ fov: FOV, near: 0.1, far: 30, position: [...CAMERA_OVERVIEW.position] }}
      style={{ imageRendering: profile.pixelFactor !== null ? 'pixelated' : 'auto' }}
      onCreated={({ gl }) => watchContext(gl, onContext, () => setEpoch((value) => value + 1))}
    >
      <Stage {...props} spec={spec} />
    </Canvas>
  );
}
