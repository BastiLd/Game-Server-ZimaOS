'use client';

// Timeline of REPLAY.exe (PLAN 11.7): ruler, one 8 px track per person coloured by the gait,
// the shared event and chat tracks, the lockdown band, the A-B loop and the playhead. Drawn
// on a 2D canvas; zoom 1x to 40x with Ctrl + wheel. (Opus 5.5)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { ThemeName } from '@/config/brand';
import type { ReplayEvent } from '@/data/types';
import { de } from '@/i18n/de';
import type { Gait } from '../choreo/generate';
import { clockText, durationText } from '../choreo/time';
import type { ReplayEngine } from '../engine';
import s from './timeline.module.css';

const t = de.replay;

export const GAIT_COLORS: Record<ThemeName, Record<Gait | 'away', string>> = {
  realistic: {
    stand: '#8a8f98',
    sneak: '#4f8cff',
    walk: '#4cc47a',
    sprint: '#ff9f40',
    frozen: '#ff4d4d',
    away: '#3a3f48',
  },
  watercolor: {
    stand: '#a9a092',
    sneak: '#6f9fe0',
    walk: '#5fae7a',
    sprint: '#f0a050',
    frozen: '#e5604d',
    away: '#d9d0c0',
  },
  pixel: {
    stand: '#AAAAAA',
    sneak: '#5555FF',
    walk: '#55FF55',
    sprint: '#AA5500',
    frozen: '#FF5555',
    away: '#555555',
  },
};

const NAME_W = 92;
const RULER_H = 18;
const TRACK_H = 8;
const SHARED_H = 12;
const GAP = 1;
const MIN_ZOOM = 1;
const MAX_ZOOM = 40;

interface Run {
  from: number;
  to: number;
  gait: Gait;
  inScene: boolean;
}

interface Colors {
  bg: string;
  face: string;
  text: string;
  dim: string;
  line: string;
  accent: string;
  playhead: string;
  alert: string;
  font: string;
}

function readColors(el: Element): Colors {
  const css = getComputedStyle(el);
  const get = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: get('--c-field', '#ffffff'),
    face: get('--c-face', '#c0c0c0'),
    text: get('--c-field-text', '#000000'),
    dim: get('--c-text-dim', '#555555'),
    line: get('--c-border', '#808080'),
    accent: get('--c-select-bg', '#000080'),
    playhead: get('--c-error', '#ff0000'),
    alert: get('--c-error', '#ff0000'),
    font: get('--font-mono', 'monospace'),
  };
}

function runsOf(engine: ReplayEngine, name: string): Run[] {
  const track = engine.tracks.get(name);
  if (!track) return [];
  const runs: Run[] = [];
  const figure = engine.data.figures.find((entry) => entry.name === name);
  for (const sample of track.samples) {
    const inScene = sample.inScene && (figure?.inScene ?? true);
    const last = runs[runs.length - 1];
    if (last && last.gait === sample.gait && last.inScene === inScene) last.to = sample.t;
    else {
      if (last) last.to = sample.t;
      runs.push({ from: sample.t, to: sample.t, gait: sample.gait, inScene });
    }
  }
  return runs;
}

function tickStep(spanMs: number, width: number): { minor: number; label: number } {
  const perPx = spanMs / Math.max(1, width);
  for (const [minor, label] of [
    [500, 5000],
    [1000, 10_000],
    [5000, 30_000],
    [10_000, 60_000],
  ] as const) {
    if (minor / perPx >= 8 && label / perPx >= 70) return { minor, label };
  }
  return { minor: 30_000, label: 120_000 };
}

export function Timeline({ engine, theme }: { engine: ReplayEngine; theme: ThemeName }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [viewState, setViewState] = useState({ key: '', zoom: 1, start: 0 });
  const [tip, setTip] = useState<{ x: number; text: string } | null>(null);
  const from = useStore(engine.store, (ui) => ui.from);
  const to = useStore(engine.store, (ui) => ui.to);
  // A new window starts at the whole length again.
  const viewKey = `${from}:${to}`;
  const view = viewState.key === viewKey ? viewState : { key: viewKey, zoom: 1, start: 0 };
  const setView = (
    next:
      | { zoom: number; start: number }
      | ((v: { zoom: number; start: number }) => { zoom: number; start: number }),
  ): void =>
    setViewState((before) => {
      const base = before.key === viewKey ? before : { key: viewKey, zoom: 1, start: 0 };
      const value = typeof next === 'function' ? next(base) : next;
      return { key: viewKey, zoom: value.zoom, start: value.start };
    });
  const names = useMemo(() => engine.data.figures.map((figure) => figure.name), [engine]);
  const runs = useMemo(() => new Map(names.map((name) => [name, runsOf(engine, name)])), [engine, names]);
  const shared = useMemo(
    () => engine.data.events.filter((event) => event.kind !== 'chat' && event.kind !== 'voice'),
    [engine],
  );
  const chat = useMemo(
    () => engine.data.events.filter((event) => event.kind === 'chat' || event.kind === 'voice'),
    [engine],
  );
  const drag = useRef<
    | { kind: 'scrub' }
    | { kind: 'loop'; anchor: number }
    | { kind: 'handle'; end: 0 | 1 }
    | { kind: 'pan'; x: number; start: number }
    | null
  >(null);

  const plotW = Math.max(10, width - NAME_W);
  const total = Math.max(1, to - from);
  const span = total / view.zoom;
  const start = Math.max(from, Math.min(to - span, from + view.start));
  const xOf = useCallback(
    (time: number): number => NAME_W + ((time - start) / span) * plotW,
    [start, span, plotW],
  );
  const timeOf = useCallback(
    (x: number): number => Math.max(from, Math.min(to, start + ((x - NAME_W) / plotW) * span)),
    [from, to, start, span, plotW],
  );
  const tracksTop = RULER_H + 1;
  const sharedTop = tracksTop + names.length * (TRACK_H + GAP) + 2;
  const chatTop = sharedTop + SHARED_H + GAP;
  const height = chatTop + SHARED_H + 2;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = readColors(canvas);
    const gaitColors = GAIT_COLORS[theme];
    const ui = engine.ui;
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `12px ${c.font}`;
    ctx.textBaseline = 'middle';

    // Name column.
    ctx.fillStyle = c.face;
    ctx.fillRect(0, 0, NAME_W, height);
    ctx.fillStyle = c.text;
    ctx.fillText(t.timeline.length(durationText(total)), 4, RULER_H / 2);
    names.forEach((name, i) => {
      ctx.fillText(name, 4, tracksTop + i * (TRACK_H + GAP) + TRACK_H / 2 + 0.5);
    });
    ctx.fillText(t.timeline.events, 4, sharedTop + SHARED_H / 2);
    ctx.fillText(t.timeline.chat, 4, chatTop + SHARED_H / 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(NAME_W, 0, plotW, height);
    ctx.clip();

    // Ruler.
    const step = tickStep(span, plotW);
    ctx.strokeStyle = c.line;
    ctx.fillStyle = c.text;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let tick = Math.ceil(start / step.minor) * step.minor; tick <= start + span; tick += step.minor) {
      const x = Math.round(xOf(tick)) + 0.5;
      const major = tick % step.label === 0;
      ctx.moveTo(x, RULER_H - (major ? 9 : 4));
      ctx.lineTo(x, RULER_H);
    }
    ctx.stroke();
    for (let tick = Math.ceil(start / step.label) * step.label; tick <= start + span; tick += step.label) {
      const x = xOf(tick);
      ctx.fillText(clockText(tick, false), x + 3, 6);
    }
    ctx.beginPath();
    ctx.moveTo(NAME_W, RULER_H + 0.5);
    ctx.lineTo(width, RULER_H + 0.5);
    ctx.stroke();

    // Loop A-B.
    if (ui.loop) {
      const a = xOf(ui.loop[0]);
      const b = xOf(ui.loop[1]);
      ctx.globalAlpha = ui.loopOn ? 0.28 : 0.12;
      ctx.fillStyle = c.accent;
      ctx.fillRect(a, 0, b - a, height);
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.accent;
      ctx.fillRect(a - 2, 0, 4, RULER_H);
      ctx.fillRect(b - 2, 0, 4, RULER_H);
    }

    // Tracks by gait; hatched outside the scene.
    names.forEach((name, i) => {
      const y = tracksTop + i * (TRACK_H + GAP);
      for (const run of runs.get(name) ?? []) {
        if (run.to < start || run.from > start + span) continue;
        const x0 = Math.max(NAME_W, xOf(run.from));
        const x1 = Math.min(width, xOf(run.to));
        if (x1 <= x0) continue;
        if (!run.inScene) {
          ctx.fillStyle = gaitColors.away;
          ctx.fillRect(x0, y, x1 - x0, TRACK_H);
          ctx.strokeStyle = c.dim;
          ctx.beginPath();
          for (let x = Math.floor(x0 / 6) * 6; x < x1 + TRACK_H; x += 6) {
            ctx.moveTo(Math.max(x0, x - TRACK_H), y + TRACK_H);
            ctx.lineTo(Math.min(x1, x), y);
          }
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = gaitColors[run.gait];
        ctx.fillRect(x0, y, x1 - x0, TRACK_H);
      }
    });

    // Lockdown band over the track of the suspect.
    const lockdown = engine.data.events.find((event) => event.kind === 'lockdown');
    const teleport = engine.data.events.find((event) => event.kind === 'teleport');
    const suspect = lockdown ? engine.data.events.find((event) => event.kind === 'teleport')?.actor : null;
    if (lockdown && teleport && suspect) {
      const row = names.indexOf(suspect);
      const y = tracksTop + row * (TRACK_H + GAP) - 1;
      const x0 = xOf(lockdown.t);
      const x1 = xOf(teleport.t);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = c.alert;
      ctx.fillRect(x0, y - 2, x1 - x0, TRACK_H + 4);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 9px ${c.font}`;
      if (x1 - x0 > 50) ctx.fillText(t.timeline.lockdown, x0 + 3, y + TRACK_H / 2 + 1);
      ctx.font = `12px ${c.font}`;
    }

    // Events (diamonds) and chat (squares, voice bars).
    const now = ui.t;
    for (const event of shared) {
      const x = xOf(event.t);
      const y = sharedTop + SHARED_H / 2;
      ctx.fillStyle = event.t <= now ? c.accent : c.dim;
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fill();
    }
    for (const event of chat) {
      const x = xOf(event.t);
      const y = chatTop + 2;
      ctx.fillStyle = event.t <= now ? c.accent : c.dim;
      if (event.kind === 'voice')
        ctx.fillRect(x, y + 2, Math.max(3, xOf(event.t + (event.durationMs ?? 0)) - x), SHARED_H - 8);
      else ctx.fillRect(x - 3, y + 1, 7, 7);
    }

    // Playhead.
    const px = Math.round(xOf(now)) + 0.5;
    ctx.strokeStyle = c.playhead;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.stroke();
    ctx.fillStyle = c.playhead;
    ctx.beginPath();
    ctx.moveTo(px - 6, 0);
    ctx.lineTo(px + 6, 0);
    ctx.lineTo(px, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [
    engine,
    theme,
    width,
    height,
    names,
    runs,
    shared,
    chat,
    start,
    span,
    plotW,
    total,
    xOf,
    tracksTop,
    sharedTop,
    chatTop,
  ]);

  useEffect(() => {
    let frame = 0;
    const schedule = (): void => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
    };
    schedule();
    const unsubscribe = engine.store.subscribe(schedule);
    return () => {
      unsubscribe();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [engine, draw]);

  const eventAt = (x: number, y: number): ReplayEvent | null => {
    const list = y >= chatTop ? chat : y >= sharedTop ? shared : null;
    if (!list) return null;
    let best: ReplayEvent | null = null;
    let bestD = 7;
    for (const event of list) {
      const d = Math.abs(xOf(event.t) - x);
      if (d < bestD) {
        best = event;
        bestD = d;
      }
    }
    return best;
  };

  const eventText = (event: ReplayEvent): string => {
    if (event.kind === 'chat') return `${event.actor ?? ''}: ${event.text}`;
    if (event.kind === 'voice')
      return `${event.actor ?? ''} ${t.voiceText(Math.round((event.durationMs ?? 0) / 1000), event.listeners ?? [])}`;
    if (event.kind === 'server') return t.serverLine;
    return t.eventText(t.events[event.kind], event.actor);
  };

  const local = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return rect ? [event.clientX - rect.left, event.clientY - rect.top] : [0, 0];
  };

  return (
    <div ref={hostRef} className={s.timeline} data-timeline-length={durationText(total)}>
      <canvas
        ref={canvasRef}
        className={s.canvas}
        style={{ height }}
        role="slider"
        tabIndex={-1}
        aria-label={t.timeline.aria}
        aria-valuemin={from}
        aria-valuemax={to}
        aria-valuenow={Math.round(engine.ui.t)}
        aria-valuetext={clockText(engine.ui.t)}
        onPointerDown={(event) => {
          const [x, y] = local(event);
          if (x < NAME_W) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          if (event.button === 1) {
            event.preventDefault();
            drag.current = { kind: 'pan', x, start: view.start };
            return;
          }
          if (event.button !== 0) return;
          const time = timeOf(x);
          const loop = engine.ui.loop;
          if (y <= RULER_H && loop) {
            for (const end of [0, 1] as const) {
              if (Math.abs(xOf(loop[end]) - x) <= 4) {
                drag.current = { kind: 'handle', end };
                return;
              }
            }
          }
          if (y <= RULER_H && event.shiftKey) {
            drag.current = { kind: 'loop', anchor: time };
            return;
          }
          const hit = eventAt(x, y);
          if (hit) {
            engine.seek(hit.t);
            return;
          }
          drag.current = { kind: 'scrub' };
          engine.seek(time);
        }}
        onPointerMove={(event) => {
          const [x, y] = local(event);
          const d = drag.current;
          if (d?.kind === 'scrub') engine.seek(timeOf(x));
          else if (d?.kind === 'loop') engine.setLoop([d.anchor, timeOf(x)]);
          else if (d?.kind === 'handle' && engine.ui.loop) {
            const loop: [number, number] = [...engine.ui.loop];
            loop[d.end] = timeOf(x);
            engine.setLoop(loop);
          } else if (d?.kind === 'pan') {
            const shift = ((d.x - x) / plotW) * span;
            setView((v) => ({ ...v, start: Math.max(0, Math.min(total - span, d.start + shift)) }));
          }
          const hit = d ? null : eventAt(x, y);
          setTip(hit ? { x, text: `${clockText(hit.t)} · ${eventText(hit)}` } : null);
        }}
        onPointerUp={(event) => {
          drag.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerLeave={() => setTip(null)}
        onWheel={(event) => {
          const [x] = local(event);
          if (event.ctrlKey) {
            const anchor = timeOf(x);
            const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom * (event.deltaY < 0 ? 1.25 : 0.8)));
            const nextSpan = total / zoom;
            const f = (x - NAME_W) / plotW;
            const nextStart = Math.max(0, Math.min(total - nextSpan, anchor - from - f * nextSpan));
            setView({ zoom, start: nextStart });
          } else {
            const shift = (event.deltaY + event.deltaX) * (span / plotW);
            setView((v) => ({ ...v, start: Math.max(0, Math.min(total - span, start - from + shift)) }));
          }
        }}
      />
      {view.zoom > 1 && <span className={s.zoom}>{t.timeline.zoom(Math.round(view.zoom * 10) / 10)}</span>}
      {tip && (
        <span
          className={s.tip}
          style={{ left: Math.min(width - 260, Math.max(NAME_W, tip.x + 8)) }}
          role="tooltip"
        >
          {tip.text}
        </span>
      )}
    </div>
  );
}
