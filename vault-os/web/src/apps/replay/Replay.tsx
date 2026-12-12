'use client';

// REPLAY.exe (PLAN 9.13 and 11): the window around the 3D crime-scene replay. Toolbar,
// viewport with the camera overlays, side panel, timeline, transport and status bar live
// here; the scene itself is in `replay3d/`. (Opus 5.5)
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { play } from '@/audio/engine';
import { CASE_IDS } from '@/config/brand';
import { useQuery } from '@/data';
import type { ReplayCameraName, ReplayData } from '@/data/types';
import { de } from '@/i18n/de';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { showPanel } from '@/os/dialogs';
import { openReplay } from '@/os/entries';
import { useOsStore } from '@/os/store';
import { clockText } from '@/replay3d/choreo/time';
import { resolveWindow } from '@/replay3d/choreo/window';
import { CAMERAS, CUT_RANGE, LAYER_KEYS, type LayerKey, ReplayEngine } from '@/replay3d/engine';
import { Fallback2D } from '@/replay3d/fallback2d/Fallback2D';
import { Minimap } from '@/replay3d/hud/Minimap';
import { Hud } from '@/replay3d/hud/Hud';
import h from '@/replay3d/hud/hud.module.css';
import { SidePanel } from '@/replay3d/panels/SidePanel';
import { buildFraction, WorldPanel } from '@/replay3d/panels/WorldPanel';
import { importantColumns } from '@/replay3d/world/important';
import { DEMO_SCENE } from '@/replay3d/world/loadScene';
import { useSceneBuild } from '@/replay3d/world/useSceneBuild';
import type { Selection } from '@/replay3d/world/vaultscene';
import { Timeline } from '@/replay3d/timeline/Timeline';
import { Transport } from '@/replay3d/timeline/Transport';
import { QUALITY_LEVELS, type Quality, usePrefsStore } from '@/state/prefs';
import { detectCapabilities } from '@/theme/gfx/capabilities';
import { capLevel, type MeterMode, useSessionCap } from '@/theme/gfx/autoQuality';
import { levelFromQuery, resolveQuality } from '@/theme/gfx/quality';
import { debugMode } from '@/theme/gfx/registry';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, cx, Icon, MenuBar, ProgressBar, Slider } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './replay.module.css';

const t = de.replay;
const ReplayCanvas = dynamic(() => import('@/replay3d/ReplayCanvas'), { ssr: false });

const LOADING_MS = 1400;
const MAX_RESTORES = 3;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

const cameraOf = (value: string | undefined): ReplayCameraName | undefined => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? CAMERAS[n - 1] : undefined;
};

declare global {
  interface Window {
    __replay?: {
      seek: (ms: number) => void;
      setCamera: (name: ReplayCameraName, options?: Parameters<ReplayEngine['setCamera']>[1]) => void;
      getState: () => Record<string, unknown>;
      play: () => void;
      pause: () => void;
      setLayer: (key: LayerKey, on: boolean) => void;
      frames: () => number;
      engine: ReplayEngine;
      /** (Opus 5.5) Part C: state of the scene build and a new build with a selection. */
      world: () => Record<string, unknown>;
      buildWorld: (selection: Selection) => void;
    };
  }
}

/** Loading card with the three stations (PLAN 11.9). */
function LoadingCard({ progress }: { progress: number }) {
  const station = Math.min(2, Math.floor(progress * 3));
  return (
    <div className={s.card} role="status" aria-live="polite" data-state="loading">
      <strong className={s.cardTitle}>{t.states.loadingTitle}</strong>
      <ol className={s.stations}>
        {t.states.stations.map((text, i) => (
          <li key={text} data-done={i < station} data-active={i === station}>
            {text}
          </li>
        ))}
      </ol>
      <ProgressBar value={Math.round(progress * 100)} label={t.states.loadingTitle} width={300} />
    </div>
  );
}

function EmptyCard({ onClose }: { onClose: () => void }) {
  return (
    <div className={s.card} data-state="empty">
      <Icon name="replay" size={48} />
      <strong className={s.cardTitle}>{t.states.emptyTitle}</strong>
      <p>{t.states.emptyText('00:30:00', '00:38:45')}</p>
      <div className={s.cardButtons}>
        <Button isDefault onClick={() => void openReplay({ caseId: CASE_IDS.item })}>
          {t.states.openFull}
        </Button>
        <Button onClick={onClose}>{t.states.close}</Button>
      </div>
    </div>
  );
}

function ErrorCard({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  return (
    <div className={s.card} data-state="error" role="alert">
      <Icon name="error" size={48} />
      <strong className={s.cardTitle}>{t.states.errorTitle}</strong>
      <code className={s.code}>{t.states.errorCode}</code>
      <details className={s.details}>
        <summary>{t.states.errorDetails}</summary>
        <pre>{t.states.errorMock}</pre>
      </details>
      <div className={s.cardButtons}>
        <Button isDefault onClick={onRetry}>
          {t.states.retry}
        </Button>
        <Button onClick={onClose}>{t.states.close}</Button>
      </div>
    </div>
  );
}

interface ViewProps {
  engine: ReplayEngine;
  windowId: string;
  level: 'off' | 'high' | 'medium' | 'low';
  meter: MeterMode;
  fallback: boolean;
  onContextFail: () => void;
}

/** The viewport: canvas, labels, camera overlays and the cross-fade. */
function Viewport({ engine, windowId, level, meter, fallback, onContextFail }: ViewProps) {
  const theme = useTheme();
  const still = usePrefsStore((prefs) => prefs.motionReduced);
  const minimized = useOsStore((os) => os.windows.find((win) => win.id === windowId)?.minimized ?? false);
  const active = useOsStore((os) => os.activeId === windowId);
  const [hidden, setHidden] = useState(false);
  const [lost, setLost] = useState(false);
  const [fade, setFade] = useState<{ url: string; ms: number; id: number } | null>(null);
  const [ready, setReady] = useState(false);
  const labels = useRef<HTMLDivElement>(null);
  const failures = useRef(0);

  // Minimized window or hidden tab: playback pauses and nothing is drawn (PLAN 11.9).
  useEffect(() => {
    const update = (): void => setHidden(document.visibilityState === 'hidden');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const visible = !minimized && !hidden;
  useEffect(() => {
    if (!visible) engine.pause();
  }, [visible, engine]);

  const onContext = useCallback(
    (isLost: boolean) => {
      setLost(isLost);
      if (isLost) {
        failures.current += 1;
        if (failures.current >= MAX_RESTORES) onContextFail();
      }
    },
    [onContextFail],
  );

  if (fallback || level === 'off') return <Fallback2D engine={engine} />;
  return (
    <div className={s.canvasWrap} data-scene-ready={ready || undefined}>
      <ReplayCanvas
        engine={engine}
        theme={theme}
        level={level}
        still={still}
        visible={visible}
        active={active}
        meter={meter}
        labels={labels}
        onReady={() => setReady(true)}
        onSnapshot={(url, ms) => setFade((before) => ({ url, ms, id: (before?.id ?? 0) + 1 }))}
        onContext={onContext}
      />
      {fade && (
        // eslint-disable-next-line @next/next/no-img-element -- a frame of the canvas, not a file
        <img
          key={fade.id}
          className={s.fade}
          src={fade.url}
          alt=""
          aria-hidden="true"
          style={{ animationDuration: `${fade.ms}ms` }}
          onAnimationEnd={() => setFade(null)}
        />
      )}
      <div ref={labels} className={h.labels} />
      <Hud engine={engine} still={still} />
      <Minimap engine={engine} />
      {lost && <p className={s.restoring}>{t.states.restoring}</p>}
    </div>
  );
}

function Toolbar({
  engine,
  disabled3d,
  quality,
  setQuality,
}: {
  engine: ReplayEngine;
  disabled3d: boolean;
  quality: Quality;
  setQuality: (value: Quality) => void;
}) {
  const frame = useFrame();
  const camera = useStore(engine.store, (ui) => ui.camera);
  const xray = useStore(engine.store, (ui) => ui.xray);
  const cutY = useStore(engine.store, (ui) => ui.cutY);
  const auto = useStore(engine.store, (ui) => ui.auto);
  const layers = useStore(engine.store, (ui) => ui.layers);
  const hud = useStore(engine.store, (ui) => ui.hud);
  const minimap = useStore(engine.store, (ui) => ui.minimap);
  const keys = (): void =>
    void showPanel({
      title: t.keys.title,
      render: () => (
        <table className={s.keys}>
          <tbody>
            {t.keys.rows.map(([key, text]) => (
              <tr key={key}>
                <th scope="row">
                  <kbd>{key}</kbd>
                </th>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    });
  return (
    <div className={s.toolbar} role="toolbar" aria-label={t.toolbar.cameras}>
      {CAMERAS.map((name, i) => (
        <Button
          key={name}
          size="small"
          pressed={camera === name}
          disabled={disabled3d}
          title={t.cameraTitles[name]}
          data-camera={name}
          onClick={() => engine.setCamera(name)}
        >
          {`${i + 1} ${t.cameras[name]}`}
        </Button>
      ))}
      <span className={s.sep} />
      <Button
        size="small"
        pressed={xray}
        disabled={disabled3d}
        title={t.toolbar.xrayTitle}
        data-xray
        onClick={() => engine.toggleXray()}
      >
        {t.toolbar.xray}
      </Button>
      <label className={s.cut}>
        <span>{t.toolbar.cut}</span>
        <Slider
          aria-label={t.toolbar.cut}
          min={engine.cutRange.min}
          max={engine.cutRange.max}
          value={cutY}
          width={90}
          disabled={disabled3d || !xray}
          onChange={(value) => engine.setCut(value)}
        />
        <span className={s.cutValue}>{cutY}</span>
      </label>
      <Button
        size="small"
        pressed={auto}
        disabled={disabled3d}
        title={t.toolbar.autoTitle}
        onClick={() => engine.toggleAuto()}
      >
        {t.toolbar.auto}
      </Button>
      <span className={s.sep} />
      <MenuBar
        menus={[
          {
            id: 'layers',
            label: t.toolbar.layers,
            items: [
              ...LAYER_KEYS.map((key) => ({
                id: key,
                label: t.layers[key],
                shortcut: key,
                checked: layers[key],
                onSelect: () => engine.toggleLayer(key),
              })),
              { id: 'sep', separator: true },
              {
                id: 'hud',
                label: t.toolbar.hud,
                shortcut: 'Umschalt+H',
                checked: hud,
                onSelect: () => engine.toggleHud(),
              },
              {
                id: 'minimap',
                label: de.minimap.label,
                shortcut: 'K',
                checked: minimap,
                disabled: disabled3d,
                onSelect: () => engine.toggleMinimap(),
              },
            ],
          },
          {
            id: 'quality',
            label: t.toolbar.quality,
            items: QUALITY_LEVELS.map((value) => ({
              id: value,
              label: t.quality[value],
              checked: quality === value,
              disabled: disabled3d,
              onSelect: () => setQuality(value),
            })),
          },
          {
            id: 'help',
            label: t.toolbar.help,
            items: [{ id: 'keys', label: t.toolbar.keys, onSelect: keys }],
          },
        ]}
      />
      <span className={s.grow} />
      <Button size="small" pressed={frame.maximized} title={t.toolbar.fullscreen} onClick={frame.onMaximize}>
        {t.toolbar.fullscreen}
      </Button>
    </div>
  );
}

export default function Replay({ windowId, params }: AppWindowProps) {
  const frame = useFrame();
  const theme = useTheme();
  const forced = useOsStore((os) => os.forcedState);
  const prefQuality = usePrefsStore((prefs) => prefs.quality);
  const still = usePrefsStore((prefs) => prefs.motionReduced);
  // The level holds per window for the whole session (PLAN 12.8).
  const [quality, setQuality] = useState<Quality>(prefQuality);
  const [fallback, setFallback] = useState(false);
  const [panelOverlay, setPanelOverlay] = useState(false);
  const forcedLevel = useMemo(() => levelFromQuery(window.location.search), []);
  const resolved = useMemo(
    () => resolveQuality(quality, detectCapabilities(), forcedLevel),
    [quality, forcedLevel],
  );
  // (Opus 5.5) Auto quality (PLAN 12.8): the loading test may switch 3D off, "Auto" may lower
  // the level; both hold for the session. `?quality=` turns both off.
  const cap = useSessionCap('replay');
  const level = forcedLevel
    ? resolved.level
    : capLevel(resolved.level, resolved.auto || cap === 'off' ? cap : null);
  const meter = useMemo<MeterMode>(
    () => ({ auto: resolved.auto && !forcedLevel, loadTest: !forcedLevel }),
    [resolved.auto, forcedLevel],
  );
  const caseId = params.caseId ?? CASE_IDS.item;
  const replay = useQuery(`replay:${caseId}`, (provider) => provider.getReplay(caseId));
  const data: ReplayData | null = replay.data;
  const direct = Boolean(params.caseId) && params.from === undefined && params.at === undefined;
  const [loading, setLoading] = useState({ key: '', f: 0 });
  const rootRef = useRef<HTMLDivElement>(null);

  // The loading card runs through its three stations in about 1.4 s.
  const loadKey = `${caseId}|${params.from ?? ''}|${params.to ?? ''}|${params.at ?? ''}`;
  useEffect(() => {
    if (direct) return;
    const start = performance.now();
    let raf = 0;
    const tick = (): void => {
      const f = Math.min(1, (performance.now() - start) / LOADING_MS);
      setLoading({ key: loadKey, f });
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loadKey, direct]);
  const progress = direct ? 1 : loading.key === loadKey ? loading.f : 0;

  const window0 = useMemo(
    () => (data ? resolveWindow(data, { from: params.from, to: params.to, at: params.at }) : null),
    [data, params.from, params.to, params.at],
  );
  const auto = params.autoDirector !== '0';
  // (Opus 5.5) Part C: the world comes from the scene file of the case (vaultscene), built in a
  // worker; on opening with the important chunks, in the WELT area with another selection.
  const important = useMemo(
    () => (data && window0 && !window0.empty ? importantColumns(data, window0) : null),
    [data, window0],
  );
  const { build, rebuild } = useSceneBuild(
    data && window0 && !window0.empty ? (params.scene ?? DEMO_SCENE) : null,
    important,
  );
  const generation = build?.generation ?? 0;
  // The engine lives as long as the case and its world; new parameters only move the window.
  // A new world (new generation) keeps the playhead, the camera, the director and the open tab
  // of the one before. Held in state and replaced while rendering, so the old engine is at hand.
  const [held, setHeld] = useState<{
    data: ReplayData | null;
    generation: number;
    engine: ReplayEngine | null;
  }>({
    data: null,
    generation: 0,
    engine: null,
  });
  const wanted = Boolean(data && window0 && !window0.empty && build && generation > 0);
  if (wanted ? held.data !== data || held.generation !== generation : held.engine !== null) {
    let next: ReplayEngine | null = null;
    if (wanted && data && window0 && build) {
      const before = held.data === data ? (held.engine?.ui ?? null) : null;
      next = new ReplayEngine(data, before ? { ...window0, at: before.t } : window0, {
        camera: before ? before.camera : cameraOf(params.camera),
        auto: before ? before.auto : auto,
        still,
        play,
        built: build.built ?? undefined,
      });
      if (before) next.setTab(before.tab);
    }
    setHeld({ data: wanted ? data : null, generation: wanted ? generation : 0, engine: next });
  }
  const engine = held.engine;
  useEffect(() => () => engine?.dispose(), [engine]);
  const applied = useRef<string>('');
  useEffect(() => {
    if (!engine || !window0 || window0.empty) return;
    const key = `${loadKey}|${params.camera ?? ''}|${params.autoDirector ?? ''}`;
    if (!applied.current) {
      applied.current = key;
      return;
    }
    if (applied.current === key) return;
    applied.current = key;
    engine.setWindow(window0, { camera: cameraOf(params.camera), auto });
  }, [engine, window0, loadKey, params.camera, params.autoDirector, auto]);
  useEffect(() => {
    engine?.setQuality(level);
  }, [engine, level]);

  const buildRef = useRef(build);
  const rebuildRef = useRef(rebuild);
  useEffect(() => {
    buildRef.current = build;
    rebuildRef.current = rebuild;
  });

  // Test handle (only with ?debug).
  useEffect(() => {
    if (!engine || !debugMode()) return;
    window.__replay = {
      seek: (ms) => engine.seek(ms),
      setCamera: (name, options) => engine.setCamera(name, { instant: true, ...options }),
      getState: () => engine.getState(),
      play: () => engine.play(),
      pause: () => engine.pause(),
      setLayer: (key, on) => {
        if (engine.ui.layers[key] !== on) engine.toggleLayer(key);
      },
      frames: () => engine.frames,
      engine,
      world: () => ({
        status: buildRef.current?.status ?? null,
        generation: buildRef.current?.generation ?? 0,
        selection: buildRef.current?.selection ?? null,
        info: buildRef.current?.info ?? null,
        error: buildRef.current?.error ?? null,
        report: engine.report,
        bounds: engine.world.bounds,
      }),
      buildWorld: (selection) => rebuildRef.current(selection),
    };
    return () => {
      if (window.__replay?.engine === engine) delete window.__replay;
    };
  }, [engine]);

  const ui = useStore(engine?.store ?? fallbackStore, (state) => state);

  const toggleFullscreen = frame.onMaximize;
  const onKeyDown = (event: KeyboardEvent): void => {
    if (
      !engine ||
      event.defaultPrevented ||
      isTyping(event.target) ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const capture = engine.ui.capture;
    if (capture && ['w', 'a', 's', 'd', 'e', 'q'].includes(lower)) {
      event.preventDefault();
      engine.keys.add(lower);
      engine.poke();
      return;
    }
    if (key === 'Shift') {
      engine.keys.add('shift');
      return;
    }
    const three = !fallback && level !== 'off';
    const handled = (): void => event.preventDefault();
    switch (key) {
      case ' ':
        handled();
        engine.toggle();
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
        handled();
        engine.step((key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 10_000 : 1000));
        return;
      case ',':
      case '.':
        handled();
        engine.step(key === ',' ? -50 : 50);
        return;
      case '[':
      case ']':
        handled();
        engine.jumpEvent(key === '[' ? -1 : 1);
        return;
      case 'Home':
        handled();
        engine.seek(engine.ui.from);
        return;
      case 'End':
        handled();
        engine.seek(engine.ui.to);
        return;
      case 'Tab':
        handled();
        if (three) engine.nextTarget();
        return;
      case 'Escape':
        if (capture) return;
        if (frame.maximized) {
          handled();
          toggleFullscreen();
        } else if (engine.ui.loop) {
          handled();
          engine.setLoop(null);
          engine.notice(t.notices.loopCleared);
        }
        return;
      default:
        break;
    }
    if (/^[1-5]$/.test(key)) {
      handled();
      if (three) engine.setCamera(CAMERAS[Number(key) - 1] as ReplayCameraName);
      return;
    }
    if (lower === 'f') {
      handled();
      toggleFullscreen();
      return;
    }
    if (lower === 'p' && frame.maximized) {
      handled();
      setPanelOverlay((on) => !on);
      return;
    }
    if (key === 'H') {
      handled();
      engine.toggleHud();
      return;
    }
    if (capture) return;
    if (lower === 'x' && three) {
      handled();
      engine.toggleXray();
      return;
    }
    if (lower === 'm' && three) {
      handled();
      engine.addMarker();
      return;
    }
    if (lower === 'b') {
      handled();
      engine.toggleNight();
      return;
    }
    if (lower === 'd' && three) {
      handled();
      engine.toggleAuto();
      return;
    }
    // (Opus 5.5) Mini map (P2); the 2D fallback already is a map.
    if (lower === 'k' && three) {
      handled();
      engine.toggleMinimap();
      return;
    }
    const layer = key.toUpperCase() as LayerKey;
    if (!event.shiftKey && (LAYER_KEYS as readonly string[]).includes(layer) && key === key.toLowerCase()) {
      handled();
      engine.toggleLayer(layer);
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    if (!engine) return;
    const lower = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (lower === 'Shift') engine.keys.delete('shift');
    else engine.keys.delete(lower);
  };
  const keyRef = useRef({ onKeyDown, onKeyUp });
  useEffect(() => {
    keyRef.current = { onKeyDown, onKeyUp };
  });
  useEffect(() => {
    const host = rootRef.current?.closest('[data-window]');
    if (!host) return;
    const down = (event: Event): void => keyRef.current.onKeyDown(event as KeyboardEvent);
    const up = (event: Event): void => keyRef.current.onKeyUp(event as KeyboardEvent);
    host.addEventListener('keydown', down);
    host.addEventListener('keyup', up);
    return () => {
      host.removeEventListener('keydown', down);
      host.removeEventListener('keyup', up);
    };
  }, [engine]);

  const state: 'loading' | 'empty' | 'error' | 'ready' =
    forced === 'loading' || forced === 'empty' || forced === 'error'
      ? forced
      : replay.state === 'error'
        ? 'error'
        : !data
          ? 'loading'
          : window0?.empty
            ? 'empty'
            : progress < 1 || !engine
              ? 'loading'
              : 'ready';
  const disabled3d = fallback || level === 'off' || state !== 'ready';
  const qualityName = t.quality[level];
  const title =
    data && window0
      ? t.title(data.caseId, clockText(window0.from, false), clockText(window0.to, false))
      : t.titleLoading(caseId);
  const live = useStore(engine?.live ?? fallbackLive, (value) => value);
  const status = [
    t.status.camera(t.cameras[ui.camera]),
    t.status.quality(resolved.auto ? `${t.quality.auto} (${qualityName})` : qualityName),
    ...(debugMode() ? [t.status.fps(live.fps)] : []),
    t.status.cursor(live.cursor ? live.cursor.join(' / ') : t.status.none),
  ];
  const showPanelColumn = !frame.maximized;
  const worldPanel = <WorldPanel build={build} important={important ?? NO_COLUMNS} onBuild={rebuild} />;

  return (
    <AppFrame
      title={title}
      scroll={false}
      ownStates
      state="ready"
      toolbar={
        engine ? (
          <Toolbar engine={engine} disabled3d={disabled3d} quality={quality} setQuality={setQuality} />
        ) : undefined
      }
      status={status}
    >
      <div
        ref={rootRef}
        className={s.root}
        tabIndex={-1}
        data-replay-state={state}
        data-replay-level={level}
        data-replay-fallback={fallback || level === 'off' || undefined}
        onPointerDown={(event) => {
          if (
            !(event.target instanceof HTMLElement) ||
            !event.target.closest('button, input, select, [tabindex="0"]')
          )
            rootRef.current?.focus({ preventScroll: true });
        }}
      >
        <div className={s.main}>
          <div className={s.viewport}>
            {state === 'ready' && engine ? (
              <Viewport
                // (Opus 5.5) Part C: a new world is a new engine; the canvas starts over with it.
                key={generation}
                engine={engine}
                windowId={windowId}
                level={level}
                meter={meter}
                fallback={fallback}
                onContextFail={() => setFallback(true)}
              />
            ) : null}
            {state === 'loading' && (
              <LoadingCard
                progress={
                  forced === 'loading'
                    ? 0.55
                    : Math.min(progress, engine ? 1 : Math.min(0.99, buildFraction(build?.progress ?? null)))
                }
              />
            )}
            {state === 'empty' && <EmptyCard onClose={frame.onClose} />}
            {state === 'error' && <ErrorCard onRetry={replay.reload} onClose={frame.onClose} />}
            {frame.maximized && panelOverlay && engine && state === 'ready' && (
              <aside className={s.panelOverlay}>
                <SidePanel
                  engine={engine}
                  theme={theme}
                  onFullCase={() => fullCase(engine, data)}
                  world={worldPanel}
                />
              </aside>
            )}
          </div>
          {showPanelColumn && (
            <aside className={s.panel} data-replay-panel>
              {engine && state === 'ready' ? (
                <SidePanel
                  engine={engine}
                  theme={theme}
                  onFullCase={() => fullCase(engine, data)}
                  world={worldPanel}
                />
              ) : (
                <div className={s.skeleton} aria-hidden="true" />
              )}
            </aside>
          )}
        </div>
        {engine && state === 'ready' ? (
          <Timeline engine={engine} theme={theme} />
        ) : (
          <div className={cx(s.skeleton, s.timelineSkeleton)} aria-hidden="true" />
        )}
        {engine && state === 'ready' ? (
          <Transport engine={engine} disabled={false} />
        ) : (
          <div className={s.transportOff} aria-hidden="true" />
        )}
      </div>
    </AppFrame>
  );
}

/** "Gesamten Fall zeigen": the whole data window of the case. */
function fullCase(engine: ReplayEngine, data: ReplayData | null): void {
  if (!data) return;
  engine.setWindow(
    {
      from: data.dataFrom,
      to: data.dataTo,
      at: engine.ui.t,
      empty: false,
      requested: [data.dataFrom, data.dataTo],
    },
    { auto: engine.ui.auto },
  );
}

const NO_COLUMNS: [number, number][] = [];

const fallbackStore = {
  getState: () => EMPTY_UI,
  getInitialState: () => EMPTY_UI,
  subscribe: () => () => undefined,
  setState: () => undefined,
};

const EMPTY_LIVE = {
  camera: { position: [0, 0, 0] as [number, number, number], yaw: 0, pitch: 0 },
  target: null,
  lost: false,
  fps: 0,
  cursor: null,
};
const fallbackLive = {
  getState: () => EMPTY_LIVE,
  getInitialState: () => EMPTY_LIVE,
  subscribe: () => () => undefined,
  setState: () => undefined,
};

const EMPTY_UI = {
  t: 0,
  from: 0,
  to: 0,
  playing: false,
  speed: 1,
  slowmo: false,
  ended: false,
  loop: null,
  loopOn: false,
  camera: 'marker' as ReplayCameraName,
  target: '',
  xray: false,
  cutY: CUT_RANGE.max,
  auto: false,
  night: false,
  hud: true,
  layers: { N: true, T: true, C: true, V: true, E: true, I: true, R: false, S: false, G: false, H: false },
  markers: [],
  hidden: [],
  tab: 'events' as const,
  filter: 'all' as const,
  radarRef: 'now' as const,
  notice: null,
  capture: false,
  freeSpeed: 8,
  cut: 0,
};
