'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from 'react';
import { readColors, toWorld, type MapView } from '@/apps/map/draw';
import m from '@/apps/map/map.module.css';
import type { AppWindowProps } from '@/apps/registry';
import { useQuery } from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock, fmtDateTime } from '@/data/time';
import { live as texts } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Checkbox, cx, GroupBox, Select, Slider } from '@/ui';
import { call, pathOf } from './api';
import s from './live.module.css';
import { drawLive, placeAt, spotsOf, Terrain, type Layers, type Spot } from './mapDraw';
import { blockName, colourIndex, MAP_COLOURS, worldName } from './names';
import { useLiveServer } from './server';
import { serverNow, useRight } from './session';
import type { MapReply } from './types';

const t = texts.map;
const MIN_ZOOM = 0.125;
const MAX_ZOOM = 16;
const REFRESH_MS = 30_000;
/** A whole time range plays in about this many seconds. */
const PLAY_SECONDS = 30;
const LAYERS = ['live', 'tracks', 'containers', 'places', 'kills'] as const;
const RANGES = [10, 60, 360, 1440, 4320, 10080] as const;

interface Range {
  minutes: number;
  /** Null: up to now, and going on. */
  until: number | null;
}

const clampZoom = (zoom: number): number => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
const namesOf = (names: string | null): string => (names ? names.split(',').join(', ') : texts.unknown);

function LiveMap({ params }: { params: AppWindowProps['params'] }) {
  const theme = useTheme();
  const lookup = useRight('lookup');
  const rollback = useRight('rollback');
  const server = useLiveServer((state) => state.server);
  const online = useLiveServer((state) => state.online);
  const up = useLiveServer((state) => state.up);
  const at = params.at ? Number(params.at) : null;
  const [picked, setPicked] = useState(params.world ?? '');
  const worlds = server?.worlds ?? [];
  const here = (online?.players ?? []).find((row) => row.uuid === params.player);
  const world = picked || here?.world || worlds[0]?.name || 'world';
  const spawn = worlds.find((one) => one.name === world)?.spawn ?? null;

  const [range, setRange] = useState<Range>(() =>
    at === null ? { minutes: 60, until: null } : { minutes: 10, until: at + 5 * 60_000 },
  );
  const [now, setNow] = useState(serverNow);
  const to = Math.round(range.until ?? now);
  const from = to - range.minutes * 60_000;
  const answer = useQuery<MapReply | null>(
    `live-map:${world}:${range.minutes}:${range.until}:${range.until === null ? now : 0}`,
    () => (lookup ? call<MapReply>(pathOf('/map', { world, from, to })) : Promise.resolve(null)),
  );
  const data = answer.data;
  const players = useQuery('players', (provider) => provider.listPlayers());
  const names = useMemo(
    () => new Map((players.data ?? []).map((player) => [player.uuid, player.name])),
    [players.data],
  );

  const [layers, setLayers] = useState<Layers>({
    live: true,
    tracks: true,
    containers: true,
    places: true,
    kills: true,
  });
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [time, setTime] = useState<number | null>(at);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<MapView | null>(null);
  const [, repaint] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; view: MapView; moved: boolean } | null>(null);
  const [terrain, setTerrain] = useState<Terrain | null>(null);

  useEffect(() => {
    const next = new Terrain(world, () => repaint((n) => n + 1));
    setTerrain(next);
    return () => next.close();
  }, [world]);

  useEffect(() => {
    if (range.until !== null || time !== null) return undefined;
    const timer = window.setInterval(() => !document.hidden && setNow(serverNow()), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [range.until, time]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const observer = new ResizeObserver(() =>
      setSize({ w: Math.floor(wrap.clientWidth), h: Math.floor(wrap.clientHeight) }),
    );
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  const inWorld = useMemo(
    () => (up ? (online?.players ?? []).filter((row) => row.world === world) : []),
    [up, online, world],
  );
  const mark =
    params.x !== undefined && params.z !== undefined && (!params.world || params.world === world)
      ? { x: Number(params.x), z: Number(params.z) }
      : null;
  const everything = useCallback((): MapView => {
    const points: Array<[number, number]> = [
      ...inWorld.map((row): [number, number] => [row.x, row.z]),
      ...Object.values(data?.tracks ?? {}).flatMap((track) =>
        track.flatMap((point): Array<[number, number]> => (point ? [[point[1], point[3]]] : [])),
      ),
      ...[...(data?.containers ?? []), ...(data?.places ?? []), ...(data?.kills ?? [])].map(
        (one): [number, number] => [one.x, one.z],
      ),
    ];
    if (!points.length) points.push([spawn?.[0] ?? 0, spawn?.[2] ?? 0]);
    // A loop, because a week of tracks is too much for Math.min(...list).
    let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, z] of points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const zoom = clampZoom(
      Math.min(4, (size.w || 1) / (maxX - minX + 48), (size.h || 1) / (maxZ - minZ + 48)),
    );
    return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, zoom };
  }, [data, inWorld, size.w, size.h, spawn]);

  // Until somebody moves the map it shows what it was opened for, or everything there is.
  const start = useMemo((): MapView => {
    if (mark) return { cx: mark.x, cz: mark.z, zoom: 4 };
    if (here && here.world === world) return { cx: here.x, cz: here.z, zoom: 3 };
    return everything();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a refresh must not move the map
  }, [world, data === null, server === null, size.w, size.h]);
  const shown = view ?? start;

  const spots = useMemo(
    () => spotsOf(data, time === null ? inWorld : [], layers, hidden),
    [data, time, inWorld, layers, hidden],
  );
  const persons = useMemo(
    () => [...new Set([...inWorld.map((row) => row.uuid), ...Object.keys(data?.tracks ?? {})])],
    [data, inWorld],
  );

  useEffect(() => {
    if (size.w && server) terrain?.look(shown, size.w, size.h);
  }, [terrain, shown, size.w, size.h, server === null]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const colours = readColors(canvas);
    const height = Math.max(theme === 'pixel' ? 14 : 12, Math.round(parseFloat(css.fontSize) || 12));
    drawLive(ctx, {
      view: shown,
      width: size.w,
      height: size.h,
      dpr,
      terrain,
      data,
      live: inWorld,
      layers,
      hidden,
      names,
      colourOf: (uuid) => MAP_COLOURS[colourIndex(uuid)] ?? '#000000',
      time,
      spots,
      selected,
      mark,
      colours: {
        bg: '#1c1c22',
        text: colours.fieldText,
        paper: colours.field,
        gold: colours.gold,
        error: colours.error,
        info: colours.info,
      },
      font: `${height}px ${css.fontFamily}`,
    });
  });

  const present =
    time === null
      ? inWorld.length
      : Object.values(data?.tracks ?? {}).filter((track) => placeAt(track, time)).length;
  const span = to - from;
  const atEnd = time !== null && time >= to;
  const running = playing && !atEnd;
  useEffect(() => {
    if (!running) return undefined;
    let last = performance.now();
    let frame = window.requestAnimationFrame(function step(moment) {
      const passed = moment - last;
      last = moment;
      setTime((current) => Math.min(to, (current ?? from) + (passed / 1000 / PLAY_SECONDS) * span));
      frame = window.requestAnimationFrame(step);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [running, from, to, span]);

  const change = (next: MapView): void => setView({ ...next, zoom: clampZoom(next.zoom) });
  const zoomBy = (factor: number, sx = size.w / 2, sy = size.h / 2): void => {
    const [wx, wz] = toWorld(shown, size.w, size.h, sx, sy);
    const zoom = clampZoom(shown.zoom * factor);
    change({ zoom, cx: wx - (sx - size.w / 2) / zoom, cz: wz - (sy - size.h / 2) / zoom });
  };
  const local = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? [event.clientX - rect.left, event.clientY - rect.top] : [0, 0];
  };
  const nearest = (sx: number, sy: number): Spot | null => {
    let best: Spot | null = null;
    let distance = 13;
    // Backwards: what is drawn last lies on top.
    for (const spot of [...spots].reverse()) {
      const away = Math.hypot(
        (spot.x + 0.5 - shown.cx) * shown.zoom + size.w / 2 - sx,
        (spot.z + 0.5 - shown.cz) * shown.zoom + size.h / 2 - sy,
      );
      if (away < distance) {
        best = spot;
        distance = away;
      }
    }
    return best;
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return;
    const [x, y] = local(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x, y, view: shown, moved: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const [x, y] = local(event);
    const drag = dragRef.current;
    if (drag && Math.hypot(x - drag.x, y - drag.y) > 3) drag.moved = true;
    if (drag?.moved)
      change({
        ...drag.view,
        cx: drag.view.cx - (x - drag.x) / drag.view.zoom,
        cz: drag.view.cz - (y - drag.y) / drag.view.zoom,
      });
    const [wx, wz] = toWorld(shown, size.w, size.h, x, y);
    setHover({ x: Math.floor(wx), z: Math.floor(wz) });
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && !drag.moved) setSelected(nearest(...local(event))?.key ?? null);
  };
  const onWheel = (event: WheelEvent<HTMLCanvasElement>): void =>
    zoomBy(event.deltaY < 0 ? 1.25 : 0.8, ...local(event));
  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>): void => {
    const step = 40 / shown.zoom;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => change({ ...shown, cx: shown.cx - step }),
      ArrowRight: () => change({ ...shown, cx: shown.cx + step }),
      ArrowUp: () => change({ ...shown, cz: shown.cz - step }),
      ArrowDown: () => change({ ...shown, cz: shown.cz + step }),
      '+': () => zoomBy(1.25),
      '-': () => zoomBy(0.8),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };

  const choose = (next: Range): void => {
    setRange(next);
    setNow(serverNow());
    setTime(null);
    setPlaying(false);
    setSelected(null);
  };
  const spot = spots.find((one) => one.key === selected) ?? null;
  const clock = span > 86_400_000 ? fmtDateTime : fmtClock;
  const ranges = RANGES.map((minutes) => ({ value: String(minutes), label: t.ranges[minutes] ?? '' }));
  const options = worlds.map((one) => ({ value: one.name, label: worldName(one.name) }));
  if (!options.some((one) => one.value === world)) options.unshift({ value: world, label: worldName(world) });

  return (
    <div className={m.layout} data-live-map={world}>
      <div className={m.center}>
        <div className={m.tools} role="toolbar" aria-label={t.layers}>
          <Select
            aria-label={texts.protocol.world}
            value={world}
            options={options}
            onChange={(name) => {
              setPicked(name);
              setView(null);
              setSelected(null);
            }}
            width={124}
          />
          <Select
            label={t.from}
            value={String(range.minutes)}
            options={ranges}
            onChange={(minutes) => choose({ ...range, minutes: Number(minutes) })}
            width={104}
          />
          <Button
            size="small"
            pressed={range.until === null}
            title={range.until === null ? undefined : `${t.until} ${fmtDateTime(range.until)}`}
            onClick={() => choose({ ...range, until: null })}
            data-map-now="true"
          >
            {t.now}
          </Button>
          <span className={m.grow} />
          <Button size="small" onClick={() => setView(everything())} data-map-fit="all">
            {t.whole}
          </Button>
          <Button
            size="small"
            disabled={!spawn}
            onClick={() => spawn && change({ cx: spawn[0], cz: spawn[2], zoom: 3 })}
            data-map-spawn="true"
          >
            {t.spawn}
          </Button>
          <Button
            size="small"
            onClick={() => zoomBy(1.25)}
            disabled={shown.zoom >= MAX_ZOOM}
            aria-label={t.zoomIn}
            title={t.zoomIn}
          >
            +
          </Button>
          <Button
            size="small"
            onClick={() => zoomBy(0.8)}
            disabled={shown.zoom <= MIN_ZOOM}
            aria-label={t.zoomOut}
            title={t.zoomOut}
          >
            −
          </Button>
        </div>
        <div className={m.canvasWrap} ref={wrapRef}>
          <canvas
            ref={canvasRef}
            className={m.canvas}
            style={{ width: size.w, height: size.h }}
            tabIndex={0}
            role="img"
            aria-label={t.aria(worldName(world))}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => setHover(null)}
            onWheel={onWheel}
            onKeyDown={onKeyDown}
            data-map-canvas="true"
            data-map-cx={shown.cx.toFixed(1)}
            data-map-cz={shown.cz.toFixed(1)}
            data-map-zoom={shown.zoom.toFixed(3)}
            data-map-spots={spots.length}
          />
          <span className={m.liveChip} data-map-live={present}>
            <Badge tone={up ? 'ok' : 'danger'}>
              {up ? (time === null ? t.count : t.countThen)(present) : texts.tray.down}
            </Badge>
          </span>
        </div>
        <div className={m.status}>{hover ? t.at(hover.x, hover.z) : `${t.idle} ${t.unexplored}`}</div>
        <div className={s.timeline}>
          <Button
            size="small"
            pressed={running}
            disabled={!Object.keys(data?.tracks ?? {}).length}
            onClick={() => {
              if (!running && (time === null || atEnd)) setTime(from);
              setPlaying(!running);
            }}
            data-map-play={running ? 'on' : 'off'}
          >
            {running ? t.pause : t.play}
          </Button>
          <span className={m.clock}>{clock(from)}</span>
          <span className={cx(s.grow)}>
            <Slider
              aria-label={t.time}
              value={Math.round(((time ?? to) - from) / 1000)}
              min={0}
              max={Math.round(span / 1000)}
              step={1}
              onChange={(seconds) => {
                setPlaying(false);
                setTime(seconds * 1000 >= span && range.until === null ? null : from + seconds * 1000);
              }}
              width="100%"
            />
          </span>
          <span className={m.now} data-map-time={time ?? 'now'}>
            {time === null ? (range.until === null ? t.now : clock(to)) : clock(time)}
          </span>
        </div>
      </div>

      <div className={cx(m.side, s.mapSide)}>
        <GroupBox title={t.layers}>
          <div className={m.stack}>
            {LAYERS.map((id) => (
              <Checkbox
                key={id}
                label={t[id]}
                checked={layers[id]}
                onChange={(on) => setLayers((old) => ({ ...old, [id]: on }))}
                data-map-layer={id}
              />
            ))}
          </div>
        </GroupBox>
        <GroupBox title={t.players}>
          <div className={s.pointList}>
            {persons.length === 0 ? <span className={s.dim}>{t.nobody}</span> : null}
            {persons.map((uuid) => (
              <div key={uuid} className={m.playerRow}>
                <span
                  className={m.dot}
                  style={{ background: MAP_COLOURS[colourIndex(uuid)] }}
                  aria-hidden="true"
                />
                <Checkbox
                  label={names.get(uuid) ?? '?'}
                  checked={!hidden.has(uuid)}
                  onChange={(on) =>
                    setHidden((old) => {
                      const next = new Set(old);
                      if (on) next.delete(uuid);
                      else next.add(uuid);
                      return next;
                    })
                  }
                  data-map-player={names.get(uuid)}
                />
              </div>
            ))}
          </div>
          {data?.more ? <p className={s.dim}>{t.more}</p> : null}
        </GroupBox>
        <GroupBox title={t.detail} className={m.detail}>
          {spot ? (
            <Detail spot={spot} data={data} world={world} mayRollback={rollback} />
          ) : (
            <p className={m.hint}>{t.pick}</p>
          )}
        </GroupBox>
      </div>
    </div>
  );
}

function Detail({
  spot,
  data,
  world,
  mayRollback,
}: {
  spot: Spot;
  data: MapReply | null;
  world: string;
  mayRollback: boolean;
}) {
  const online = useLiveServer((state) => state.online?.players);
  const lookup = useRight('lookup');
  const same = (one: { x: number; y: number; z: number }): boolean =>
    one.x === spot.x && one.y === spot.y && one.z === spot.z;
  const lines: string[] = [];
  let title = '';
  if (spot.kind === 'live') {
    const row = online?.find((one) => `live:${one.uuid}` === spot.key);
    title = row?.name ?? texts.unknown;
    if (row) lines.push(texts.players.now, `${row.ping} ms`);
  } else if (spot.kind === 'container') {
    const row = data?.containers.find(same);
    title = blockName(row?.type ?? null);
    if (row)
      lines.push(
        t.chestLine(row.count, row.takes, row.puts),
        t.by(namesOf(row.names)),
        t.last(fmtDateTime(row.last)),
      );
  } else if (spot.kind === 'place') {
    const row = data?.places.find(same);
    title = row?.blown ? t.blastTitle : t.placeTitle;
    if (row)
      lines.push(
        t.placeLine(row.broken, row.placed, row.blown),
        t.by(namesOf(row.names)),
        t.last(fmtDateTime(row.last)),
      );
  } else {
    const row = data?.kills.find(same);
    title = t.killTitle(row?.victim ?? blockName(row?.type ?? null));
    if (row) lines.push(...(row.names ? [t.killedBy(namesOf(row.names))] : []), fmtDateTime(row.last));
  }
  const where = { world, x: String(spot.x), z: String(spot.z) };
  return (
    <div data-map-detail={spot.kind}>
      <strong>{title}</strong>
      <dl className={m.card}>
        {lines.map((line) => (
          <dd key={line}>{line}</dd>
        ))}
        <dd className={m.mono}>{fmtCoords([spot.x, spot.y, spot.z])}</dd>
      </dl>
      <div className={m.actions}>
        {spot.kind === 'live' ? (
          <Button
            size="small"
            onClick={() => void launch('players', { player: spot.key.slice('live:'.length) })}
            data-map-person="true"
          >
            {texts.players.tabs.overview}
          </Button>
        ) : null}
        {spot.kind === 'container' && lookup ? (
          <Button
            size="small"
            onClick={() => void launch('admin', { ...where, y: String(spot.y), block: '1' })}
            data-map-history="true"
          >
            {t.history}
          </Button>
        ) : null}
        {spot.kind === 'place' && mayRollback ? (
          <Button size="small" onClick={() => void launch('rollback', where)} data-map-rollback="true">
            {t.aroundThis}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** KARTE.exe on a real server: the terrain as it is, who is there and who went where. (Opus 5.6) */
export default function MapApp({ params }: AppWindowProps) {
  return (
    <AppFrame scroll={false}>
      <LiveMap key={JSON.stringify(params)} params={params} />
    </AppFrame>
  );
}
