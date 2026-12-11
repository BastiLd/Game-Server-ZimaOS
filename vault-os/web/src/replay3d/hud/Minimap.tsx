'use client';

// (Opus 5.5) Mini map of REPLAY.exe (PLAN 11.7, P2): 160 x 160 px at the bottom right of
// the viewport, the top view of KARTE.exe with every figure as a dot at the replay time.
// Key K or the entry in the Ebenen menu shows it; Umschalt+H hides it with the rest of the HUD.
import { useEffect, useMemo, useRef } from 'react';
import { useStore } from 'zustand';
import { drawMap, fitView, type LayerId, readColors } from '@/apps/map/draw';
import { useQuery } from '@/data';
import { CASE_DAY_START } from '@/data/time';
import { de } from '@/i18n/de';
import { useTheme } from '@/theme/ThemeProvider';
import type { ReplayEngine } from '../engine';
import m from './minimap.module.css';

const SIZE = 160;
/** The same part of the map as the 2D fallback: everything the case touches. */
const CASE_BOX = { minX: 110, maxX: 160, minZ: -58, maxZ: -4 };

const LAYERS: Record<LayerId, boolean> = {
  live: false,
  tracks: true,
  events: false,
  containers: false,
  trap: false,
  lockdown: true,
  radius: false,
  chunks: false,
  grid: true,
  labels: false,
};

export function Minimap({ engine }: { engine: ReplayEngine }) {
  const on = useStore(engine.store, (ui) => ui.minimap && ui.hud);
  return on ? <MinimapCanvas engine={engine} /> : null;
}

function MinimapCanvas({ engine }: { engine: ReplayEngine }) {
  const theme = useTheme();
  const map = useQuery('map', (p) => p.getMapData());
  const players = useQuery('players', (p) => p.listPlayers());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Ten pictures a second are plenty for dots of a few pixels.
  const step = useStore(engine.store, (ui) => Math.floor(ui.t / 100));
  const hidden = useStore(engine.store, (ui) => ui.hidden);
  const playerMap = useMemo(() => new Map((players.data ?? []).map((p) => [p.uuid, p])), [players.data]);
  const shownTracks = useMemo(
    () =>
      new Set(
        (map.data?.tracks ?? [])
          .filter((track) => !hidden.includes(track.playerName))
          .map((track) => track.playerUuid),
      ),
    [map.data, hidden],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const data = map.data;
    if (!canvas || !ctx || !data) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== SIZE * dpr) {
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
    }
    const css = getComputedStyle(canvas);
    drawMap(ctx, {
      theme,
      data,
      view: fitView(CASE_BOX, SIZE, SIZE, 2),
      width: SIZE,
      height: SIZE,
      dpr,
      layers: LAYERS,
      level: 'surface',
      players: playerMap,
      shownTracks,
      time: CASE_DAY_START + step * 100,
      live: null,
      selectedMarker: null,
      point: null,
      pick: null,
      colors: readColors(canvas),
      fontFamily: css.fontFamily,
      fontSize: 12,
      plans: de.map.plans,
      radiusLabel: de.map.radiusLabel,
      north: de.map.north,
      compact: true,
    });
  }, [map.data, theme, playerMap, shownTracks, step]);

  return (
    <div className={m.minimap} data-minimap>
      <canvas
        ref={canvasRef}
        className={m.canvas}
        style={{ width: SIZE, height: SIZE }}
        role="img"
        aria-label={de.minimap.aria}
      />
    </div>
  );
}
