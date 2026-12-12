'use client';

import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getApp, type AppId } from '@/apps/registry';
import { Icon, Window, type ResizeDir } from '@/ui';
import { AppFrame, FrameContext, type FrameContextValue } from './AppFrame';
import s from './os.module.css';
import { reducedMotion } from '@/state/prefs';
import { useOsStore, useWindow, type Rect } from './store';

/** Lets a window fly to its taskbar button (or back) in 150 ms (PLAN 9.7). */
function fly(el: HTMLElement, id: string, reverse: boolean): Animation | null {
  if (reducedMotion()) return null;
  const target = document.querySelector(`[data-task="${id}"]`)?.getBoundingClientRect();
  const from = el.getBoundingClientRect();
  if (!target || from.width === 0) return null;
  const small = `translate(${target.left - from.left}px, ${target.top - from.top}px) scale(${target.width / from.width}, ${target.height / from.height})`;
  const frames: Keyframe[] = [
    { transform: 'none', opacity: 1 },
    { transform: small, opacity: 0.35 },
  ];
  const easing = getComputedStyle(el).getPropertyValue('--fly-ease').trim() || 'linear';
  return el.animate(reverse ? frames.reverse() : frames, { duration: 150, easing });
}

const AppBody = memo(function AppBody({
  appId,
  windowId,
  params,
}: {
  appId: AppId;
  windowId: string;
  params: Readonly<Record<string, string>>;
}) {
  const App = getApp(appId).component;
  return <App appId={appId} windowId={windowId} params={params} />;
});

/**
 * (Opus 5.5, part D) Follows one pointer until it is released. The listeners sit on the
 * window, not on the title bar: when the title bar is replaced during a drag (the loading
 * frame of a program gives way to the program, whose title bar is a new element), the
 * pointer capture ends with the old element, but the moves still bubble up to the window.
 */
function follow(pointerId: number, move: (event: PointerEvent) => void): void {
  const onMove = (e: PointerEvent) => {
    if (e.pointerId === pointerId) move(e);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}

/** Shown while the code of a program is still being fetched. */
function FrameFallback() {
  return <AppFrame state="loading" fallback />;
}

function ManagedWindow({ id }: { id: string }) {
  const win = useWindow(id);
  const active = useOsStore((os) => os.activeId === id);
  const area = useOsStore((os) => os.area);
  const ref = useRef<HTMLDivElement>(null);
  const wasMinimized = useRef(false);
  const minimized = win?.minimized ?? false;

  // The minimise animation is purely visual, so it is handled on the DOM node.
  useEffect(() => {
    const el = ref.current;
    if (!el || wasMinimized.current === minimized) return undefined;
    wasMinimized.current = minimized;
    if (!minimized) {
      el.style.display = '';
      fly(el, id, true);
      return undefined;
    }
    const anim = fly(el, id, false);
    if (!anim) {
      el.style.display = 'none';
      return undefined;
    }
    anim.onfinish = () => {
      el.style.display = 'none';
    };
    return () => anim.cancel();
  }, [minimized, id]);

  const onTitlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      const os = useOsStore.getState();
      const current = os.windows.find((item) => item.id === id);
      if (!current || current.maximized) return;
      const start = { px: event.clientX, py: event.clientY, x: current.x, y: current.y };
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event.pointerId, (e) =>
        useOsStore
          .getState()
          .setRect(id, { x: start.x + e.clientX - start.px, y: start.y + e.clientY - start.py }),
      );
    },
    [id],
  );

  const onResizeStart = useCallback(
    (dir: ResizeDir, event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const os = useOsStore.getState();
      const current = os.windows.find((item) => item.id === id);
      if (!current) return;
      const min = getApp(current.appId).minSize;
      const start = {
        px: event.clientX,
        py: event.clientY,
        x: current.x,
        y: current.y,
        w: current.w,
        h: current.h,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event.pointerId, (e) => {
        const bounds = useOsStore.getState().area;
        const dx = e.clientX - start.px;
        const dy = e.clientY - start.py;
        const next: Rect = { x: start.x, y: start.y, w: start.w, h: start.h };
        if (dir.includes('e')) next.w = Math.max(min.w, Math.min(start.w + dx, bounds.w - start.x));
        if (dir.includes('s')) next.h = Math.max(min.h, Math.min(start.h + dy, bounds.h - start.y));
        if (dir.includes('w')) {
          const right = start.x + start.w;
          next.x = Math.max(0, Math.min(start.x + dx, right - min.w));
          next.w = right - next.x;
        }
        if (dir.includes('n')) {
          const bottom = start.y + start.h;
          next.y = Math.max(0, Math.min(start.y + dy, bottom - min.h));
          next.h = bottom - next.y;
        }
        useOsStore.getState().setRect(id, next);
      });
    },
    [id],
  );

  const appId = win?.appId;
  const maximized = win?.maximized ?? false;
  const frame = useMemo<FrameContextValue | null>(() => {
    if (!appId) return null;
    const os = useOsStore.getState();
    return {
      app: getApp(appId),
      windowId: id,
      active,
      maximized,
      onClose: () => os.closeWindow(id),
      onMinimize: () => os.minimizeWindow(id),
      onMaximize: () => os.toggleMaximize(id),
      onTitlePointerDown,
      onResizeStart,
    };
  }, [appId, id, active, maximized, onTitlePointerDown, onResizeStart]);

  if (!win || !frame) return null;
  const rect = maximized
    ? { left: 0, top: 0, width: area.w, height: area.h }
    : { left: win.x, top: win.y, width: win.w, height: win.h };

  return (
    <div
      ref={ref}
      className={s.winHost}
      style={{ ...rect, zIndex: win.z }}
      data-window={id}
      data-active={active ? 'true' : 'false'}
      onPointerDownCapture={() => useOsStore.getState().focusWindow(id)}
      onFocusCapture={() => {
        if (useOsStore.getState().activeId !== id) useOsStore.getState().focusWindow(id);
      }}
    >
      <FrameContext.Provider value={frame}>
        <Suspense fallback={<FrameFallback />}>
          <AppBody appId={win.appId} windowId={id} params={win.params} />
        </Suspense>
      </FrameContext.Provider>
    </div>
  );
}

/** Renders every open window above the desktop. */
export function WindowManager() {
  const ids = useOsStore(useShallow((os) => os.windows.map((win) => win.id)));
  return (
    <>
      {ids.map((id) => (
        <ManagedWindow key={id} id={id} />
      ))}
    </>
  );
}

// Re-exported so programs can build secondary windows with the same look.
export { Icon, Window };
