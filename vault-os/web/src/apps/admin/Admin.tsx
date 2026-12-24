'use client';

import { useState } from 'react';
import { PLAYERS } from '@/config/brand';
import { getProvider, useQuery } from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock, fmtDateTime } from '@/data/time';
import type { AuditEntry, InspectEntry, Vec3 } from '@/data/types';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { secure } from '@/os/dialogs';
import { launch } from '@/os/launch';
import { useAdminStore } from '@/state/admin';
import { logAudit, useAuditStore } from '@/state/audit';
import { pickOnMap } from '@/state/mapPick';
import { useOnline, useRoster } from '@/state/roster';
import { serverIsUp, useServerStore } from '@/state/server';
import { Badge, Button, ListView, NumberStepper, Select, Tabs, TextArea, type Column } from '@/ui';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import { Toggle } from '../shared/Toggle';
import s from './admin.module.css';

const t = de.admin;
const BROADCAST_MAX = 256;
const AXES = ['X', 'Y', 'Z'] as const;

function Command({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      /* no clipboard in this context: the text stays selectable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className={s.command}>
      <span className={s.dim}>{t.command}</span>
      <code className={s.code}>{command}</code>
      <Button
        size="small"
        onClick={() => void copy()}
        aria-label={t.copyAria(command)}
        data-admin-copy={command}
      >
        {copied ? t.copied : t.copy}
      </Button>
    </div>
  );
}

function SwitchCard({
  id,
  title,
  text,
  command,
  on,
  onChange,
  disabled,
}: {
  id: string;
  title: string;
  text: string;
  command: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled: boolean;
}) {
  return (
    <section className={s.card} data-admin-card={id} aria-label={title}>
      <h3 className={s.cardTitle}>{title}</h3>
      <p className={s.cardText}>{text}</p>
      <div className={s.row}>
        <span className={s.dim}>{t.state}</span>
        <Badge tone={on ? 'ok' : 'muted'}>{on ? t.on : t.off}</Badge>
        <span className={s.grow} />
        <Toggle on={on} onChange={onChange} label={title} disabled={disabled} testId={id} />
      </div>
      {disabled ? <p className={s.dim}>{t.serverOffline}</p> : null}
      <Command command={command} />
    </section>
  );
}

function InspectCard() {
  const [pos, setPos] = useState<[number, number, number]>([122, 64, -40]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ at: Vec3; rows: InspectEntry[] } | null>(null);
  const ti = t.inspect;
  const run = (): void => {
    const at: Vec3 = [...pos];
    setBusy(true);
    logAudit(de.audit.inspect, fmtCoords(at));
    void getProvider()
      .inspectBlock(at)
      .then((rows) => setResult({ at, rows }))
      .finally(() => setBusy(false));
  };
  const fromMap = async (): Promise<void> => {
    const block = await pickOnMap('block');
    if (block) setPos((current) => [block.minX, current[1], block.minZ]);
  };
  return (
    <section className={s.card} data-admin-card="inspect" aria-label={ti.title}>
      <h3 className={s.cardTitle}>{ti.title}</h3>
      <p className={s.cardText}>{ti.text}</p>
      <div className={s.row}>
        {AXES.map((axis, i) => (
          <NumberStepper
            key={axis}
            label={axis}
            aria-label={ti.axis(axis)}
            value={pos[i] ?? 0}
            min={-30000}
            max={30000}
            width={66}
            onChange={(value) =>
              setPos((current) => {
                const next: [number, number, number] = [...current];
                next[i] = value;
                return next;
              })
            }
          />
        ))}
      </div>
      <div className={s.row}>
        <Button size="small" onClick={() => void fromMap()} data-admin-inspect-map="true">
          {ti.fromMap}
        </Button>
        <Button size="small" onClick={run} disabled={busy} data-admin-inspect="true">
          {ti.run}
        </Button>
      </div>
      <div aria-live="polite">
        {busy ? (
          <p className={s.dim}>{ti.busy}</p>
        ) : result ? (
          <>
            <p className={s.resultHead} data-admin-inspect-count={result.rows.length}>
              {ti.result(fmtCoords(result.at), result.rows.length)}
            </p>
            {result.rows.length ? (
              <ol className={s.history} aria-label={ti.listAria}>
                {result.rows.map((row) => (
                  <li key={row.at}>
                    <span className={s.mono}>{fmtClock(row.at, true)}</span> <b>{row.player}</b> {row.action}
                    <span className={s.change}> ({ti.change(row.before, row.after)})</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={s.dim}>{ti.empty}</p>
            )}
          </>
        ) : null}
      </div>
      <Command command="/inspect" />
    </section>
  );
}

function Tools() {
  const players = useRoster();
  const online = useOnline();
  const admin = useAdminStore();
  const serverUp = useServerStore((state) => serverIsUp(state.status));
  const [invPlayer, setInvPlayer] = useState<string | null>(null);
  const [watchPlayer, setWatchPlayer] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState<{ card: 'watch' | 'broadcast'; text: string } | null>(null);
  const list = players.data ?? [];
  const live = serverUp ? (online.data?.players ?? []).map((entry) => entry.player) : [];
  const invUuid = invPlayer ?? list.find((p) => p.name === PLAYERS.suspect)?.uuid ?? list[0]?.uuid ?? '';
  const watchUuid = watchPlayer ?? live.find((p) => p.name === PLAYERS.suspect)?.uuid ?? live[0]?.uuid ?? '';
  const watchName = live.find((p) => p.uuid === watchUuid)?.name ?? '';
  const target = online.data?.players.find((entry) => entry.player.uuid === watchUuid);
  const spectating = live.some((p) => p.name === admin.spectating) ? admin.spectating : null;
  const place = target ? `${fmtCoords(target.position)}, ${target.worldLabel}` : '';
  const showOnMap = (): void => {
    if (target?.world === 'world')
      void launch('map', { x: String(target.position[0]), z: String(target.position[2]) });
  };
  const spectate = async (): Promise<void> => {
    if (!(await secure({ action: t.watch.pinSpectate(watchName) }))) return;
    admin.spectate(watchName);
    setNote(null);
    showOnMap();
  };
  const teleport = async (): Promise<void> => {
    if (!(await secure({ action: t.watch.pinTeleport(watchName) }))) return;
    useServerStore.getState().push('info', de.commands.teleported(PLAYERS.admin, watchName));
    logAudit(de.audit.teleported, watchName);
    setNote({ card: 'watch', text: t.watch.teleported(watchName, place) });
  };
  const broadcast = (): void => {
    useServerStore.getState().push('chat', t.broadcast.line(message.trim()));
    logAudit(de.audit.broadcast, message.trim().slice(0, 60));
    setMessage('');
    setNote({ card: 'broadcast', text: t.broadcast.sent(live.length) });
  };
  return (
    <div className={s.grid}>
      <SwitchCard
        id="vanish"
        title={t.vanish.title}
        text={t.vanish.text}
        command="/vanish"
        on={admin.vanish}
        onChange={admin.setVanish}
        disabled={!serverUp}
      />
      <SwitchCard
        id="silentchest"
        title={t.silent.title}
        text={t.silent.text}
        command="/silentchest"
        on={admin.silentChest}
        onChange={admin.setSilentChest}
        disabled={!serverUp}
      />
      <InspectCard />
      <section className={s.card} data-admin-card="inventory" aria-label={t.inventory.title}>
        <h3 className={s.cardTitle}>{t.inventory.title}</h3>
        <p className={s.cardText}>{t.inventory.text}</p>
        <div className={s.row}>
          <Select
            aria-label={t.inventory.playerAria}
            value={invUuid}
            options={list.map((p) => ({ value: p.uuid, label: p.name }))}
            onChange={setInvPlayer}
            width={170}
          />
        </div>
        <div className={s.row}>
          <Button
            size="small"
            disabled={!invUuid}
            onClick={() => void launch('inventory', { player: invUuid })}
            data-admin-inventory="true"
          >
            {t.inventory.open}
          </Button>
        </div>
      </section>
      <section className={s.card} data-admin-card="watch" aria-label={t.watch.title}>
        <h3 className={s.cardTitle}>{t.watch.title}</h3>
        <p className={s.cardText}>{t.watch.text}</p>
        {live.length ? (
          <div className={s.row}>
            <Select
              aria-label={t.watch.playerAria}
              value={watchUuid}
              options={live.map((p) => ({ value: p.uuid, label: p.name }))}
              onChange={setWatchPlayer}
              width={170}
            />
          </div>
        ) : (
          <p className={s.dim}>
            {!serverUp ? t.serverOffline : online.state === 'loading' ? de.common.loading : t.watch.noOne}
          </p>
        )}
        <div className={s.row}>
          <Button
            size="small"
            disabled={!watchName}
            onClick={() => (spectating ? admin.spectate(null) : void spectate())}
            pressed={spectating !== null}
            data-admin-spectate="true"
          >
            {spectating ? t.watch.stop : t.watch.spectate}
          </Button>
          <Button
            size="small"
            disabled={!watchName}
            onClick={() => void teleport()}
            data-admin-teleport="true"
          >
            {t.watch.teleport}
          </Button>
        </div>
        <p className={s.dim} role="status" data-admin-watch-note="true">
          {spectating ? t.watch.watching(spectating) : note?.card === 'watch' ? note.text : ''}
        </p>
      </section>
      <section className={s.card} data-admin-card="broadcast" aria-label={t.broadcast.title}>
        <h3 className={s.cardTitle}>{t.broadcast.title}</h3>
        <p className={s.cardText}>{t.broadcast.text}</p>
        <TextArea
          aria-label={t.broadcast.label}
          rows={3}
          maxLength={BROADCAST_MAX}
          placeholder={t.broadcast.placeholder}
          value={message}
          onChange={(value) => setMessage(value.slice(0, BROADCAST_MAX))}
          data-admin-broadcast="true"
        />
        <div className={s.row}>
          <span className={s.mono} data-admin-counter={message.length}>
            {t.broadcast.counter(message.length, BROADCAST_MAX)}
          </span>
          <span className={s.grow} />
          <Button
            size="small"
            disabled={!message.trim() || !serverUp}
            onClick={broadcast}
            data-admin-send="true"
          >
            {t.broadcast.send}
          </Button>
        </div>
        <p className={s.dim} role="status" data-admin-broadcast-note="true">
          {note?.card === 'broadcast' ? note.text : ''}
        </p>
      </section>
    </div>
  );
}

const auditColumns: Array<Column<AuditEntry>> = [
  {
    key: 'time',
    title: t.audit.colTime,
    width: 150,
    sortValue: (r) => r.at,
    render: (r) => fmtDateTime(r.at),
  },
  { key: 'actor', title: t.audit.colActor, width: 104, sortValue: (r) => r.actor, render: (r) => r.actor },
  {
    key: 'action',
    title: t.audit.colAction,
    wrap: true,
    sortValue: (r) => r.action,
    render: (r) => r.action,
  },
  { key: 'target', title: t.audit.colTarget, wrap: true, render: (r) => r.target ?? t.audit.noTarget },
];

function AuditLog() {
  const fixed = useQuery('audit', (p) => p.listAudit());
  const session = useAuditStore((state) => state.rows);
  const [actor, setActor] = useState('');
  const rows = [...session, ...(fixed.data ?? [])].sort((a, b) => b.at - a.at);
  const actors = [...new Set(rows.map((row) => row.actor))].sort();
  const shown = actor ? rows.filter((row) => row.actor === actor) : rows;
  return (
    <div className={s.audit}>
      <div className={s.row}>
        <Select
          label={t.audit.filter}
          value={actor}
          options={[
            { value: '', label: t.audit.all },
            ...actors.map((name) => ({ value: name, label: name })),
          ]}
          onChange={setActor}
          width={150}
        />
        <span className={s.dim} data-audit-count={shown.length}>
          {t.audit.count(shown.length)}
        </span>
      </div>
      <ListView
        aria-label={t.audit.aria}
        columns={auditColumns}
        rows={shown}
        rowKey={(row) => row.id}
        emptyText={fixed.state === 'loading' ? de.common.loading : t.audit.empty}
        initialSort={{ key: 'time', dir: 'desc' }}
      />
      <p className={s.dim}>{t.audit.note}</p>
    </div>
  );
}

/** ADMIN_TOOLS.exe (PLAN 9.21). */
export default function Admin({ params }: AppWindowProps) {
  const players = useRoster();
  const online = useOnline();
  const [picked, setPicked] = useState<{ from: string; tab: string } | null>(null);
  const asked = params.tab ?? '';
  const tab = picked && picked.from === asked ? picked.tab : asked === 'audit' ? 'audit' : 'tools';
  return (
    <AppFrame
      scroll={false}
      state={combineStates(players.state, online.state)}
      onRetry={() => {
        players.reload();
        online.reload();
      }}
      emptyIcon="admin"
    >
      <div className={s.window}>
        <Tabs
          className={s.tabs}
          value={tab}
          onChange={(id) => setPicked({ from: asked, tab: id })}
          tabs={[
            { id: 'tools', label: t.tabs.tools, content: <Tools /> },
            { id: 'audit', label: t.tabs.audit, content: <AuditLog /> },
          ]}
        />
        <p className={s.footer} data-admin-footer="true">
          {t.footer(PLAYERS.admin)}
        </p>
      </div>
    </AppFrame>
  );
}
