'use client';

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { TRACKER_QUERY } from '@/config/brand';
import { LIVE } from '@/config/live';
import { getProvider, useQuery, type PresenceRow, type PresenceStatus } from '@/data';
import { fmtCoords } from '@/data/format';
import { clock, DAY_MS, dayMs, fmtClock, fmtDate, fmtDuration, toDaySeconds, tryDate } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { showWarning } from '@/os/dialogs';
import { Button, cx, GroupBox, ListView, Radio, TextField, TimeField, type Column } from '@/ui';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import { SkinHead } from '../shared/SkinHead';
import s from './tracker.module.css';

const t = de.tracker;
const DAY_SECONDS = 86400;
const TICKS = Array.from({ length: 13 }, (_, i) => i * 2);

type Mode = 'point' | 'window';
interface Applied {
  dayStart: number;
  mode: Mode;
  /** Seconds since midnight. */
  from: number;
  to: number;
}

const DOT: Record<PresenceStatus, string> = {
  online: s.dotOnline ?? '',
  joined: s.dotJoined ?? '',
  left: s.dotLeft ?? '',
};

function StatusDot({ status }: { status: PresenceStatus }) {
  return <span className={cx(s.dot, DOT[status])} aria-hidden="true" />;
}

export default function Tracker(_props: AppWindowProps) {
  // (Opus 5.6) The time of a real server moves on; what the window opened with stays.
  const [now] = useState(() => getProvider().now());
  const initial: Applied = useMemo(() => {
    const seconds = Math.floor(dayMs(now) / 1000);
    return {
      dayStart: now - dayMs(now),
      mode: 'window',
      from: LIVE ? Math.max(0, seconds - 3600) : toDaySeconds(clock(TRACKER_QUERY.from)),
      to: LIVE ? seconds : toDaySeconds(clock(TRACKER_QUERY.to)),
    };
  }, [now]);
  const [dateText, setDateText] = useState(() => fmtDate(initial.dayStart));
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [fromSec, setFromSec] = useState(initial.from);
  const [toSec, setToSec] = useState(initial.to);
  const [applied, setApplied] = useState<Applied>(initial);
  const trackRef = useRef<HTMLDivElement>(null);

  const from = applied.dayStart + applied.from * 1000;
  const to = applied.dayStart + (applied.mode === 'point' ? applied.from : applied.to) * 1000 + 999;
  const presence = useQuery(`presence:${from}:${to}`, (p) => p.queryPresence(from, to));
  const day = useQuery(`day:${applied.dayStart}`, (p) => p.getPresenceDay(applied.dayStart));

  const draftDay = tryDate(dateText);

  const apply = (next: Partial<Applied> = {}) => {
    if (draftDay === undefined) {
      void showWarning(de.data.invalidDate);
      return;
    }
    const query: Applied = { dayStart: draftDay, mode, from: fromSec, to: toSec, ...next };
    if (query.mode === 'window' && query.to < query.from) {
      void showWarning(t.endBeforeStart);
      return;
    }
    setApplied(query);
  };

  /** Moves the query to a time on the band; a window keeps its length. */
  const moveTo = (seconds: number) => {
    const length = mode === 'window' ? Math.max(0, toSec - fromSec) : 0;
    const start = Math.max(0, Math.min(DAY_SECONDS - 1 - length, Math.round(seconds)));
    setFromSec(start);
    setToSec(start + length);
    apply({ from: start, to: start + length });
  };

  const onBandPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || event.button !== 0) return;
    moveTo(((event.clientX - box.left) / box.width) * DAY_SECONDS);
  };
  const onBandKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowLeft: -60, ArrowRight: 60, PageDown: -3600, PageUp: 3600 };
    const delta = steps[event.key];
    if (event.key === 'Home') moveTo(0);
    else if (event.key === 'End') moveTo(DAY_SECONDS - 1);
    else if (delta !== undefined) moveTo(applied.from + delta);
    else return;
    event.preventDefault();
  };

  const rows = presence.data?.rows ?? [];
  const counts = { online: 0, joined: 0, left: 0 };
  for (const row of rows) counts[row.status] += 1;

  const columns: Array<Column<PresenceRow>> = [
    {
      key: 'player',
      title: t.colPlayer,
      width: '22%',
      sortValue: (row) => row.player.name,
      render: (row) => (
        <span className={s.player}>
          <SkinHead skin={row.player.skin} name={row.player.name} size={16} />
          {row.player.name}
        </span>
      ),
    },
    {
      key: 'status',
      title: t.colStatus,
      width: '13%',
      sortValue: (row) => row.status,
      render: (row) => (
        <span className={s.player} data-status={row.status}>
          <StatusDot status={row.status} />
          {t.status[row.status]}
        </span>
      ),
    },
    {
      key: 'at',
      title: t.colAt,
      width: '15%',
      sortValue: (row) => row.at,
      render: (row) => (row.status === 'online' ? t.since(fmtClock(row.at)) : t.atTime(fmtClock(row.at))),
    },
    {
      key: 'until',
      title: t.colUntil,
      width: '13%',
      sortValue: (row) => row.activeUntil ?? Number.MAX_SAFE_INTEGER,
      render: (row) =>
        row.status === 'left'
          ? de.data.none
          : row.activeUntil === null
            ? de.data.stillOnline
            : fmtClock(row.activeUntil),
    },
    {
      key: 'details',
      title: t.colDetails,
      render: (row) => (
        <span className={s.details}>
          {row.status === 'online'
            ? t.detailOnline(fmtDuration((row.activeUntil ?? now) - row.joinedAt), row.clientVersion)
            : row.status === 'joined'
              ? t.detailJoined(row.spawn ? fmtCoords(row.spawn) : null, row.clientVersion)
              : t.detailLeft(
                  row.lastPosition ? fmtCoords(row.lastPosition) : null,
                  row.leaveReason ?? de.data.unknown,
                )}
        </span>
      ),
    },
  ];

  const header =
    applied.mode === 'window'
      ? t.headerWindow(fmtDate(applied.dayStart), fmtClock(from), fmtClock(to))
      : t.headerPoint(fmtDate(applied.dayStart), fmtClock(from));
  const share = (seconds: number): string => `${(seconds / DAY_SECONDS) * 100}%`;
  const bands = day.data?.bands ?? [];
  const busy = presence.busy || day.busy;

  return (
    <AppFrame
      scroll={false}
      state={combineStates(
        presence.state === 'empty' ? 'ready' : presence.state,
        day.state === 'empty' ? 'ready' : day.state,
      )}
      emptyText={t.empty}
      emptyIcon="tracker"
      onRetry={() => {
        presence.reload();
        day.reload();
      }}
      status={[
        busy ? de.common.loading : de.data.entries(rows.length),
        ...(presence.data ? [t.summary(counts.online, counts.joined, counts.left)] : []),
        LIVE ? live.source : de.data.source,
      ]}
    >
      <div className={s.root}>
        <form
          className={s.query}
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <TextField
            label={t.date}
            inline
            mono
            width={110}
            value={dateText}
            invalid={draftDay === undefined}
            title={draftDay === undefined ? de.data.invalidDate : undefined}
            onChange={setDateText}
            data-tracker-date="true"
          />
          <span className={s.modes} role="radiogroup" aria-label={t.mode}>
            <Radio
              name="tracker-mode"
              label={t.modePoint}
              checked={mode === 'point'}
              onChange={() => setMode('point')}
            />
            <Radio
              name="tracker-mode"
              label={t.modeWindow}
              checked={mode === 'window'}
              onChange={() => setMode('window')}
            />
          </span>
          <TimeField label={mode === 'point' ? t.time : t.from} value={fromSec} onChange={setFromSec} />
          {mode === 'window' ? <TimeField label={t.to} value={toSec} onChange={setToSec} /> : null}
          <Button type="submit" isDefault data-tracker-query="true">
            {t.query}
          </Button>
        </form>
        <h3 className={s.header} data-tracker-header="true">
          {header}
        </h3>
        <ListView
          aria-label={t.list}
          className={s.list}
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.player.uuid}:${row.status}:${row.at}`}
          emptyText={t.empty}
        />
        <GroupBox title={t.bandTitle} className={s.bandBox}>
          {bands.length === 0 ? (
            <p className={s.bandEmpty}>{t.bandEmpty}</p>
          ) : (
            <div className={s.band}>
              <div className={s.axisRow} aria-hidden="true">
                <span className={s.name} />
                <div className={s.axis}>
                  {TICKS.map((hour) => (
                    <span key={hour} className={s.tick} style={{ left: share(hour * 3600) }}>
                      {`${String(hour).padStart(2, '0')}:00`}
                    </span>
                  ))}
                </div>
              </div>
              <div className={s.rows}>
                <div className={s.names}>
                  {bands.map((band) => (
                    <span key={band.player.uuid} className={s.name}>
                      {band.player.name}
                    </span>
                  ))}
                </div>
                <div
                  className={s.tracks}
                  ref={trackRef}
                  role="slider"
                  tabIndex={0}
                  aria-label={t.bandAria}
                  aria-valuemin={0}
                  aria-valuemax={DAY_SECONDS - 1}
                  aria-valuenow={applied.from}
                  aria-valuetext={t.marker(fmtClock(from))}
                  onPointerDown={onBandPointer}
                  onKeyDown={onBandKey}
                  data-tracker-band="true"
                >
                  {bands.map((band) => (
                    <div key={band.player.uuid} className={s.track}>
                      {band.sessions.map((session) => (
                        <span
                          key={session.from}
                          className={cx(s.session, session.open && s.sessionOpen)}
                          title={`${band.player.name}: ${fmtClock(session.from)} – ${session.open ? t.sessionOpen : fmtClock(session.to)}`}
                          style={{
                            left: share((session.from - applied.dayStart) / 1000),
                            width: `max(2px, ${(((session.to - session.from) / DAY_MS) * 100).toFixed(4)}%)`,
                          }}
                        />
                      ))}
                    </div>
                  ))}
                  {applied.mode === 'window' ? (
                    <span
                      className={s.range}
                      style={{ left: share(applied.from), width: share(applied.to - applied.from) }}
                    />
                  ) : null}
                  <span
                    className={s.marker}
                    style={{ left: share(applied.from) }}
                    title={t.marker(fmtClock(from))}
                    data-tracker-marker="true"
                  />
                </div>
              </div>
            </div>
          )}
        </GroupBox>
      </div>
    </AppFrame>
  );
}
