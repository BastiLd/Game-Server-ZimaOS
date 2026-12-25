'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { InventoryView } from '@/apps/inventory/InventoryView';
import p from '@/apps/players/players.module.css';
import type { AppWindowProps } from '@/apps/registry';
import { SkinHead } from '@/apps/shared/SkinHead';
import { useQuery, type Player } from '@/data';
import { fmtCoords } from '@/data/format';
import { DAY_MS, dayMs, fmtClockShort, fmtDate, fmtDateTime, fmtDuration } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Badge, Button, cx, Select, Table, Tabs, TextField, type SelectOption } from '@/ui';
import { call, pathOf } from './api';
import s from './live.module.css';
import { LogTable } from './LogTable';
import { worldName } from './names';
import { useLiveServer } from './server';
import { serverNow, useRight } from './session';
import type { DossierReply, SessionRow } from './types';
import { useLog } from './useLog';

const t = live.players;
const base = de.players;
type Filter = 'all' | 'online' | 'offline';
type Sort = 'name' | 'seen' | 'playtime';
const DAYS = 14;

function seenText(player: Player, since: number | undefined, now: number): string {
  if (since !== undefined) return base.onlineSince(fmtClockShort(since));
  const minutes = Math.max(0, Math.round((now - player.lastSeenAt) / 60_000));
  if (minutes < 60) return base.agoMinutes(minutes);
  if (minutes < 48 * 60) return base.agoHours(Math.round(minutes / 60));
  return base.agoDays(Math.round(minutes / 1440));
}

/** Playing time per day, today last. */
function perDay(sessions: readonly SessionRow[], now: number): Array<{ dayStart: number; minutes: number }> {
  const today = now - dayMs(now);
  return Array.from({ length: DAYS }, (_, i) => {
    const dayStart = today - (DAYS - 1 - i) * DAY_MS;
    const played = sessions.reduce(
      (sum, row) =>
        sum + Math.max(0, Math.min(row.leftAt ?? now, dayStart + DAY_MS) - Math.max(row.joinedAt, dayStart)),
      0,
    );
    return { dayStart, minutes: Math.round(played / 60_000) };
  });
}

function Deeds({ name }: { name: string }) {
  const log = useLog(`u:${name} a:block,container,entity`);
  const more = () => void launch('admin', { q: `u:${name}` });
  return (
    <div className={s.page} data-live-deeds="true">
      <LogTable
        rows={log.rows}
        label={t.tabs.deeds}
        emptyText={log.busy ? de.common.loading : (log.problem ?? live.protocol.empty)}
        hideWho
      />
      <div className={s.row}>
        <Button size="small" onClick={more}>
          {live.protocol.thisPlayer}
        </Button>
        <span className={s.grow} />
        <Button size="small" disabled={!log.more || log.adding} onClick={() => void log.older()}>
          {live.protocol.older}
        </Button>
      </div>
    </div>
  );
}

function Stats({ dossier }: { dossier: DossierReply }) {
  const [now] = useState(serverNow);
  const days = perDay(dossier.sessions, now);
  const most = Math.max(60, ...days.map((day) => day.minutes));
  const figures: Array<[string, number]> = [
    [t.mined, dossier.figures.mined],
    [t.placed, dossier.figures.placed],
    [t.opened, dossier.figures.opened],
    [t.chatLines, dossier.figures.chat],
    [t.deaths, dossier.figures.deaths],
  ];
  const largest = Math.max(1, ...figures.map(([, value]) => value));
  return (
    <div className={p.stack}>
      <strong>{base.stats.days}</strong>
      <div className={p.dayChart}>
        <svg
          className={p.daySvg}
          viewBox="0 0 280 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={t.daysAria}
        >
          {[25, 50, 75].map((y) => (
            <line key={y} x1={0} x2={280} y1={y} y2={y} className={p.gridLine} />
          ))}
          {days.map((day, i) => {
            const height = (day.minutes / most) * 96;
            return (
              <rect
                key={day.dayStart}
                x={i * 20 + 3}
                y={100 - height}
                width={14}
                height={height}
                className={p.bar}
              >
                <title>{`${fmtDate(day.dayStart)}: ${base.stats.minutes(day.minutes)}`}</title>
              </rect>
            );
          })}
        </svg>
        <div className={p.dayLabels} aria-hidden="true">
          {days.map((day) => (
            <span key={day.dayStart}>{fmtDate(day.dayStart).slice(0, 3)}</span>
          ))}
        </div>
      </div>
      <strong>{t.since}</strong>
      <div className={p.figures}>
        {figures.map(([label, value]) => (
          <div key={label} className={p.figure} data-figure={label}>
            <span>{label}</span>
            <svg className={p.figureSvg} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
              <rect x={0} y={0} width={100} height={10} className={p.figureTrack} />
              <rect x={0} y={0} width={(value / largest) * 100} height={10} className={p.bar} />
            </svg>
            <span className={p.mono}>{value.toLocaleString('de-DE')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Overview({ player, dossier, online }: { player: Player; dossier: DossierReply; online: boolean }) {
  const rollback = useRight('rollback');
  const last = dossier.sessions[0];
  const here = useLiveServer((state) => state.online?.players.find((row) => row.uuid === player.uuid));
  const world = here?.world ?? dossier.lastWorld;
  const place = here ? ([here.x, here.y, here.z] as const) : dossier.lastPosition;
  return (
    <div className={p.overview}>
      <dl className={p.facts}>
        <dt>{t.firstSeen}</dt>
        <dd>{fmtDateTime(player.firstSeenAt)}</dd>
        <dt>{t.lastSeen}</dt>
        <dd data-dossier="lastSeen">{online ? t.now : fmtDateTime(player.lastSeenAt)}</dd>
        <dt>{t.playtime}</dt>
        <dd data-dossier="playtime">{fmtDuration(player.playtimeHours * 3_600_000)}</dd>
        <dt>{t.sessions}</dt>
        <dd data-dossier="sessions">{dossier.sessions.length}</dd>
        <dt>{t.client}</dt>
        <dd>{[last?.version, last?.brand].filter(Boolean).join(', ') || '–'}</dd>
        <dt>{t.lastPlace}</dt>
        <dd className={p.inline}>
          <span data-dossier="place">{place ? `${worldName(world)} ${fmtCoords(place)}` : '–'}</span>
          {place && world ? (
            <Button
              size="small"
              onClick={() =>
                void launch('map', { world, x: String(place[0]), z: String(place[2]), player: player.uuid })
              }
              data-dossier-map="true"
            >
              {t.showOnMap}
            </Button>
          ) : null}
        </dd>
      </dl>
      <div className={s.row}>
        <Button onClick={() => void launch('chat', { player: player.uuid })} data-dossier-chat="true">
          {t.chat}
        </Button>
        {rollback ? (
          <Button
            onClick={() => void launch('rollback', { player: player.name })}
            data-dossier-rollback="true"
          >
            {t.rollback}
          </Button>
        ) : null}
      </div>
      <p className={p.footer}>{t.footer}</p>
    </div>
  );
}

function Dossier({ player, online, initialTab }: { player: Player; online: boolean; initialTab?: string }) {
  const lookup = useRight('lookup');
  const inventory = useRight('inventory');
  const answer = useQuery(`live-dossier:${player.uuid}:${online}`, () =>
    lookup ? call<DossierReply>(pathOf('/player', { player: player.uuid })) : Promise.resolve(null),
  );
  const [tab, setTab] = useState(initialTab ?? 'overview');
  const [copied, setCopied] = useState(false);
  const data = answer.data;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(player.uuid);
    } catch {
      /* no clipboard over plain http: the text stays selectable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const waiting = (
    <p className={p.hint} role="status">
      {!lookup ? t.noRightDeeds : answer.state === 'error' ? live.errors.failed : de.common.loading}
    </p>
  );
  return (
    <div className={p.dossier} data-dossier-of={player.name}>
      <div className={p.head}>
        <SkinHead skin={player.skin} name={player.name} size={56} />
        <div className={p.headText}>
          <div className={p.headLine}>
            <strong className={p.name}>{player.name}</strong>
            <Badge tone={online ? 'ok' : 'muted'}>{online ? base.status.online : base.status.offline}</Badge>
            {player.role === 'staff' ? <Badge tone="info">{t.team}</Badge> : null}
          </div>
          <div className={p.headLine}>
            <span className={p.hint}>{base.uuid}</span>
            <code className={p.uuid} data-dossier="uuid">
              {player.uuid}
            </code>
            <Button size="small" onClick={() => void copy()} aria-label={base.copyAria}>
              {copied ? base.copied : base.copy}
            </Button>
          </div>
        </div>
      </div>
      <Tabs
        className={p.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'overview',
            label: t.tabs.overview,
            content: data ? <Overview player={player} dossier={data} online={online} /> : waiting,
          },
          {
            id: 'inventory',
            label: t.tabs.inventory,
            content: inventory ? (
              <InventoryView key={`${player.uuid}:${online}`} player={player} embedded />
            ) : (
              <p className={p.hint}>{t.noRightInventory}</p>
            ),
          },
          { id: 'deeds', label: t.tabs.deeds, content: lookup ? <Deeds name={player.name} /> : waiting },
          {
            id: 'sessions',
            label: t.tabs.sessions,
            content: data ? (
              <div className={p.stack}>
                <Table
                  head={[
                    base.sessions.joined,
                    base.sessions.left,
                    base.sessions.duration,
                    base.sessions.world,
                    base.sessions.reason,
                  ]}
                  rows={data.sessions
                    .slice(0, 100)
                    .map((row) => [
                      fmtDateTime(row.joinedAt),
                      row.leftAt ? fmtDateTime(row.leftAt) : '–',
                      fmtDuration((row.leftAt ?? serverNow()) - row.joinedAt),
                      worldName(row.world),
                      row.leftAt ? (live.leaving[row.reason ?? ''] ?? row.reason ?? '–') : t.now,
                    ])}
                />
                {data.sessions.length > 100 ? <p className={p.hint}>{t.more(100)}</p> : null}
              </div>
            ) : (
              waiting
            ),
          },
          { id: 'stats', label: t.tabs.stats, content: data ? <Stats dossier={data} /> : waiting },
        ]}
      />
    </div>
  );
}

/** SPIELER.exe on a real server: everybody who was there since VaultLog records. (Opus 5.6) */
export default function Players({ params }: AppWindowProps) {
  const onlineNow = useLiveServer((state) => state.online?.players);
  const signature = (onlineNow ?? []).map((row) => row.uuid).join();
  const players = useQuery(
    `live-players:${signature}`,
    (provider) => provider.listPlayers(),
    (list) => list.length === 0,
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('seen');
  const [picked, setPicked] = useState<{ from: string; uuid: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(serverNow()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const since = useMemo(() => new Map((onlineNow ?? []).map((row) => [row.uuid, row.since])), [onlineNow]);
  const all = useMemo(() => players.data ?? [], [players.data]);
  const present = all.filter((player) => since.has(player.uuid)).length;
  const counts: Record<Filter, number> = { all: all.length, online: present, offline: all.length - present };
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const seen = (player: Player): number =>
      since.has(player.uuid) ? Number.MAX_SAFE_INTEGER : player.lastSeenAt;
    return all
      .filter((player) => player.name.toLowerCase().includes(needle))
      .filter((player) => filter === 'all' || since.has(player.uuid) === (filter === 'online'))
      .sort((a, b) =>
        sort === 'playtime'
          ? b.playtimeHours - a.playtimeHours
          : (sort === 'seen' ? seen(b) - seen(a) : 0) || a.name.localeCompare(b.name, 'de'),
      );
  }, [all, search, filter, sort, since]);

  const asked = params.player ?? '';
  const wanted = picked && picked.from === asked ? picked.uuid : asked;
  const selected = all.find((player) => player.uuid === wanted || player.name === wanted) ?? null;
  const pick = (uuid: string) => setPicked({ from: asked, uuid });
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = shown.findIndex((player) => player.uuid === selected?.uuid);
    const next = shown[Math.min(shown.length - 1, Math.max(0, index + step))];
    if (!next) return;
    pick(next.uuid);
    listRef.current?.querySelector<HTMLElement>(`[data-player-row="${next.name}"]`)?.focus();
  };
  const sorts: Array<SelectOption<Sort>> = [
    { value: 'seen', label: base.colSeen },
    { value: 'name', label: base.colName },
    { value: 'playtime', label: base.colPlaytime },
  ];

  return (
    <AppFrame
      scroll={false}
      state={players.state}
      onRetry={players.reload}
      emptyIcon="player"
      emptyText={t.none}
      status={[players.data ? t.statusBar(shown.length, all.length) : de.common.loading, live.source]}
    >
      <div className={p.root}>
        <div className={p.listPane}>
          <TextField
            label={base.search}
            inline
            block
            value={search}
            onChange={setSearch}
            placeholder={base.searchPlaceholder}
            data-players-search="true"
          />
          <div className={p.chips} role="group" aria-label={base.filtersAria}>
            {(['all', 'online', 'offline'] as const).map((id) => (
              <Button
                key={id}
                size="small"
                pressed={filter === id}
                onClick={() => setFilter(id)}
                data-players-filter={id}
              >
                {base.filters[id](counts[id])}
              </Button>
            ))}
          </div>
          <Select label={base.sortBy} value={sort} options={sorts} onChange={setSort} width={150} />
          <div
            ref={listRef}
            className={p.list}
            role="listbox"
            aria-label={base.listAria}
            onKeyDown={onKeyDown}
          >
            {shown.length === 0 ? <p className={p.empty}>{base.none}</p> : null}
            {shown.map((player, i) => {
              const chosen = player.uuid === selected?.uuid;
              return (
                <div
                  key={player.uuid}
                  role="option"
                  aria-selected={chosen}
                  tabIndex={chosen || (!selected && i === 0) ? 0 : -1}
                  className={cx(p.rowItem, chosen && p.rowSelected)}
                  onClick={() => pick(player.uuid)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') pick(player.uuid);
                  }}
                  data-player-row={player.name}
                >
                  <SkinHead skin={player.skin} name={player.name} size={28} />
                  <span className={p.rowText}>
                    <span className={p.rowTop}>
                      <span
                        className={cx(p.dot, since.has(player.uuid) ? p.dotOn : p.dotOff)}
                        aria-hidden="true"
                      />
                      <strong>{player.name}</strong>
                      {player.role === 'staff' ? <span className={p.role}>{t.team}</span> : null}
                    </span>
                    <span className={p.rowSub}>
                      {seenText(player, since.get(player.uuid), now)} ·{' '}
                      {fmtDuration(player.playtimeHours * 3_600_000)}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className={p.filePane}>
          {selected ? (
            <Dossier
              key={selected.uuid}
              player={selected}
              online={since.has(selected.uuid)}
              initialTab={params.tab}
            />
          ) : (
            <p className={p.hint}>{base.pick}</p>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
