'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { desktopApps, type AppDef, type AppId } from '@/apps/registry';
import { play } from '@/audio/engine';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { ServerMark } from '@/live/Status';
import { useSystemStore } from '@/state/system';
import { Button, ContextMenu, cx, Icon, type MenuEntry } from '@/ui';
import { showProgress } from './dialogs';
import { launch } from './launch';
import s from './os.module.css';
import { askText } from './prompts';
import { AppIcon } from './AppIcon';
import { StatusWidget } from './StatusWidget';
import { useOsStore, type IconPos } from './store';
import { WindowManager } from './WindowManager';

/** Grid of the desktop icons (PLAN 9.5: 90 px wide). */
const CELL = { w: 90, h: 84 } as const;
const ORIGIN = { x: 8, y: 8 } as const;
const DRAG_START = 4;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const rowsFor = (areaH: number): number => Math.max(1, Math.floor((areaH - ORIGIN.y - 4) / CELL.h));
const colsFor = (areaW: number): number => Math.max(1, Math.floor((areaW - ORIGIN.x - 4) / CELL.w));
const cellKey = (pos: IconPos): string => `${pos.col}:${pos.row}`;

function defaultLayout(apps: AppDef[], rows: number): Record<string, IconPos> {
  const layout: Record<string, IconPos> = {};
  apps.forEach((app, i) => {
    layout[app.id] = { col: Math.floor(i / rows), row: i % rows };
  });
  return layout;
}

/** Nearest free cell to `wanted`, searching in growing rings. */
function nearestFree(wanted: IconPos, taken: Set<string>, cols: number, rows: number): IconPos {
  const clamp = (pos: IconPos): IconPos => ({
    col: Math.max(0, Math.min(cols - 1, pos.col)),
    row: Math.max(0, Math.min(rows - 1, pos.row)),
  });
  const start = clamp(wanted);
  if (!taken.has(cellKey(start))) return start;
  for (let ring = 1; ring < cols + rows; ring += 1) {
    for (let dc = -ring; dc <= ring; dc += 1) {
      for (let dr = -ring; dr <= ring; dr += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
        const pos = { col: start.col + dc, row: start.row + dr };
        if (pos.col < 0 || pos.row < 0 || pos.col >= cols || pos.row >= rows) continue;
        if (!taken.has(cellKey(pos))) return pos;
      }
    }
  }
  return start;
}

type Menu = { kind: 'desktop'; x: number; y: number } | { kind: 'icon'; x: number; y: number; appId: AppId };

/** Desktop with the icon grid, the windows above it and the connection banner. */
export function Desktop() {
  const t = de.os.desktop;
  const area = useOsStore((os) => os.area);
  const stored = useOsStore((os) => os.iconPos);
  const names = useOsStore((os) => os.iconNames);
  const disconnected = useOsStore((os) => os.disconnected);
  const widget = useSystemStore((state) => state.widget);
  const ref = useRef<HTMLDivElement>(null);
  const apps = useMemo(() => desktopApps(), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    useOsStore.getState().hydrateIcons();
    useSystemStore.getState().hydrateNotepad();
  }, []);

  /** (Opus 5.6) New name for an icon; the program keeps its own in the start menu. */
  const rename = async (appId: AppId) => {
    const app = apps.find((entry) => entry.id === appId);
    if (!app) return;
    const name = await askText({
      title: t.renameTitle,
      label: t.renameLabel(app.label),
      value: names[appId] ?? app.label,
      confirm: t.rename,
      maxLength: 32,
    });
    if (name !== null) useOsStore.getState().renameIcon(appId, name === app.label ? '' : name);
  };

  // The work area follows the size of the desktop element.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const apply = () => useOsStore.getState().setArea(el.clientWidth, el.clientHeight);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rows = rowsFor(area.h);
  const cols = colsFor(area.w);
  const layout = useMemo(() => {
    const base = defaultLayout(apps, rows);
    const taken = new Set<string>();
    const result: Record<string, IconPos> = {};
    // Stored positions win; an icon that no longer fits moves to the nearest free cell.
    for (const app of apps) {
      const pos = nearestFree(stored[app.id] ?? base[app.id] ?? { col: 0, row: 0 }, taken, cols, rows);
      taken.add(cellKey(pos));
      result[app.id] = pos;
    }
    return result;
  }, [apps, stored, rows, cols]);

  const open = useCallback((appId: AppId) => {
    void launch(appId);
  }, []);

  const onIconPointerDown = (appId: AppId, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const additive = event.ctrlKey || event.metaKey || event.shiftKey;
    const current = selected.includes(appId) ? selected : additive ? [...selected, appId] : [appId];
    setSelected(current);
    const start = { x: event.clientX, y: event.clientY };
    const target = event.currentTarget;
    let moving = false;
    const move = (e: PointerEvent) => {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moving && Math.hypot(dx, dy) < DRAG_START) return;
      if (!moving) {
        moving = true;
        target.setPointerCapture(e.pointerId);
      }
      setDrag({ dx, dy });
    };
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!moving) return;
      // Dropped icons snap to the grid (PLAN 9.5); occupied cells are skipped.
      const dCol = Math.round((e.clientX - start.x) / CELL.w);
      const dRow = Math.round((e.clientY - start.y) / CELL.h);
      if (dCol === 0 && dRow === 0) return;
      const next: Record<string, IconPos> = { ...layout };
      const taken = new Set(
        apps
          .filter((app) => !current.includes(app.id))
          .map((app) => cellKey(layout[app.id] ?? { col: 0, row: 0 })),
      );
      for (const id of current) {
        const from = layout[id];
        if (!from) continue;
        const pos = nearestFree({ col: from.col + dCol, row: from.row + dRow }, taken, cols, rows);
        taken.add(cellKey(pos));
        next[id] = pos;
      }
      useOsStore.getState().setIconPos(next);
      play('folderDrop');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const onBackgroundPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    useOsStore.getState().setStartOpen(false);
    if (event.button !== 0) return;
    setSelected([]);
    const bounds = event.currentTarget.getBoundingClientRect();
    const start = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      const x = e.clientX - bounds.left;
      const y = e.clientY - bounds.top;
      const box: Box = {
        x: Math.min(start.x, x),
        y: Math.min(start.y, y),
        w: Math.abs(x - start.x),
        h: Math.abs(y - start.y),
      };
      setMarquee(box);
      // Every icon whose cell touches the rubber band is selected.
      setSelected(
        apps
          .filter((app) => {
            const pos = layout[app.id];
            if (!pos) return false;
            const ix = ORIGIN.x + pos.col * CELL.w;
            const iy = ORIGIN.y + pos.row * CELL.h;
            return ix < box.x + box.w && ix + CELL.w > box.x && iy < box.y + box.h && iy + CELL.h > box.y;
          })
          .map((app) => app.id),
      );
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      setMarquee(null);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const icon =
      event.target instanceof Element ? event.target.closest<HTMLElement>('[data-desk-icon]') : null;
    const appId = icon?.dataset.deskIcon as AppId | undefined;
    if (appId) {
      setSelected([appId]);
      setMenu({ kind: 'icon', x: event.clientX, y: event.clientY, appId });
    } else if (
      event.target === event.currentTarget ||
      (event.target instanceof Element && event.target.closest('[data-icon-layer]'))
    ) {
      setMenu({ kind: 'desktop', x: event.clientX, y: event.clientY });
    }
  };

  const menuItems: MenuEntry[] =
    menu?.kind === 'icon'
      ? [
          { id: 'open', label: t.open, onSelect: () => open(menu.appId) },
          { id: 'sep', separator: true },
          {
            id: 'properties',
            label: t.properties,
            onSelect: () => void launch('properties', { target: menu.appId }),
          },
          { id: 'rename', label: t.rename, onSelect: () => void rename(menu.appId) },
        ]
      : [
          {
            id: 'arrange',
            label: t.arrange,
            onSelect: () => {
              useOsStore.getState().setIconPos({});
              setSelected([]);
            },
          },
          { id: 'refresh', label: t.refresh, onSelect: () => setRefresh((value) => value + 1) },
          {
            id: 'widget',
            label: de.widget.show,
            checked: widget,
            onSelect: () => useSystemStore.getState().toggleWidget(),
          },
          { id: 'sep', separator: true },
          {
            id: 'properties',
            label: t.properties,
            onSelect: () => void launch('properties', { target: 'desktop' }),
          },
        ];

  return (
    <div ref={ref} className={s.desktop} data-screen="desktop">
      <div
        key={refresh}
        className={cx(s.iconLayer, refresh > 0 && s.iconLayerRefresh)}
        data-icon-layer="true"
        role="group"
        aria-label={t.label}
        onPointerDown={onBackgroundPointerDown}
        onContextMenu={onContextMenu}
      >
        {apps.map((app) => {
          const pos = layout[app.id] ?? { col: 0, row: 0 };
          const isSelected = selected.includes(app.id);
          const moving = drag && isSelected;
          return (
            <button
              key={app.id}
              type="button"
              className={cx(s.deskIcon, isSelected && s.deskIconSelected, moving && s.deskIconMoving)}
              style={{
                left: ORIGIN.x + pos.col * CELL.w,
                top: ORIGIN.y + pos.row * CELL.h,
                transform: moving ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
              }}
              data-desk-icon={app.id}
              onPointerDown={(e) => onIconPointerDown(app.id, e)}
              onDoubleClick={() => open(app.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') open(app.id);
                else if (e.key === 'F2') void rename(app.id);
              }}
              onFocus={() => {
                if (!selected.includes(app.id)) setSelected([app.id]);
              }}
            >
              <AppIcon appId={app.id} icon={app.icon} size={32} />
              <span className={s.deskIconLabel}>{names[app.id] ?? app.label}</span>
            </button>
          );
        })}
        {marquee ? (
          <div
            className={s.marquee}
            style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
          />
        ) : null}
        <StatusWidget />
        <p className={s.watermark} aria-hidden="true">
          {LIVE ? <ServerMark /> : t.watermark}
        </p>
      </div>

      <WindowManager />

      {disconnected ? (
        <div className={s.banner} role="alert" data-banner="disconnected">
          <Icon name="warning" size={16} />
          <span>{de.os.dialogs.disconnected}</span>
          <Button
            size="small"
            onClick={async () => {
              await showProgress(de.os.dialogs.reconnecting, 1200);
              useOsStore.getState().setDisconnected(false);
            }}
          >
            {de.os.dialogs.reconnect}
          </Button>
        </div>
      ) : null}

      {menu ? (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} label={t.label} onClose={() => setMenu(null)} />
      ) : null}
    </div>
  );
}
