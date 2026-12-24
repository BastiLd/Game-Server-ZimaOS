'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  getProvider,
  useQuery,
  type DossierNote,
  type NoteKind,
  type Player,
  type PlayerDossier,
} from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock, fmtClockShort, fmtDate, fmtDateTime, fmtDuration } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { secure } from '@/os/dialogs';
import { openCase } from '@/os/entries';
import { launch } from '@/os/launch';
import { askReason } from '@/os/prompts';
import { logAudit } from '@/state/audit';
import { ban, mute, pardon, useModerationStore, warn } from '@/state/moderation';
import { usePlayersStore } from '@/state/players';
import { useOnline, useRoster } from '@/state/roster';
import { serverIsUp, useServerStore } from '@/state/server';
import {
  Badge,
  Button,
  Checkbox,
  cx,
  Panel,
  Select,
  Table,
  Tabs,
  TextArea,
  TextField,
  type BadgeTone,
  type SelectOption,
} from '@/ui';
import { InventoryView } from '../inventory/InventoryView';
import type { AppWindowProps } from '../registry';
import { SkinHead } from '../shared/SkinHead';
import s from './players.module.css';

const t = de.players;
type Filter = 'all' | 'online' | 'offline' | 'banned' | 'warned';
type Sort = 'name' | 'seen' | 'playtime';

const NOTE_TONE: Record<NoteKind, BadgeTone> = {
  warning: 'warn',
  note: 'info',
  mute: 'muted',
  ban: 'danger',
};

function seenText(player: Player, since: number | null, now: number): string {
  if (since !== null) return t.onlineSince(fmtClockShort(since));
  const minutes = Math.max(0, Math.round((now - player.lastSeenAt) / 60000));
  if (minutes < 60) return t.agoMinutes(minutes);
  if (minutes < 48 * 60) return t.agoHours(Math.round(minutes / 60));
  return t.agoDays(Math.round(minutes / 1440));
}

const playtime = (minutes: number): string => t.hours(Math.floor(minutes / 60), Math.round(minutes % 60));

function Overview({ dossier, up }: { dossier: PlayerDossier; up: boolean }) {
  const o = t.overview;
  const { player } = dossier;
  const watch = usePlayersStore((state) => state.watch[player.uuid]) ?? dossier.watchlist;
  const ipShown = usePlayersStore((state) => state.ipShown[player.uuid]) ?? false;
  const gone = useModerationStore((state) => state.gone[player.name]);
  const online = dossier.online && up && gone === undefined;
  const lastJoin = dossier.sessions[0]?.joinedAt;

  const showIp = async () => {
    if (!(await secure({ action: o.ipAction(player.name) }))) return;
    usePlayersStore.getState().showIp(player.uuid);
    logAudit(de.audit.ipShown, player.name);
  };

  return (
    <div className={s.overview}>
      <dl className={s.facts}>
        <dt>{o.firstJoin}</dt>
        <dd data-dossier="firstJoin">{fmtDate(dossier.firstJoinAt)}</dd>
        <dt>{o.lastJoin}</dt>
        <dd>{lastJoin ? fmtDateTime(lastJoin) : '–'}</dd>
        <dt>{o.lastSeen}</dt>
        <dd>{online ? o.now : fmtDateTime(gone ?? dossier.lastSeenAt)}</dd>
        <dt>{o.playtime}</dt>
        <dd data-dossier="playtime">{playtime(dossier.playtimeMinutes)}</dd>
        <dt>{o.sessions}</dt>
        <dd data-dossier="sessions">{dossier.sessionCount}</dd>
        <dt>{o.client}</dt>
        <dd>{dossier.clientVersion}</dd>
        {online && dossier.onlineSince !== null ? (
          <>
            <dt>{o.currentSession}</dt>
            <dd data-dossier="session">
              {o.sessionValue(
                fmtClock(dossier.onlineSince),
                dossier.spawn ? fmtCoords(dossier.spawn) : '–',
                dossier.clientVersion,
              )}
            </dd>
          </>
        ) : null}
        <dt>{o.lastPlace}</dt>
        <dd className={s.inline}>
          <span data-dossier="place">
            {o.worlds[dossier.lastWorld]} {fmtCoords(dossier.lastPosition)}
          </span>
          <Button
            size="small"
            onClick={() =>
              void launch('map', {
                x: String(dossier.lastPosition[0]),
                z: String(dossier.lastPosition[2]),
                player: player.uuid,
              })
            }
            data-dossier-map="true"
          >
            {o.showOnMap}
          </Button>
        </dd>
        <dt>{o.ip}</dt>
        <dd className={s.inline}>
          <code data-dossier="ip">{ipShown ? dossier.ip : o.ipMasked}</code>
          {ipShown ? null : (
            <Button size="small" onClick={() => void showIp()} data-dossier-ip="true">
              {o.ipShow}
            </Button>
          )}
        </dd>
      </dl>
      <Checkbox
        label={o.watchlist}
        checked={watch}
        onChange={(on) => usePlayersStore.getState().setWatch(player.uuid, on)}
        data-dossier-watch="true"
      />
      <p className={s.hint}>{o.watchlistHelp}</p>
      <p className={s.footer}>{o.footer}</p>
    </div>
  );
}

function Sessions({ dossier, up }: { dossier: PlayerDossier; up: boolean }) {
  const c = t.sessions;
  // (Opus 5.6) Who was thrown out left at that moment, not when the preview started.
  const gone = useModerationStore((state) => state.gone[dossier.player.name]);
  const now = gone ?? getProvider().now();
  return (
    <div className={s.stack}>
      <Table
        head={[c.joined, c.left, c.duration, c.world, c.reason]}
        rows={dossier.sessions.map((row) => {
          const open = row.leftAt === null && up && gone === undefined;
          return [
            fmtDateTime(row.joinedAt),
            row.leftAt !== null ? fmtDateTime(row.leftAt) : open ? '–' : fmtDateTime(now),
            fmtDuration((row.leftAt ?? now) - row.joinedAt),
            t.overview.worlds[row.world],
            row.leftAt !== null || open
              ? c.reasons[row.reason]
              : gone !== undefined
                ? c.reasons.kick
                : t.serverOffline,
          ];
        })}
      />
      <p className={s.hint}>{c.count(dossier.sessions.length, dossier.sessionCount)}</p>
    </div>
  );
}

function Notes({ dossier }: { dossier: PlayerDossier }) {
  const n = t.notes;
  const { player } = dossier;
  const added = usePlayersStore((state) => state.notes[player.uuid]);
  const banned = useModerationStore((state) => state.banned[player.name]) ?? player.banned === true;
  const [text, setText] = useState('');
  const all: DossierNote[] = [...dossier.notes, ...(added ?? [])];

  const add = () => {
    const value = text.trim();
    if (!value) return;
    usePlayersStore.getState().addNote(player.uuid, value);
    logAudit(de.audit.noteAdded, player.name);
    setText('');
  };
  const sanction = async (kind: string) => {
    const answer = await askReason<string>({
      title: n.title(kind, player.name),
      confirm: n.confirm(kind),
      choice:
        kind === n.mute
          ? {
              label: de.prompts.duration,
              value: '1 Stunde',
              options: Object.entries(n.durations).map(([value, label]) => ({ value, label })),
            }
          : undefined,
    });
    if (!answer || !(await secure({ action: n.action(kind, player.name) }))) return;
    if (kind === n.warn) warn(player, answer.reason);
    else if (kind === n.mute) mute(player, answer.choice ?? '', answer.reason);
    else ban(player, answer.reason);
  };
  const lift = async () => {
    if (await secure({ action: n.pardonAction(player.name) })) pardon(player);
  };

  return (
    <div className={s.stack}>
      {all.length === 0 ? <p className={s.hint}>{n.none}</p> : null}
      {all.map((note) => (
        <Panel key={note.id} variant="field" className={s.card} data-note={note.kind}>
          <div className={s.cardHead}>
            <Badge tone={NOTE_TONE[note.kind]}>{n.kinds[note.kind]}</Badge>
            <span className={s.mono}>{fmtDateTime(note.at)}</span>
            <span>{n.by(note.author)}</span>
            {note.caseId ? (
              <Button size="small" onClick={() => void openCase(note.caseId ?? '')}>
                {n.caseLink(note.caseId)}
              </Button>
            ) : null}
          </div>
          <p className={s.cardText}>{note.text}</p>
        </Panel>
      ))}
      <div className={s.form}>
        <TextArea
          label={n.addLabel}
          rows={2}
          value={text}
          onChange={setText}
          placeholder={n.addPlaceholder}
          data-note-text="true"
        />
        <div className={s.row}>
          <Button onClick={add} disabled={text.trim() === ''} data-note-add="true">
            {n.add}
          </Button>
          <span className={s.hint}>{n.local}</span>
        </div>
      </div>
      <div className={s.row}>
        <strong>{n.sanctions}</strong>
        {[n.warn, n.mute, ...(banned ? [] : [n.ban])].map((kind) => (
          <Button key={kind} size="small" danger onClick={() => void sanction(kind)} data-sanction={kind}>
            {kind}
          </Button>
        ))}
        {banned ? (
          <Button size="small" onClick={() => void lift()} data-sanction="pardon">
            {n.pardon}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Cases({ dossier }: { dossier: PlayerDossier }) {
  if (dossier.cases.length === 0) return <p className={s.hint}>{t.cases.none}</p>;
  return (
    <div className={s.stack}>
      {dossier.cases.map((file) => (
        <Panel
          key={file.caseId}
          variant="field"
          className={cx(s.card, s.caseCard)}
          data-case-card={file.caseId}
        >
          <div>
            <strong className={s.mono}>{file.caseId}</strong>
            <div>{file.title}</div>
          </div>
          <Button onClick={() => void openCase(file.caseId)}>{t.cases.open}</Button>
        </Panel>
      ))}
    </div>
  );
}

function Stats({ dossier }: { dossier: PlayerDossier }) {
  const c = t.stats;
  const { days } = dossier.stats;
  const maxMinutes = Math.max(60, ...days.map((d) => d.minutes));
  const figures: Array<[string, number]> = [
    [c.blocksMined, dossier.stats.blocksMined],
    [c.blocksPlaced, dossier.stats.blocksPlaced],
    [c.containersOpened, dossier.stats.containersOpened],
    [c.chatMessages, dossier.stats.chatMessages],
    [c.deaths, dossier.stats.deaths],
  ];
  const maxFigure = Math.max(1, ...figures.map(([, value]) => value));
  return (
    <div className={s.stack}>
      <strong>{c.days}</strong>
      <div className={s.dayChart}>
        <svg
          className={s.daySvg}
          viewBox="0 0 280 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={c.daysAria}
        >
          {[25, 50, 75].map((y) => (
            <line key={y} x1={0} x2={280} y1={y} y2={y} className={s.gridLine} />
          ))}
          {days.map((d, i) => {
            const h = (d.minutes / maxMinutes) * 96;
            return (
              <rect key={d.dayStart} x={i * 20 + 3} y={100 - h} width={14} height={h} className={s.bar}>
                <title>{`${fmtDate(d.dayStart)}: ${c.minutes(d.minutes)}`}</title>
              </rect>
            );
          })}
        </svg>
        <div className={s.dayLabels} aria-hidden="true">
          {days.map((d) => (
            <span key={d.dayStart}>{fmtDate(d.dayStart).slice(0, 3)}</span>
          ))}
        </div>
      </div>
      <strong>{c.figures}</strong>
      <div className={s.figures} role="img" aria-label={c.figuresAria}>
        {figures.map(([label, value]) => (
          <div key={label} className={s.figure} data-figure={label}>
            <span>{label}</span>
            <svg className={s.figureSvg} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
              <rect x={0} y={0} width={100} height={10} className={s.figureTrack} />
              <rect x={0} y={0} width={(value / maxFigure) * 100} height={10} className={s.bar} />
            </svg>
            <span className={s.mono}>{value.toLocaleString('de-DE')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Dossier({ uuid, up, initialTab }: { uuid: string; up: boolean; initialTab?: string }) {
  const dossier = useQuery(
    `dossier:${uuid}`,
    (p) => p.getDossier(uuid),
    (data) => data === null,
  );
  const [tab, setTab] = useState(initialTab ?? 'overview');
  const mods = useModerationStore();
  const [copied, setCopied] = useState(false);
  const data = dossier.data;

  if (dossier.state === 'loading' || !data)
    return (
      <p className={s.hint} role="status">
        {dossier.state === 'loading' ? de.common.loading : t.pick}
      </p>
    );
  const { player } = data;
  const online = data.online && up && mods.gone[player.name] === undefined;
  const banned = mods.banned[player.name] ?? player.banned;
  const warned = mods.warned[player.name] ?? player.warned;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(player.uuid);
    } catch {
      /* no clipboard in this context: the text stays selectable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className={s.dossier} data-dossier-of={player.name}>
      <div className={s.head}>
        <SkinHead skin={player.skin} name={player.name} size={56} />
        <div className={s.headText}>
          <div className={s.headLine}>
            <strong className={s.name}>{player.name}</strong>
            <Badge tone={online ? 'ok' : 'muted'}>{online ? t.status.online : t.status.offline}</Badge>
            {banned ? <Badge tone="danger">{t.status.banned}</Badge> : null}
            {warned ? <Badge tone="warn">{t.status.warned}</Badge> : null}
            <Badge tone="info">{player.role === 'staff' ? t.roleStaff : t.rolePlayer}</Badge>
          </div>
          <div className={s.headLine}>
            <span className={s.hint}>{t.uuid}</span>
            <code className={s.uuid} data-dossier="uuid">
              {player.uuid}
            </code>
            <Button size="small" onClick={() => void copy()} aria-label={t.copyAria} data-dossier-copy="true">
              {copied ? t.copied : t.copy}
            </Button>
          </div>
        </div>
        <div className={s.headAction}>
          {data.personCaseId ? (
            <Button
              onClick={() => void openCase(data.personCaseId ?? '')}
              data-dossier-file={data.personCaseId}
            >
              {t.openFile}
            </Button>
          ) : (
            <span className={s.hint}>{t.noFile}</span>
          )}
        </div>
      </div>
      <Tabs
        className={s.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: t.tabs.overview, content: <Overview dossier={data} up={up} /> },
          {
            id: 'inventory',
            label: t.tabs.inventory,
            content: <InventoryView key={uuid} player={player} embedded />,
          },
          { id: 'sessions', label: t.tabs.sessions, content: <Sessions dossier={data} up={up} /> },
          { id: 'notes', label: t.tabs.notes, content: <Notes dossier={data} /> },
          { id: 'cases', label: t.tabs.cases, content: <Cases dossier={data} /> },
          { id: 'stats', label: t.tabs.stats, content: <Stats dossier={data} /> },
        ]}
      />
    </div>
  );
}

/** SPIELER.exe (PLAN 9.15): the list on the left, the personnel file on the right. */
export default function Players({ params }: AppWindowProps) {
  const players = useRoster();
  const online = useOnline();
  const status = useServerStore((server) => server.status);
  const up = serverIsUp(status);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('name');
  const [picked, setPicked] = useState<{ from: string; uuid: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const now = getProvider().now();

  const since = useMemo(() => {
    const map = new Map<string, number>();
    if (up) for (const row of online.data?.players ?? []) map.set(row.player.uuid, row.since);
    return map;
  }, [online.data, up]);
  const all = useMemo(() => players.data ?? [], [players.data]);
  const counts: Record<Filter, number> = {
    all: all.length,
    online: all.filter((p) => since.has(p.uuid)).length,
    offline: all.filter((p) => !since.has(p.uuid)).length,
    banned: all.filter((p) => p.banned).length,
    warned: all.filter((p) => p.warned).length,
  };
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const rows = all.filter((p) => {
      if (needle && !p.name.toLowerCase().includes(needle)) return false;
      if (filter === 'online') return since.has(p.uuid);
      if (filter === 'offline') return !since.has(p.uuid);
      if (filter === 'banned') return !!p.banned;
      if (filter === 'warned') return !!p.warned;
      return true;
    });
    const seen = (p: Player): number => (since.has(p.uuid) ? Number.MAX_SAFE_INTEGER : p.lastSeenAt);
    return rows.sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name, 'de')
        : sort === 'seen'
          ? seen(b) - seen(a)
          : b.playtimeHours - a.playtimeHours,
    );
  }, [all, search, filter, sort, since]);

  const fromParam = params.player ?? '';
  const wanted = picked && picked.from === fromParam ? picked.uuid : fromParam;
  const selected = all.find((p) => p.uuid === wanted || p.name === wanted)?.uuid ?? null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const index = shown.findIndex((p) => p.uuid === selected);
    const next = shown[Math.min(shown.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)))];
    if (!next) return;
    setPicked({ from: fromParam, uuid: next.uuid });
    listRef.current?.querySelector<HTMLElement>(`[data-player-row="${next.name}"]`)?.focus();
  };

  const sortOptions: Array<SelectOption<Sort>> = [
    { value: 'name', label: t.colName },
    { value: 'seen', label: t.colSeen },
    { value: 'playtime', label: t.colPlaytime },
  ];
  const state = players.state === 'ready' && online.state === 'loading' ? 'loading' : players.state;

  return (
    <AppFrame
      scroll={false}
      state={state}
      onRetry={players.reload}
      emptyIcon="player"
      status={[
        players.data ? t.statusBar(shown.length, all.length) : de.common.loading,
        up ? de.panel.status.online : t.serverOffline,
      ]}
    >
      <div className={s.root}>
        <div className={s.listPane}>
          <TextField
            label={t.search}
            inline
            block
            value={search}
            onChange={setSearch}
            placeholder={t.searchPlaceholder}
            data-players-search="true"
          />
          <div className={s.chips} role="group" aria-label={t.filtersAria}>
            {(['all', 'online', 'offline', 'banned', 'warned'] as const).map((id) => (
              <Button
                key={id}
                size="small"
                pressed={filter === id}
                onClick={() => setFilter(id)}
                data-players-filter={id}
              >
                {t.filters[id](counts[id])}
              </Button>
            ))}
          </div>
          <Select label={t.sortBy} value={sort} options={sortOptions} onChange={setSort} width={150} />
          <div ref={listRef} className={s.list} role="listbox" aria-label={t.listAria} onKeyDown={onKeyDown}>
            {shown.length === 0 ? (
              <p className={s.empty} data-players-empty="true">
                {filter === 'online' && !up ? t.serverOffline : t.none}
              </p>
            ) : (
              shown.map((player, i) => {
                const isSelected = player.uuid === selected;
                const isOnline = since.has(player.uuid);
                return (
                  <div
                    key={player.uuid}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={isSelected || (selected === null && i === 0) ? 0 : -1}
                    className={cx(s.rowItem, isSelected && s.rowSelected)}
                    onClick={() => setPicked({ from: fromParam, uuid: player.uuid })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ')
                        setPicked({ from: fromParam, uuid: player.uuid });
                    }}
                    data-player-row={player.name}
                  >
                    <SkinHead skin={player.skin} name={player.name} size={28} />
                    <span className={s.rowText}>
                      <span className={s.rowTop}>
                        <span
                          className={cx(s.dot, isOnline ? s.dotOn : player.banned ? s.dotBan : s.dotOff)}
                          aria-hidden="true"
                        />
                        <strong>{player.name}</strong>
                        <span className={s.role}>{player.role === 'staff' ? t.roleStaff : t.rolePlayer}</span>
                      </span>
                      <span className={s.rowSub}>
                        {seenText(player, since.get(player.uuid) ?? null, now)} ·{' '}
                        {Math.round(player.playtimeHours)} h
                      </span>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div className={s.filePane}>
          {selected ? (
            <Dossier key={selected} uuid={selected} up={up} initialTab={params.tab} />
          ) : (
            <p className={s.hint}>{t.pick}</p>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
