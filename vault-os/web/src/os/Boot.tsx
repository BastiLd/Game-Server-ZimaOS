'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { play } from '@/audio/engine';
import { OS_NAME } from '@/config/brand';
import { de } from '@/i18n/de';
import { useTheme } from '@/theme/ThemeProvider';
import { cx, Icon, ProgressBar } from '@/ui';
import s from './os.module.css';

const BIOS_MS = 3200;
const TOTAL_MS = 6000;
const MEMORY_FROM = 250;
const MEMORY_TO = 1650;

interface Line {
  at: number;
  text: string;
  tone?: 'dim' | 'accent';
  memory?: boolean;
}

const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
};

/** "Press any key" screen: the first interaction also unlocks the audio context (PLAN 7). */
export function PowerScreen({ text, hint, onStart }: { text: string; hint?: string; onStart: () => void }) {
  useEffect(() => {
    const start = (event: Event) => {
      event.preventDefault();
      onStart();
    };
    window.addEventListener('keydown', start);
    window.addEventListener('pointerdown', start);
    return () => {
      window.removeEventListener('keydown', start);
      window.removeEventListener('pointerdown', start);
    };
  }, [onStart]);
  return (
    <div className={cx(s.boot, s.bootCenter)} data-screen="power">
      {hint ? <p className={s.bootDim}>{hint}</p> : null}
      <p className={s.bootBlink}>{text}</p>
    </div>
  );
}

/** BIOS text and start logo, about 6 s, any key skips (PLAN 9.1). */
export function Boot({ onDone }: { onDone: () => void }) {
  const t = de.os.boot;
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [elapsed, setElapsed] = useState(0);
  const finished = useRef(false);

  // The pixel theme shows the same messages as a DOS session with a prompt.
  const lines = useMemo<Line[]>(() => {
    const dos = theme === 'pixel';
    return [
      ...(dos ? [{ at: 0, text: t.dosBios, tone: 'accent' as const }] : []),
      { at: dos ? 150 : 0, text: t.biosTitle, tone: 'accent' as const },
      { at: dos ? 150 : 0, text: t.biosVendor, tone: 'dim' as const },
      { at: MEMORY_FROM, text: t.memLabel, memory: true },
      { at: 1900, text: t.deviceKeys, tone: 'dim' as const },
      { at: 2200, text: t.deviceDisk },
      { at: 2550, text: t.deviceNet },
      { at: 2900, text: dos ? t.dosStart : t.starting, tone: 'accent' as const },
    ];
  }, [theme, t]);

  useEffect(() => {
    play('boot');
    const started = performance.now();
    const id = window.setInterval(() => setElapsed(performance.now() - started), 50);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const skip = (event: Event) => {
      event.preventDefault();
      if (finished.current) return;
      finished.current = true;
      onDone();
    };
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [onDone]);

  // With reduced motion both parts are still frames and the sequence is shorter.
  const biosMs = reduced ? 1200 : BIOS_MS;
  const totalMs = reduced ? 2600 : TOTAL_MS;
  useEffect(() => {
    if (elapsed >= totalMs && !finished.current) {
      finished.current = true;
      onDone();
    }
  }, [elapsed, totalMs, onDone]);

  if (elapsed >= biosMs) {
    return (
      <div className={cx(s.boot, s.bootLogo)} data-screen="logo">
        <Icon name="start" size={128} />
        <h1 className={s.logoName}>{OS_NAME}</h1>
        <p className={s.logoLine}>{t.logoLine}</p>
        <div className={s.logoBar}>
          {reduced ? (
            <ProgressBar value={60} label={t.logoWait} width={260} />
          ) : (
            <ProgressBar label={t.logoWait} width={260} />
          )}
        </div>
        <p className={s.logoWait}>{t.logoWait}</p>
      </div>
    );
  }

  const memory = reduced
    ? 640
    : Math.min(640, Math.max(0, Math.floor(((elapsed - MEMORY_FROM) / (MEMORY_TO - MEMORY_FROM)) * 40) * 16));
  return (
    <div className={cx(s.boot, s.bootBios)} data-screen="bios">
      {lines
        .filter((line) => reduced || elapsed >= line.at)
        .map((line) => (
          <p
            key={line.text}
            className={cx(
              s.bootLine,
              line.tone === 'dim' && s.bootDim,
              line.tone === 'accent' && s.bootAccent,
            )}
          >
            {line.text}
            {line.memory ? (
              <>
                {' '}
                {t.memValue(memory)} {memory >= 640 ? <span className={s.bootAccent}>{t.memOk}</span> : null}
              </>
            ) : null}
          </p>
        ))}
      <p className={s.bootLine}>
        <span className={s.bootCursor} aria-hidden="true" />
      </p>
      <p className={s.bootSkip}>{t.skip}</p>
    </div>
  );
}
