'use client';

// (Opus 5.6) Nether and End in KARTE.exe. The case only happens in the overworld, so these maps
// show the terrain, the way in and who is there; there are no tracks and no timeline.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from 'react';
import type { MapData } from '@/data/types';
import { de } from '@/i18n/de';
import { downloadBlob } from '@/lib/download';
import { biomeColor, biomeIn, type Biome } from '@/lib/terrain';
import { useOnline, useRoster } from '@/state/roster';
import { serverIsUp, useServerStore } from '@/state/server';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, GroupBox } from '@/ui';
import {
  clampView,
  drawMap,
  fitView,
  LAYER_IDS,
  MAX_ZOOM,
  MIN_ZOOM,
  readColors,
  toWorld,
  type LayerId,
  type MapView,
} from './draw';
import s from './map.module.css';

const t = de.map;
type OtherName = 'world_nether' | 'world_the_end';

const DATA: Record<OtherName, MapData> = {
  world_nether: worldData('world_nether', 160, [17, 64, -5]),
  world_the_end: worldData('world_the_end', 170, [0, 64, 0]),
};
function worldData(id: OtherName, half: number, portal: MapData['places'][number]['position']): MapData {
  return {
    bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half },
    places: [{ id: 'portal', name: t.portal[id], position: portal, underground: false, description: '' }],
    tracks: [],
    markers: [],
    from: 0,
    to: 0,
  };
}
const BIOMES: Record<OtherName, Biome[]> = {
  world_nether: ['wastes', 'crimson', 'warped', 'soul', 'basalt', 'lava'],
  world_the_end: ['endstone', 'pillar', 'void'],
};
const LAYERS = Object.fromEntries(LAYER_IDS.map((id) => [id, id === 'live' || id === 'labels'])) as Record<
  LayerId,
  boolean
>;

export function OtherWorld({ world }: { world: OtherName }) {
  const theme = useTheme();
  const players = useRoster();
  const online = useOnline();
  const up = useServerStore((state) => serverIsUp(state.status));
  const data = DATA[world];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; view: MapView } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<MapView | null>(null);
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);

  const whole = fitView(data.bounds, size.w || 1, size.h || 1, 0);
  const shown = view ?? whole;
  const live = up ? (online.data?.players.filter((row) => row.world === world) ?? []) : null;
  const byId = useMemo(() => new Map((players.data ?? []).map((p) => [p.uuid, p])), [players.data]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const observer = new ResizeObserver(() =>
      setSize({ w: Math.floor(wrap.clientWidth), h: Math.floor(wrap.clientHeight) }),
    );
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !size.w || !size.h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== size.w * dpr || canvas.height !== size.h * dpr) {
      canvas.width = size.w * dpr;
      canvas.height = size.h * dpr;
    }
    const css = getComputedStyle(canvas);
    drawMap(ctx, {
      theme,
      world,
      data,
      view: shown,
      width: size.w,
      height: size.h,
      dpr,
      layers: LAYERS,
      level: 'surface',
      players: byId,
      shownTracks: new Set(),
      time: 0,
      live,
      selectedMarker: null,
      point: null,
      pick: null,
      colors: readColors(canvas),
      fontFamily: css.fontFamily,
      fontSize: Math.max(theme === 'pixel' ? 14 : 12, Math.round(parseFloat(css.fontSize) || 12)),
      plans: t.plans,
      radiusLabel: t.radiusLabel,
      north: t.north,
    });
  });

  const change = (next: MapView): void => setView(clampView(next, data));
  const zoomBy = (factor: number, sx = size.w / 2, sy = size.h / 2): void => {
    const [wx, wz] = toWorld(shown, size.w, size.h, sx, sy);
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, shown.zoom * factor));
    change({ zoom, cx: wx - (sx - size.w / 2) / zoom, cz: wz - (sy - size.h / 2) / zoom });
  };
  const local = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? [event.clientX - rect.left, event.clientY - rect.top] : [0, 0];
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return;
    const [x, y] = local(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x, y, view: shown };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const [sx, sy] = local(event);
    const [x, z] = toWorld(shown, size.w, size.h, sx, sy).map(Math.floor) as [number, number];
    const { minX, maxX, minZ, maxZ } = data.bounds;
    setHover(x >= minX && x < maxX && z >= minZ && z < maxZ ? { x, z } : null);
    const drag = dragRef.current;
    if (!drag) return;
    change({
      zoom: drag.view.zoom,
      cx: drag.view.cx - (sx - drag.x) / drag.view.zoom,
      cz: drag.view.cz - (sy - drag.y) / drag.view.zoom,
    });
  };
  const onWheel = (event: WheelEvent<HTMLCanvasElement>): void => {
    zoomBy(event.deltaY < 0 ? 1.25 : 0.8, ...local(event));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>): void => {
    const step = 48 / shown.zoom;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) change({ ...shown, cx: shown.cx + move[0], cz: shown.cz + move[1] });
    else if (event.key === '+' || event.key === '=') zoomBy(1.25);
    else if (event.key === '-') zoomBy(0.8);
    else return;
    event.preventDefault();
  };

  return (
    <div className={s.layout} data-map-world={world}>
      <div className={s.center}>
        <div className={s.tools}>
          <Button size="small" onClick={() => setView(null)}>
            {t.whole}
          </Button>
          <Button
            size="small"
            onClick={() => zoomBy(1.25)}
            disabled={shown.zoom >= MAX_ZOOM}
            aria-label={t.zoomIn}
          >
            +
          </Button>
          <Button
            size="small"
            onClick={() => zoomBy(0.8)}
            disabled={shown.zoom <= MIN_ZOOM}
            aria-label={t.zoomOut}
          >
            −
          </Button>
          <span className={s.grow} />
          <Button
            size="small"
            onClick={() => canvasRef.current?.toBlob((blob) => blob && downloadBlob(t.fileName(world), blob))}
          >
            {t.save}
          </Button>
        </div>
        <div className={s.canvasWrap} ref={wrapRef}>
          <canvas
            ref={canvasRef}
            className={s.canvas}
            style={{ width: size.w, height: size.h }}
            tabIndex={0}
            role="img"
            aria-label={t.aria(t.worlds[world])}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => (dragRef.current = null)}
            onPointerLeave={() => setHover(null)}
            onWheel={onWheel}
            onKeyDown={onKeyDown}
          />
          {!up || online.data ? (
            <span className={s.liveChip}>
              <Badge tone={live ? 'ok' : 'danger'}>{live ? t.liveCount(live.length) : t.serverOffline}</Badge>
            </span>
          ) : null}
        </div>
        <div className={s.status}>
          {hover
            ? t.status(
                hover.x,
                hover.z,
                Math.floor(hover.x / 16),
                Math.floor(hover.z / 16),
                t.biomes[biomeIn(world, hover.x, hover.z)],
              )
            : t.statusIdle}
        </div>
      </div>
      <div className={s.side}>
        <GroupBox title={t.legend}>
          <div className={s.stack}>
            {BIOMES[world].map((biome) => (
              <span key={biome} className={s.legendRow}>
                <span
                  className={s.legendColor}
                  style={{ background: biomeColor(theme, biome) }}
                  aria-hidden
                />
                {t.biomes[biome]}
              </span>
            ))}
          </div>
        </GroupBox>
        <p className={s.hint}>{t.noEvents}</p>
      </div>
    </div>
  );
}
