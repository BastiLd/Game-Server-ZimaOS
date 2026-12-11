'use client';

import { useEffect } from 'react';
import { de } from '@/i18n/de';
import { useSystemStore } from '@/state/system';
import s from './extras.module.css';
import { useOsStore } from './store';

const t = de.bluescreen;

/** The blue screen easter egg (PLAN 9.23). Any key restarts with the boot sequence. (Opus 5.5) */
export function BlueScreen() {
  const crashed = useSystemStore((state) => state.crashed);

  useEffect(() => {
    if (!crashed) return undefined;
    useSystemStore.getState().setSaver(false);
    const restart = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      useSystemStore.getState().recover();
      useOsStore.getState().endSession('boot');
    };
    // The key that triggered the crash (Enter in the console) must not restart at once.
    const timer = window.setTimeout(
      () => window.addEventListener('keydown', restart, { capture: true }),
      300,
    );
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', restart, { capture: true });
    };
  }, [crashed]);

  if (!crashed) return null;
  return (
    <div className={s.bsod} role="alertdialog" aria-labelledby="bsod-title" data-bsod="true" tabIndex={-1}>
      <div className={s.bsodInner}>
        <h1 id="bsod-title" className={s.bsodTitle}>
          {t.title}
        </h1>
        <p className={s.bsodCode}>{t.code}</p>
        {t.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p className={s.bsodRestart}>
          {t.restart}
          <span className={s.bsodCursor} aria-hidden="true" />
        </p>
      </div>
    </div>
  );
}
