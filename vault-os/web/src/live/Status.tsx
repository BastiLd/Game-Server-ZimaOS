'use client';

import { OS_NAME } from '@/config/brand';
import { fmtDecimal } from '@/data/format';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import x from '@/os/extras.module.css';
import o from '@/os/os.module.css';
import { useSystemStore } from '@/state/system';
import { Led, Panel, Tooltip } from '@/ui';
import { useLiveServer } from './server';

const t = live.tray;

/** Lamp in the tray: is the server there, and does it record? (Opus 5.6) */
export function LiveLamp() {
  const up = useLiveServer((state) => state.up);
  const trouble = useLiveServer((state) => state.server?.recorder.trouble ?? false);
  const count = useLiveServer((state) => state.online?.players.length ?? 0);
  const slots = useLiveServer((state) => state.online?.slots ?? 0);
  const tps = useLiveServer((state) => state.metrics.at(-1)?.tps);
  const tip = !up ? t.tipDown : trouble ? t.tipTrouble : t.tipUp(`${count}/${slots}`, fmtDecimal(tps ?? 0));
  return (
    <Tooltip text={tip}>
      <span
        className={o.db}
        tabIndex={0}
        data-tray="db"
        data-tray-server={!up ? 'down' : trouble ? 'trouble' : 'up'}
      >
        <Led color={up && !trouble ? undefined : 'var(--c-error)'} />
        {!up ? t.down : trouble ? t.trouble : t.up}
      </span>
    </Tooltip>
  );
}

/** Desktop widget "Server-Status" with the numbers of the real server. */
export function LiveWidget() {
  const visible = useSystemStore((state) => state.widget);
  const up = useLiveServer((state) => state.up);
  const count = useLiveServer((state) => state.online?.players.length ?? 0);
  const slots = useLiveServer((state) => state.online?.slots ?? 0);
  const last = useLiveServer((state) => state.metrics.at(-1));
  if (!visible) return null;
  return (
    <Panel
      variant="raised"
      className={x.widget}
      role="status"
      aria-label={de.widget.aria}
      data-widget="server"
    >
      <span className={x.widgetHead}>
        <Led color={up ? 'var(--lamp-online)' : 'var(--lamp-offline)'} />
        {de.widget.title}
      </span>
      <span className={x.widgetRow}>
        <span>{up ? de.widget.online : de.widget.offline}</span>
        <span>{de.widget.players(up ? count : 0, slots)}</span>
      </span>
      <span className={x.widgetRow}>
        <span>{de.widget.tps(fmtDecimal(up ? (last?.tps ?? 0) : 0))}</span>
        <span>{live.panel.ms(fmtDecimal(up ? (last?.mspt ?? 0) : 0))}</span>
      </span>
    </Panel>
  );
}

/** Line at the bottom of the desktop. */
export function ServerMark() {
  const name = useLiveServer((state) => state.server?.name);
  return name ? `${OS_NAME} // ${name}` : OS_NAME;
}
