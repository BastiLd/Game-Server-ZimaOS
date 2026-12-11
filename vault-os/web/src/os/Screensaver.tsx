'use client';

import { useEffect, useRef } from 'react';
import { de } from '@/i18n/de';
import { usePrefsStore } from '@/state/prefs';
import { useSystemStore } from '@/state/system';
import { useThemeStore } from '@/theme/store';
import s from './extras.module.css';
import { drawSaver, STILL_MS } from './saver/draw';
import type { Phase } from './store';

/** PLAN 9.23: the screensaver starts after 120 seconds without input. */
export const IDLE_MS = 120_000;
const INPUTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;

/** Starts the screensaver after the idle time on the desktop. (Opus 5.5) */
export function useIdleSaver(phase: Phase): void {
  useEffect(() => {
    // Automated browsers (the Playwright checks and the tour) wait far longer than 120 s for
    // 3D scenes without any input; for them the saver only starts by hand (system.setSaver).
    if (phase !== 'desktop' || navigator.webdriver) return undefined;
    let last = performance.now();
    const touch = () => {
      last = performance.now();
    };
    for (const type of INPUTS) window.addEventListener(type, touch, { capture: true, passive: true });
    const timer = window.setInterval(() => {
      const system = useSystemStore.getState();
      if (system.saver || system.crashed || !usePrefsStore.getState().screensaver) return;
      if (performance.now() - last >= IDLE_MS) system.setSaver(true);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      for (const type of INPUTS) window.removeEventListener(type, touch, { capture: true });
    };
  }, [phase]);
}

/** Full-screen screensaver; any input ends it and is not passed on to the desktop. (Opus 5.5) */
export function Screensaver() {
  const on = useSystemStore((state) => state.saver);
  const theme = useThemeStore((state) => state.theme);
  const reduced = usePrefsStore((state) => state.motionReduced);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!on) return undefined;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return undefined;
    const ratio = theme === 'pixel' ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      el.width = Math.round(window.innerWidth * ratio);
      el.height = Math.round(window.innerHeight * ratio);
    };
    size();
    const start = performance.now();
    let raf = 0;
    const frame = () => {
      drawSaver(ctx, theme, reduced ? STILL_MS : performance.now() - start + 2000, el.width, el.height);
      if (!reduced) raf = window.requestAnimationFrame(frame);
    };
    frame();
    const onResize = () => {
      size();
      if (reduced) frame();
    };
    window.addEventListener('resize', onResize);
    // Pointer jitter right after the start does not end the saver.
    const armed = start + 400;
    const stop = (event: Event) => {
      if (event.type === 'pointermove' && performance.now() < armed) return;
      if (event.type !== 'pointermove') {
        event.preventDefault();
        event.stopPropagation();
      }
      useSystemStore.getState().setSaver(false);
    };
    for (const type of INPUTS) window.addEventListener(type, stop, { capture: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      for (const type of INPUTS) window.removeEventListener(type, stop, { capture: true });
    };
  }, [on, theme, reduced]);

  if (!on) return null;
  return (
    <div className={s.saver} data-saver={theme}>
      <canvas ref={canvas} role="img" aria-label={de.screensaver.aria} />
    </div>
  );
}
