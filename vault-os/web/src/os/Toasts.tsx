'use client';

import { useEffect, useRef } from 'react';
import { fmtClock } from '@/data/time';
import type { Alarm } from '@/data/types';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { TOAST_MS, useAlarmStore } from '@/state/alarms';
import { Button } from '@/ui';
import { launch } from './launch';
import s from './os.module.css';

const t = de.alarms;

/** One toast: visible for six seconds; the timer pauses while the pointer rests on it. */
function Toast({ alarm }: { alarm: Alarm }) {
  const dismiss = useAlarmStore((state) => state.dismissToast);
  const timer = useRef<number | undefined>(undefined);
  const left = useRef(TOAST_MS);
  const since = useRef(0);

  useEffect(() => {
    const start = (): void => {
      since.current = performance.now();
      timer.current = window.setTimeout(() => dismiss(alarm.id), left.current);
    };
    start();
    return () => window.clearTimeout(timer.current);
  }, [alarm.id, dismiss]);

  const pause = (): void => {
    window.clearTimeout(timer.current);
    left.current = Math.max(600, left.current - (performance.now() - since.current));
  };
  const resume = (): void => {
    window.clearTimeout(timer.current);
    since.current = performance.now();
    timer.current = window.setTimeout(() => dismiss(alarm.id), left.current);
  };
  const first = alarm.fields[0];
  return (
    <div
      className={s.toast}
      role="status"
      data-toast={alarm.id}
      data-toast-level={alarm.level}
      onPointerEnter={pause}
      onPointerLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <div className={s.toastText}>
        <strong className={s.toastTitle}>{alarm.title}</strong>
        <span className={s.toastLine}>
          {fmtClock(alarm.at)} · {t.channel(alarm.channel)}
          {first ? ` · ${first.value}` : ''}
        </span>
      </div>
      <div className={s.toastActions}>
        <Button
          size="small"
          onClick={() => {
            dismiss(alarm.id);
            void launch('alarms', { alarm: alarm.id });
          }}
          data-toast-open="true"
        >
          {t.toast.open}
        </Button>
        <Button
          size="icon"
          aria-label={t.toast.close}
          onClick={() => dismiss(alarm.id)}
          data-toast-close="true"
        >
          ×
        </Button>
      </div>
    </div>
  );
}

/** New alarms as cards above the tray (PLAN 9.22): at most three at a time. */
export function ToastHost() {
  const toasts = useAlarmStore((state) => state.toasts);
  const alarms = useAlarmStore((state) => state.alarms);
  useEffect(() => {
    if (!LIVE) useAlarmStore.getState().hydrate();
  }, []);
  const shown = toasts.flatMap((id) => alarms.filter((alarm) => alarm.id === id));
  if (!shown.length) return null;
  return (
    <div className={s.toasts} aria-label={t.toast.region} data-toasts={shown.length}>
      {shown.map((alarm) => (
        <Toast key={alarm.id} alarm={alarm} />
      ))}
    </div>
  );
}
