'use client';

// 2D fallback of REPLAY.exe (PLAN 11.9): without WebGL 2, or after three failed context
// restores, the viewport shows the top view of KARTE.exe at the replay time with the
// figures and their tracks. Timeline, transport and side panel keep working. (Opus 5.5)
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { drawMap, fitView, type LayerId, readColors } from '@/apps/map/draw';
import { useQuery } from '@/data';
import { CASE_DAY_START } from '@/data/time';
import { de } from '@/i18n/de';
import { useTheme } from '@/theme/ThemeProvider';
import type { ReplayEngine } from '../engine';
import s from './fallback.module.css';

const LAYERS: Record<LayerId, boolean> = {
  live: false,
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

export function Fallback2D({ engine }: { engine: ReplayEngine }) {
  const theme = useTheme();
  const map = useQuery('map', (p) => p.getMapData());
  const players = useQuery('players', (p) => p.listPlayers());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const step = useStore(engine.store, (ui) => Math.floor(ui.t / 50));
  const playerMap = useMemo(() => new Map((players.data ?? []).map((p) => [p.uuid, p])), [players.data]);
  const shownTracks = useMemo(
    () => new Set((map.data?.tracks ?? []).map((track) => track.playerUuid)),
    [map.data],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) });
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const data = map.data;
    if (!canvas || !ctx || !data || !size.w || !size.h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== size.w * dpr || canvas.height !== size.h * dpr) {
      canvas.width = size.w * dpr;
      canvas.height = size.h * dpr;
    }
    const css = getComputedStyle(canvas);
    drawMap(ctx, {
      theme,
      data,
      view: fitView({ minX: 110, maxX: 160, minZ: -58, maxZ: -4 }, size.w, size.h),
      width: size.w,
      height: size.h,
      dpr,
      layers: LAYERS,
      level: 'surface',
      players: playerMap,
      shownTracks,
      time: CASE_DAY_START + step * 50,
      live: null,
      selectedMarker: null,
      point: null,
      pick: null,
      colors: readColors(canvas),
      fontFamily: css.fontFamily,
      fontSize: Math.max(theme === 'pixel' ? 14 : 12, Math.round(parseFloat(css.fontSize) || 12)),
      plans: de.map.plans,
      radiusLabel: de.map.radiusLabel,
      north: de.map.north,
    });
  }, [map.data, size, theme, playerMap, shownTracks, step]);

  return (
    <div ref={wrapRef} className={s.fallback} data-replay-fallback>
      <canvas
        ref={canvasRef}
        className={s.canvas}
        style={{ width: size.w, height: size.h }}
        aria-label={de.replay.states.no3d}
      />
      <p className={s.banner} role="status">
        {de.replay.states.no3d}
      </p>
    </div>
  );
}
