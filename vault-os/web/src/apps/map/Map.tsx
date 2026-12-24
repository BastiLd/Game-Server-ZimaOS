'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from 'react';
import { REPLAY_WINDOW } from '@/config/brand';
import { useQuery } from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock } from '@/data/time';
import type { MapData } from '@/data/types';
import { de } from '@/i18n/de';
import { downloadBlob } from '@/lib/download';
import { biomeAt } from '@/lib/terrain';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { openCase, openReplay } from '@/os/entries';
import { finishPick, useMapPickStore, type PickResult } from '@/state/mapPick';
import { reducedMotion } from '@/state/prefs';
import { useOnline, useRoster } from '@/state/roster';
import { serverIsUp, useServerStore } from '@/state/server';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Checkbox, GroupBox, Radio, Select, Slider, Tabs } from '@/ui';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import {
  LAYER_IDS,
  MAX_ZOOM,
  MIN_ZOOM,
  caseBox,
  clampView,
  drawMap,
  fitView,
  markerSpots,
  readColors,
  toWorld,
  type LayerId,
  type Level,
  type MapView,
} from './draw';
import s from './map.module.css';
import { OtherWorld } from './OtherWorld';

const t = de.map;
const LEVELS: readonly Level[] = ['surface', 'tunnel', 'niche'];
const SPEEDS = [1, 2, 4] as const;
const DEFAULT_LAYERS: Record<LayerId, boolean> = {
  live: true,
  tracks: true,
  events: true,
  containers: true,
  trap: true,
  lockdown: true,
  radius: false,
  chunks: false,
  grid: true,
  labels: true,
};
const fmtZoom = (zoom: number): string => (zoom >= 2 ? zoom.toFixed(1) : zoom.toFixed(2)).replace('.', ',');

interface Drag {
  x: number;
  y: number;
  view: MapView;
  moved: boolean;
  region: boolean;
  world: [number, number];
}

function WorldMap({ data, params }: { data: MapData; params: AppWindowProps['params'] }) {
  const theme = useTheme();
  const frame = useFrame();
  const players = useRoster();
  const online = useOnline();
  const serverUp = useServerStore((state) => serverIsUp(state.status));
  const request = useMapPickStore((state) => state.request);
  const pickKind =
    (params.pick === 'region' || params.pick === 'block') && request && String(request.token) === params.token
      ? params.pick
      : null;

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<MapView | null>(null);
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [level, setLevel] = useState<Level>('surface');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [point, setPoint] = useState<{ x: number; z: number } | null>(
    params.x !== undefined && params.z !== undefined ? { x: Number(params.x), z: Number(params.z) } : null,
  );
  const [pick, setPick] = useState<PickResult | null>(null);
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);
  const [time, setTime] = useState(data.from + 5 * 60 * 1000);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  const playerMap = useMemo(() => new Map((players.data ?? []).map((p) => [p.uuid, p])), [players.data]);
  const shownTracks = useMemo(
    () => new Set(data.tracks.map((track) => track.playerUuid).filter((uuid) => !hidden.has(uuid))),
    [data.tracks, hidden],
  );
  const buildings = useMemo(
    () =>
      data.places.flatMap((place) =>
        place.box && !place.underground
          ? [
              {
                minX: place.box.min[0],
                maxX: place.box.max[0],
                minZ: place.box.min[2],
                maxZ: place.box.max[2],
              },
            ]
          : [],
      ),
    [data.places],
  );

  // The first view: the place a caller asked for, otherwise the way of the case.
  const shown: MapView = useMemo(() => {
    if (view) return view;
    if (!size.w) return { cx: 136, cz: -30, zoom: 4 };
    if (params.x !== undefined && params.z !== undefined)
      return clampView({ cx: Number(params.x), cz: Number(params.z), zoom: 3 }, data);
    if (params.pick) return fitView({ minX: 104, maxX: 168, minZ: -60, maxZ: 4 }, size.w, size.h);
    return fitView(caseBox(data), size.w, size.h, 10);
  }, [view, size, params.x, params.z, params.pick, data]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => {
      setSize({ w: Math.floor(wrap.clientWidth), h: Math.floor(wrap.clientHeight) });
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  const live = serverUp ? (online.data?.players.filter((p) => p.world === 'world') ?? []) : null;
  const atEnd = time >= data.to;
  const running = playing && !atEnd;

  useEffect(() => {
    if (!running) return;
    if (reducedMotion()) {
      const id = window.setInterval(() => setTime((now) => Math.min(data.to, now + 500 * speed)), 500);
      return () => window.clearInterval(id);
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const delta = now - last;
      last = now;
      setTime((current) => Math.min(data.to, current + delta * speed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, speed, data.to]);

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
      data,
      view: shown,
      width: size.w,
      height: size.h,
      dpr,
      layers,
      level,
      players: playerMap,
      shownTracks,
      time,
      live,
      selectedMarker: selected,
      point,
      pick,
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
  const blockAt = (sx: number, sy: number): [number, number] => {
    const [wx, wz] = toWorld(shown, size.w, size.h, sx, sy);
    return [Math.floor(wx), Math.floor(wz)];
  };
  const inside = (x: number, z: number): boolean =>
    x >= data.bounds.minX && x < data.bounds.maxX && z >= data.bounds.minZ && z < data.bounds.maxZ;

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return;
    const [sx, sy] = local(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      x: sx,
      y: sy,
      view: shown,
      moved: false,
      region: pickKind === 'region' && !event.shiftKey,
      world: blockAt(sx, sy),
    };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const [sx, sy] = local(event);
    const [bx, bz] = blockAt(sx, sy);
    setHover(inside(bx, bz) ? { x: bx, z: bz } : null);
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.moved && Math.hypot(sx - drag.x, sy - drag.y) < 4) return;
    drag.moved = true;
    if (drag.region) {
      setPick({
        minX: Math.min(drag.world[0], bx),
        maxX: Math.max(drag.world[0], bx),
        minZ: Math.min(drag.world[1], bz),
        maxZ: Math.max(drag.world[1], bz),
      });
    } else {
      change({
        zoom: drag.view.zoom,
        cx: drag.view.cx - (sx - drag.x) / drag.view.zoom,
        cz: drag.view.cz - (sy - drag.y) / drag.view.zoom,
      });
    }
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved) return;
    const [sx, sy] = local(event);
    const [bx, bz] = blockAt(sx, sy);
    if (pickKind === 'block') {
      if (inside(bx, bz)) setPick({ minX: bx, maxX: bx, minZ: bz, maxZ: bz });
      return;
    }
    const spots = markerSpots({ data, view: shown, width: size.w, height: size.h, layers, level });
    const hit = spots
      .map((spot) => ({ spot, d: Math.hypot(spot.x - sx, spot.y - sy) }))
      .filter((entry) => entry.d <= 11)
      .sort((a, b) => a.d - b.d)[0];
    if (hit) {
      setSelected(hit.spot.marker.id);
      setPoint({ x: Math.floor(hit.spot.marker.position[0]), z: Math.floor(hit.spot.marker.position[2]) });
    } else if (inside(bx, bz)) {
      setPoint({ x: bx, z: bz });
    }
  };
  const onDoubleClick = (event: { clientX: number; clientY: number }): void => {
    const [sx, sy] = local(event);
    const [wx, wz] = toWorld(shown, size.w, size.h, sx, sy);
    change({ ...shown, cx: wx, cz: wz });
  };
  const onWheel = (event: WheelEvent<HTMLCanvasElement>): void => {
    const [sx, sy] = local(event);
    zoomBy(event.deltaY < 0 ? 1.25 : 0.8, sx, sy);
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

  const marker = data.markers.find((m) => m.id === selected) ?? null;
  const selectMarker = (id: string): void => {
    const next = data.markers.find((m) => m.id === id);
    setSelected(next ? id : null);
    if (!next) return;
    setPoint({ x: Math.floor(next.position[0]), z: Math.floor(next.position[2]) });
    setLevel(next.position[1] < 0 ? 'niche' : next.position[1] < 40 && level === 'niche' ? 'tunnel' : level);
    change({ ...shown, cx: next.position[0], cz: next.position[2] });
  };
  const setLayer = (id: LayerId, on: boolean): void => setLayers((current) => ({ ...current, [id]: on }));
  const finish = (result: PickResult | null): void => {
    finishPick(result);
    frame.onClose();
  };
  const status = hover
    ? t.status(
        hover.x,
        hover.z,
        Math.floor(hover.x / 16),
        Math.floor(hover.z / 16),
        t.biomes[biomeAt(hover.x, hover.z, buildings)],
      )
    : t.statusIdle;
  const seconds = Math.round((time - data.from) / 1000);
  const total = Math.round((data.to - data.from) / 1000);

  return (
    <div className={s.layout}>
      <div className={s.side}>
        <GroupBox title={t.layers}>
          <div className={s.stack}>
            {LAYER_IDS.map((id) => (
              <Checkbox
                key={id}
                label={t.layerNames[id]}
                checked={layers[id]}
                onChange={(on) => setLayer(id, on)}
                data-map-layer={id}
              />
            ))}
          </div>
        </GroupBox>
        <GroupBox title={t.height}>
          <div className={s.stack} role="radiogroup" aria-label={t.height}>
            {LEVELS.map((id) => (
              <Radio
                key={id}
                name={`map-level-${frame.windowId}`}
                label={t.heights[id]}
                checked={level === id}
                onChange={() => setLevel(id)}
                data-map-level={id}
              />
            ))}
          </div>
        </GroupBox>
      </div>

      <div className={s.center}>
        {pickKind ? (
          <div className={s.pickBar} data-map-pick={pickKind}>
            <span className={s.pickText}>
              {t.pick[pickKind]}{' '}
              <b data-map-pick-value="true">
                {pick
                  ? pickKind === 'region'
                    ? t.pick.regionValue(pick.minX, pick.maxX, pick.minZ, pick.maxZ)
                    : t.pick.blockValue(pick.minX, pick.minZ)
                  : t.pick.none}
              </b>
            </span>
            <Button size="small" disabled={!pick} onClick={() => finish(pick)} data-map-pick-apply="true">
              {t.pick.apply}
            </Button>
            <Button size="small" onClick={() => finish(null)} data-map-pick-cancel="true">
              {t.pick.cancel}
            </Button>
          </div>
        ) : null}
        <div className={s.tools} role="toolbar" aria-label={t.toolbarAria}>
          <Button
            size="small"
            onClick={() => setView(fitView(caseBox(data), size.w, size.h, 10))}
            data-map-fit="case"
          >
            {t.fit}
          </Button>
          <Button
            size="small"
            onClick={() => setView(fitView(data.bounds, size.w, size.h, 0))}
            data-map-fit="all"
          >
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
          <span className={s.zoom} data-map-zoom={shown.zoom.toFixed(2)}>
            {t.zoom(fmtZoom(shown.zoom))}
          </span>
          <span className={s.grow} />
          <Button
            size="small"
            onClick={() =>
              canvasRef.current?.toBlob((blob) => blob && downloadBlob(t.fileName('world'), blob))
            }
            data-map-save="true"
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
            aria-label={t.canvasAria}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => setHover(null)}
            onDoubleClick={onDoubleClick}
            onWheel={onWheel}
            onKeyDown={onKeyDown}
            data-map-canvas="true"
            data-map-cx={shown.cx.toFixed(1)}
            data-map-cz={shown.cz.toFixed(1)}
          />
          {layers.live && (!serverUp || online.data) ? (
            <span className={s.liveChip} data-map-live={live ? live.length : 'offline'}>
              <Badge tone={live ? 'ok' : 'danger'}>{live ? t.liveCount(live.length) : t.serverOffline}</Badge>
            </span>
          ) : null}
        </div>
        <div className={s.status} data-map-status="true">
          {status}
        </div>
        <div className={s.timeline}>
          <Button
            size="small"
            onClick={() => {
              if (atEnd) setTime(data.from);
              setPlaying(!running);
            }}
            pressed={running}
            data-map-play={running ? 'on' : 'off'}
          >
            {running ? t.pause : t.play}
          </Button>
          <Select
            aria-label={t.speedAria}
            value={String(speed)}
            options={SPEEDS.map((n) => ({ value: String(n), label: t.speed(n) }))}
            onChange={(value) => setSpeed(Number(value) as (typeof SPEEDS)[number])}
            width={64}
          />
          <span className={s.clock}>{fmtClock(data.from)}</span>
          <Slider
            aria-label={t.timelineAria}
            value={seconds}
            min={0}
            max={total}
            step={1}
            onChange={(value) => setTime(data.from + value * 1000)}
            width="100%"
          />
          <span className={s.clock}>{fmtClock(data.to)}</span>
          <span className={s.now} data-map-time={fmtClock(time)}>
            {fmtClock(time)}
          </span>
        </div>
      </div>

      <div className={s.side}>
        <GroupBox title={t.players}>
          <div className={s.stack}>
            {data.tracks.map((track) => {
              const player = playerMap.get(track.playerUuid);
              return (
                <div key={track.playerUuid} className={s.playerRow}>
                  <span
                    className={s.dot}
                    style={{ background: `var(--map-p${Math.min(4, player?.colorIndex ?? 4)})` }}
                    aria-hidden="true"
                  />
                  <Checkbox
                    label={track.playerName}
                    checked={!hidden.has(track.playerUuid)}
                    onChange={(on) =>
                      setHidden((current) => {
                        const next = new Set(current);
                        if (on) next.delete(track.playerUuid);
                        else next.add(track.playerUuid);
                        return next;
                      })
                    }
                    data-map-player={track.playerName}
                  />
                </div>
              );
            })}
            <Checkbox
              label={t.showTrack}
              checked={layers.tracks}
              onChange={(on) => setLayer('tracks', on)}
              data-map-tracks="true"
            />
          </div>
        </GroupBox>
        <GroupBox title={t.detail} className={s.detail}>
          <div className={s.pickSelect}>
            <Select
              aria-label={t.markerSelect}
              value={selected ?? ''}
              options={[
                { value: '', label: t.noMarker },
                ...data.markers.map((m) => ({ value: m.id, label: m.title })),
              ]}
              onChange={selectMarker}
              width="100%"
            />
          </div>
          {marker ? (
            <dl className={s.card} data-map-marker={marker.id}>
              <dt>{t.event}</dt>
              <dd>{marker.title}</dd>
              <dt>{t.kind}</dt>
              <dd>{t.kinds[marker.kind]}</dd>
              <dt>{t.time}</dt>
              <dd className={s.mono}>{marker.at === null ? t.noTime : fmtClock(marker.at, true)}</dd>
              <dt>{t.actor}</dt>
              <dd>{marker.actor ?? t.noActor}</dd>
              <dt>{t.coords}</dt>
              <dd className={s.mono}>{fmtCoords(marker.position)}</dd>
            </dl>
          ) : (
            <p className={s.hint}>{t.pickMarker}</p>
          )}
          <div className={s.actions}>
            <Button
              size="small"
              disabled={!marker?.caseId}
              onClick={() => marker?.caseId && void openCase(marker.caseId)}
              data-map-case="true"
            >
              {t.openCase}
            </Button>
            <Button
              size="small"
              disabled={!marker?.caseId || marker.at === null}
              onClick={() => {
                if (!marker?.caseId || marker.at === null) return;
                void openReplay({
                  caseId: marker.caseId,
                  from: marker.at - REPLAY_WINDOW.beforeSeconds * 1000,
                  to: marker.at + REPLAY_WINDOW.afterSeconds * 1000,
                  at: marker.at,
                });
              }}
              data-map-replay="true"
            >
              {t.makeReplay}
            </Button>
          </div>
          <p className={s.hint} data-map-point="true">
            {t.point}: {point ? t.pick.blockValue(point.x, point.z) : t.noPoint}
          </p>
        </GroupBox>
      </div>
    </div>
  );
}

/** KARTE.exe (PLAN 9.16). */
export default function MapApp({ params }: AppWindowProps) {
  const map = useQuery('map', (p) => p.getMapData());
  const players = useRoster();
  const [world, setWorld] = useState('world');
  const data = map.data;
  const body = (id: string) =>
    id === 'world' && data ? (
      <WorldMap
        key={`${params.x ?? ''}:${params.z ?? ''}:${params.token ?? ''}`}
        data={data}
        params={params}
      />
    ) : (
      <OtherWorld world={id === 'world_nether' ? 'world_nether' : 'world_the_end'} />
    );
  return (
    <AppFrame
      scroll={false}
      state={combineStates(map.state, players.state)}
      onRetry={() => {
        map.reload();
        players.reload();
      }}
      emptyIcon="map"
    >
      <Tabs
        className={s.worlds}
        flush
        value={world}
        onChange={setWorld}
        tabs={(['world', 'world_nether', 'world_the_end'] as const).map((id) => ({
          id,
          label: t.worlds[id],
          content: body(id),
        }))}
      />
    </AppFrame>
  );
}
