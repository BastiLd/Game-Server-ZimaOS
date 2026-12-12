'use client';

// Side panel of REPLAY.exe (PLAN 11.8): events, witness radar, players, markers and info.
// (Opus 5.5)
import { type ReactNode, useState } from 'react';
import { useStore } from 'zustand';
import { SkinHead } from '@/apps/shared/SkinHead';
import type { ThemeName } from '@/config/brand';
import type { ReplayEvent, ReplayFilter } from '@/data/types';
import { de } from '@/i18n/de';
import { Button, Select, Tabs, TextField } from '@/ui';
import { SHIELD } from '../fx/materials';
import { itemAt } from '../choreo/state';
import type { RadarRow } from '../choreo/radar';
import { clockText } from '../choreo/time';
import type { PanelTab, RadarRef, ReplayEngine } from '../engine';
import { GAIT_COLORS } from '../timeline/Timeline';
import s from './panels.module.css';

const t = de.replay;
const FILTERS: (ReplayFilter | 'all')[] = ['all', 'item', 'trap', 'lockdown', 'chat'];
const ICON: Record<ReplayEvent['kind'], string> = {
  take: '▣',
  mine: '▼',
  tripwire: '⌁',
  lamp: '✦',
  lever: '⟋',
  door: '▮',
  drop: '↓',
  pickup: '↑',
  pin: '#',
  code: '#',
  lockdown: '⚠',
  server: '!',
  teleport: '→',
  destroy: '✕',
  chat: '…',
  voice: '♪',
};

const fmt = (v: number, digits = 1): string => v.toFixed(digits).replace('.', ',');
const vec = (p: readonly number[]): string => p.map((v) => fmt(v, 2)).join(' / ');

function eventLine(event: ReplayEvent): string {
  if (event.kind === 'chat') return `${event.actor ?? ''}: ${event.text}`;
  if (event.kind === 'voice')
    return `${event.actor ?? ''} ${t.voiceText(Math.round((event.durationMs ?? 0) / 1000), event.listeners ?? [])}`;
  if (event.kind === 'server') return t.serverLine;
  return t.eventText(t.events[event.kind], event.actor);
}

function Events({ engine }: { engine: ReplayEngine }) {
  const filter = useStore(engine.store, (ui) => ui.filter);
  const from = useStore(engine.store, (ui) => ui.from);
  const to = useStore(engine.store, (ui) => ui.to);
  const step = useStore(engine.store, (ui) => Math.floor(ui.t / 100));
  const now = step * 100 + 99;
  const list = engine.data.events.filter(
    (event) => event.t >= from && event.t <= to && (filter === 'all' || event.filter === filter),
  );
  const current = [...list].reverse().find((event) => event.t <= now)?.id;
  return (
    <div className={s.page}>
      <div className={s.chips} role="group" aria-label={t.tabs.events}>
        {FILTERS.map((id) => (
          <Button key={id} size="small" pressed={filter === id} onClick={() => engine.setFilter(id)}>
            {t.filters[id]}
          </Button>
        ))}
      </div>
      <ul className={s.events} data-replay-events>
        {list.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              className={s.event}
              data-current={event.id === current}
              data-event={event.kind}
              onClick={() => engine.seek(event.t)}
              onDoubleClick={() => {
                engine.seek(event.t);
                const actor = event.actor ? engine.figure(event.actor, event.t) : null;
                const at = event.position ?? (actor?.inScene ? ([actor.x, actor.y, actor.z] as const) : null);
                if (at) engine.flyTo([at[0], at[1], at[2]], 6);
              }}
            >
              <span className={s.eventTime}>{clockText(event.t)}</span>
              <span className={s.eventIcon} aria-hidden="true">
                {ICON[event.kind]}
              </span>
              <span className={s.eventText}>{eventLine(event)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function sightText(row: RadarRow): string {
  return row.sightText ?? t.witnesses.sight[row.sight];
}

function Witnesses({ engine, theme }: { engine: ReplayEngine; theme: ThemeName }) {
  const ref = useStore(engine.store, (ui) => ui.radarRef);
  useStore(engine.store, (ui) => `${ui.target}:${Math.floor(ui.t / 250)}`);
  const rows = engine.radar();
  const reference = engine.radarReference();
  const radius = engine.data.radar.radius;
  const size = 280;
  const scale = (size / 2 - 10) / radius;
  const color = (name: string): string => {
    const figure = engine.data.figures.find((entry) => entry.name === name);
    return figure ? (SHIELD[theme][figure.role] ?? '#ffffff') : '#ffffff';
  };
  const inWindow = rows.filter((row) => !row.muted).map((row) => row.name);
  const inRange = rows.filter((row) => !row.muted && row.inVoiceRange).map((row) => row.name);
  return (
    <div className={s.page}>
      <Select<RadarRef>
        label={t.witnesses.reference}
        value={ref}
        width={210}
        options={[
          { value: 'take', label: t.witnesses.take },
          { value: 'drop', label: t.witnesses.drop },
          { value: 'now', label: t.witnesses.now },
        ]}
        onChange={(value) => engine.setRadarRef(value)}
      />
      <svg
        className={s.radar}
        width={size}
        height={size}
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        role="img"
        aria-label={t.witnesses.radarAria}
      >
        {[32, 64, 96, 128].map((r) => (
          <circle key={r} r={r * scale} className={s.ring} />
        ))}
        <circle r={engine.data.voiceRange * scale} className={s.voiceRing} />
        <line x1={0} y1={-size / 2} x2={0} y2={size / 2} className={s.axis} />
        <line x1={-size / 2} y1={0} x2={size / 2} y2={0} className={s.axis} />
        <text x={0} y={-size / 2 + 12} className={s.north}>
          N
        </text>
        <circle r={4} className={s.self} />
        {rows.map((row) => {
          const dx = (row.position[0] - reference.position[0]) * scale;
          const dz = (row.position[2] - reference.position[2]) * scale;
          const r = Math.hypot(dx, dz);
          const k = r > size / 2 - 6 ? (size / 2 - 6) / r : 1;
          return (
            <g key={row.name} opacity={row.muted ? 0.35 : 1} data-radar-dot={row.name}>
              <circle cx={dx * k} cy={dz * k} r={5} fill={color(row.name)} className={s.dot} />
              <text x={dx * k + 7} y={dz * k + 4} className={s.dotLabel}>
                {row.name}
              </text>
            </g>
          );
        })}
      </svg>
      <table className={s.table} data-replay-witnesses={ref}>
        <thead>
          <tr>
            <th scope="col">{t.witnesses.columns.player}</th>
            <th scope="col">{t.witnesses.columns.distance}</th>
            <th scope="col">{t.witnesses.columns.sight}</th>
            <th scope="col">{t.witnesses.columns.status}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={4}>{t.witnesses.none}</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={row.name} data-muted={row.muted} title={row.muted ? t.witnesses.muted : undefined}>
              <td>
                <span className={s.swatch} style={{ background: color(row.name) }} />
                {row.name}
              </td>
              <td>{t.witnesses.blocks(fmt(row.distance))}</td>
              <td>{sightText(row)}</td>
              <td>
                {/* (Opus 5.5) wording of the PLAN 5 tables: ", [IN HÖRWEITE …]" and the note in brackets */}
                {row.status}
                {row.eavesdropper && <span className={s.flag}>, {t.witnesses.eavesdropper}</span>}
                {row.muted && ` (${t.witnesses.mutedNote})`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={s.summary} data-replay-summary>
        {t.witnesses.summary(inWindow, inRange)}
      </p>
    </div>
  );
}

function Players({ engine, theme }: { engine: ReplayEngine; theme: ThemeName }) {
  const hidden = useStore(engine.store, (ui) => ui.hidden);
  const step = useStore(engine.store, (ui) => Math.floor(ui.t / 250));
  const [copied, setCopied] = useState<string | null>(null);
  const time = engine.ui.t;
  const item = itemAt(engine.data, engine.tracks, time);
  void step;
  return (
    <div className={s.page}>
      {engine.data.figures.map((figure) => {
        const pose = engine.figure(figure.name, time);
        const inScene = figure.inScene && pose?.inScene === true;
        const shown = !hidden.includes(figure.name);
        return (
          <article key={figure.name} className={s.card} data-player={figure.name}>
            <header className={s.cardHead}>
              <span className={s.shield} style={{ background: SHIELD[theme][figure.role] ?? '#fff' }} />
              <SkinHead skin={figure.skin} name={figure.name} size={28} />
              <span className={s.cardName}>
                <strong>{figure.name}</strong>
                <small>{t.roles[figure.role]}</small>
              </span>
              {figure.inScene && (
                <Button
                  size="small"
                  pressed={!shown}
                  title={shown ? t.players.hide(figure.name) : t.players.show(figure.name)}
                  aria-label={shown ? t.players.hide(figure.name) : t.players.show(figure.name)}
                  onClick={() => engine.toggleFigure(figure.name)}
                >
                  {shown ? '◉' : '○'}
                </Button>
              )}
            </header>
            <dl className={s.facts}>
              <dt>UUID</dt>
              <dd>
                <code>{`${figure.uuid.slice(0, 8)}…`}</code>{' '}
                <button
                  type="button"
                  className={s.copy}
                  onClick={() => {
                    void navigator.clipboard?.writeText(figure.uuid).catch(() => undefined);
                    setCopied(figure.name);
                  }}
                >
                  {copied === figure.name ? t.players.copied : t.players.copy}
                </button>
              </dd>
              {inScene && pose ? (
                <>
                  <dt>{t.players.position}</dt>
                  <dd>{vec([pose.x, pose.y, pose.z])}</dd>
                  <dt>{t.players.gait}</dt>
                  <dd>{t.gait[pose.gait]}</dd>
                  <dt>{t.players.held}</dt>
                  <dd>
                    {item.state === 'held' && item.holder === figure.name
                      ? `${de.replay.labels.item} (${item.slot ?? ''})`
                      : t.players.nothing}
                  </dd>
                </>
              ) : (
                <dd className={s.note}>{figure.role === 'admin' ? t.players.vanished : t.players.away}</dd>
              )}
            </dl>
            {figure.inScene && (
              <div className={s.cardButtons}>
                <Button size="small" disabled={!inScene} onClick={() => engine.follow(figure.name, 'pov')}>
                  {t.players.pov}
                </Button>
                <Button size="small" disabled={!inScene} onClick={() => engine.follow(figure.name, 'drone')}>
                  {t.players.drone}
                </Button>
                <Button size="small" disabled={!inScene} onClick={() => engine.follow(figure.name, 'marker')}>
                  {t.players.focus}
                </Button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function Markers({ engine }: { engine: ReplayEngine }) {
  useStore(engine.store, (ui) => ui.markers);
  useStore(engine.store, (ui) => `${ui.from}:${ui.to}`);
  const list = engine.allMarkers();
  return (
    <div className={s.page}>
      <p className={s.note}>{t.markers.hint}</p>
      {list.length === 0 && <p>{t.markers.empty}</p>}
      <ul className={s.markers}>
        {list.map((marker) => (
          <li key={marker.id} className={s.marker} data-marker={marker.id}>
            <span className={s.swatch} style={{ background: marker.color }} />
            {marker.own ? (
              <TextField
                label={t.markers.name}
                inline
                width={130}
                value={marker.name}
                onChange={(value) => engine.renameMarker(marker.id, value)}
              />
            ) : (
              <strong>{marker.name}</strong>
            )}
            <span className={s.markerMeta}>
              {clockText(marker.t)} · {vec(marker.position)}
            </span>
            <span className={s.cardButtons}>
              <Button size="small" onClick={() => engine.flyTo(marker.position)}>
                {t.markers.fly}
              </Button>
              {marker.own && (
                <Button size="small" onClick={() => engine.removeMarker(marker.id)}>
                  {t.markers.remove}
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Info({
  engine,
  theme,
  onFullCase,
}: {
  engine: ReplayEngine;
  theme: ThemeName;
  onFullCase: () => void;
}) {
  const from = useStore(engine.store, (ui) => ui.from);
  const to = useStore(engine.store, (ui) => ui.to);
  const d = engine.data;
  const colors = GAIT_COLORS[theme];
  return (
    <div className={s.page}>
      <dl className={s.facts}>
        <dt>{t.info.case}</dt>
        <dd>{d.caseId}</dd>
        <dt>{t.info.window}</dt>
        <dd>{t.info.range(clockText(from), clockText(to))}</dd>
        <dt>{t.info.world}</dt>
        <dd>{t.info.worldName}</dd>
        <dt>{t.info.seed}</dt>
        <dd>{d.seed}</dd>
        <dt>{t.info.sample}</dt>
        <dd>{t.info.sampleValue(d.sampleIntervalMs)}</dd>
        <dt>{t.info.radar}</dt>
        <dd>{t.info.radarValue(d.radar.radius, d.radar.heightWindow, d.voiceRange)}</dd>
        <dt>{t.info.staff}</dt>
        <dd>{t.info.staffValue(d.radar.includeStaff, d.radar.markVanished)}</dd>
      </dl>
      <h3 className={s.heading}>{t.info.legend}</h3>
      <ul className={s.legend}>
        {(['stand', 'sneak', 'walk', 'sprint', 'frozen', 'away'] as const).map((gait) => (
          <li key={gait}>
            <span className={s.swatch} style={{ background: colors[gait] }} />
            {t.gaitLegend[gait]}
          </li>
        ))}
      </ul>
      <p className={s.note}>{t.info.note}</p>
      <Button disabled={from === d.dataFrom && to === d.dataTo} onClick={onFullCase}>
        {t.info.fullCase}
      </Button>
    </div>
  );
}

export function SidePanel({
  engine,
  theme,
  onFullCase,
  world,
}: {
  engine: ReplayEngine;
  theme: ThemeName;
  onFullCase: () => void;
  /** (Opus 5.5) Part C: the WELT area (the window owns the scene build). */
  world?: ReactNode;
}) {
  const tab = useStore(engine.store, (ui) => ui.tab);
  return (
    <Tabs
      className={s.tabs}
      value={tab}
      onChange={(id) => engine.setTab(id as PanelTab)}
      tabs={[
        { id: 'events', label: t.tabs.events, content: <Events engine={engine} /> },
        { id: 'witnesses', label: t.tabs.witnesses, content: <Witnesses engine={engine} theme={theme} /> },
        { id: 'players', label: t.tabs.players, content: <Players engine={engine} theme={theme} /> },
        { id: 'markers', label: t.tabs.markers, content: <Markers engine={engine} /> },
        {
          id: 'info',
          label: t.tabs.info,
          content: <Info engine={engine} theme={theme} onFullCase={onFullCase} />,
        },
        ...(world ? [{ id: 'world', label: t.tabs.world, content: world }] : []),
      ]}
    />
  );
}
