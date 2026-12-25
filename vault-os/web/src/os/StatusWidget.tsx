'use client';

import { useEffect } from 'react';
import { LIVE } from '@/config/live';
import { fmtDecimal } from '@/data/format';
import { de } from '@/i18n/de';
import { LiveWidget } from '@/live/Status';
import { unreadCount, useAlarmStore } from '@/state/alarms';
import { useServerStore } from '@/state/server';
import { useSystemStore } from '@/state/system';
import { Led, Panel } from '@/ui';
import s from './extras.module.css';

const t = de.widget;

/** Desktop widget "Server-Status" (PLAN 9.23, optional): lamp, players, TPS, alarms. (Opus 5.5) */
function PreviewWidget() {
  const visible = useSystemStore((state) => state.widget);
  const status = useServerStore((server) => server.status);
  const info = useServerStore((server) => server.info);
  const tps = useServerStore((server) => server.metrics[server.metrics.length - 1]?.tps ?? 0);
  const alarms = useAlarmStore(unreadCount);

  useEffect(() => {
    if (visible) void useServerStore.getState().hydrate();
  }, [visible]);

  if (!visible) return null;
  const up = status !== 'offline' && status !== 'crashed';
  return (
    <Panel variant="raised" className={s.widget} role="status" aria-label={t.aria} data-widget="server">
      <span className={s.widgetHead}>
        <Led color={up ? 'var(--lamp-online)' : 'var(--lamp-offline)'} />
        {t.title}
      </span>
      <span className={s.widgetRow}>
        <span>{up ? t.online : t.offline}</span>
        <span>{t.players(up ? (info?.online.length ?? 0) : 0, info?.slots ?? 0)}</span>
      </span>
      <span className={s.widgetRow}>
        <span>{t.tps(fmtDecimal(up ? tps : 0))}</span>
        <span>{t.alarms(alarms)}</span>
      </span>
    </Panel>
  );
}

export const StatusWidget = LIVE ? LiveWidget : PreviewWidget;
