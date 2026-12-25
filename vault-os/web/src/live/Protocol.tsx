'use client';

import { useState, type FormEvent } from 'react';
import type { AppWindowProps } from '@/apps/registry';
import { useQuery } from '@/data';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Badge, Button, Icon, ListView, NumberStepper, Select, Tabs, TextField } from '@/ui';
import { call, pathOf } from './api';
import s from './live.module.css';
import { hasPlace, LogTable, rowKey } from './LogTable';
import { worldName } from './names';
import { useLiveServer } from './server';
import { useRight } from './session';
import type { AuditRow, LogPage, LogRow } from './types';
import { useLog } from './useLog';

const t = live.protocol;

/** What to do with the chosen entry: see the place, or go on from the person or the block. */
function RowActions({
  row,
  onQuery,
  onBlock,
}: {
  row: LogRow | null;
  onQuery?: (query: string) => void;
  onBlock?: (row: LogRow) => void;
}) {
  const place = row && hasPlace(row) ? row : null;
  return (
    <>
      <Button
        size="small"
        disabled={!place}
        onClick={() =>
          place &&
          void launch('map', {
            world: place.world,
            x: String(place.x),
            z: String(place.z),
            at: String(place.at),
          })
        }
        data-log-map="true"
      >
        {t.onMap}
      </Button>
      {onBlock ? (
        <Button size="small" disabled={!place} onClick={() => row && onBlock(row)} data-log-block="true">
          {t.thisBlock}
        </Button>
      ) : null}
      {onQuery ? (
        <Button
          size="small"
          disabled={!row?.player}
          onClick={() => row?.player && onQuery(`u:${row.player}`)}
          data-log-player="true"
        >
          {t.thisPlayer}
        </Button>
      ) : null}
    </>
  );
}

function SearchPage({
  query,
  onQuery,
  onBlock,
}: {
  query: string;
  onQuery: (query: string) => void;
  onBlock: (row: LogRow) => void;
}) {
  const [text, setText] = useState(query);
  const [selected, setSelected] = useState<LogRow | null>(null);
  const log = useLog(query);
  const run = (next: string) => {
    setText(next);
    setSelected(null);
    if (next.trim() === query) log.reload();
    else onQuery(next.trim());
  };
  return (
    <div className={s.page} data-protocol="search">
      <form
        className={s.row}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          run(text);
        }}
      >
        <span className={s.line}>
          <TextField
            label={t.query}
            inline
            block
            mono
            value={text}
            placeholder={t.placeholder}
            onChange={setText}
            spellCheck={false}
            invalid={log.problem !== null}
            data-protocol-query="true"
          />
        </span>
        <Button type="submit" isDefault data-protocol-run="true">
          {t.run}
        </Button>
      </form>
      <div className={s.presets}>
        <span className={s.dim}>{t.quick}</span>
        {t.presets.map((preset) => (
          <Button
            key={preset.q}
            size="small"
            pressed={query === preset.q}
            onClick={() => run(preset.q)}
            data-protocol-preset={preset.q}
          >
            {preset.label}
          </Button>
        ))}
      </div>
      <p className={s.dim}>{t.help}</p>
      {log.problem ? (
        <p className={s.problem} role="alert" data-protocol-problem="true">
          <Icon name="warning" size={16} /> {log.problem}
        </p>
      ) : null}
      <LogTable
        rows={log.rows}
        label={t.listAria}
        emptyText={log.busy ? de.common.loading : t.empty}
        selected={selected ? rowKey(selected) : null}
        onSelect={setSelected}
      />
      <div className={s.row}>
        <RowActions row={selected} onQuery={run} onBlock={onBlock} />
        <span className={s.grow} />
        <span className={s.dim} role="status" data-protocol-count={log.busy ? undefined : log.rows.length}>
          {log.busy ? de.common.loading : t.count(log.rows.length, log.more)}
        </span>
        <Button size="small" disabled={!log.more || log.adding} onClick={() => void log.older()}>
          {t.older}
        </Button>
      </div>
    </div>
  );
}

interface Spot {
  world: string;
  x: number;
  y: number;
  z: number;
}

function BlockPage({ initial }: { initial: Spot | null }) {
  const worlds = useLiveServer((state) => state.server?.worlds) ?? [];
  const first = worlds[0]?.name ?? 'world';
  const [spot, setSpot] = useState<Spot>(initial ?? { world: '', x: 0, y: 64, z: 0 });
  const [asked, setAsked] = useState<Spot | null>(initial);
  const [selected, setSelected] = useState<LogRow | null>(null);
  const world = spot.world || first;
  const answer = useQuery(`block:${JSON.stringify(asked)}`, () =>
    asked ? call<LogPage>(pathOf('/block', { ...asked })) : Promise.resolve({ rows: [], more: false }),
  );
  const names = worlds.map((one) => one.name);
  if (!names.includes(world)) names.unshift(world);
  return (
    <div className={s.page} data-protocol="block">
      <p className={s.dim}>{t.blockIntro}</p>
      <form
        className={s.row}
        onSubmit={(event) => {
          event.preventDefault();
          setSelected(null);
          setAsked({ ...spot, world });
          answer.reload();
        }}
      >
        <Select
          label={t.world}
          value={world}
          options={names.map((name) => ({ value: name, label: worldName(name) }))}
          onChange={(name) => setSpot({ ...spot, world: name })}
          width={130}
        />
        {(['x', 'y', 'z'] as const).map((axis) => (
          <NumberStepper
            key={axis}
            label={t[axis]}
            value={spot[axis]}
            onChange={(value) => setSpot({ ...spot, [axis]: Math.round(value) })}
            min={-30_000_000}
            max={30_000_000}
            width={92}
          />
        ))}
        <Button type="submit" isDefault data-protocol-look="true">
          {t.look}
        </Button>
      </form>
      <LogTable
        rows={answer.data?.rows ?? []}
        label={t.listAria}
        emptyText={
          !asked
            ? ''
            : answer.busy
              ? de.common.loading
              : answer.state === 'error'
                ? (live.errors.failed ?? '')
                : t.empty
        }
        selected={selected ? rowKey(selected) : null}
        onSelect={setSelected}
      />
      <div className={s.row}>
        <RowActions row={selected} />
      </div>
    </div>
  );
}

function AuditPage() {
  const audit = useQuery('live-audit', () => call<AuditRow[]>('/audit'));
  return (
    <div className={s.page} data-protocol="audit">
      <p className={s.dim}>{t.auditIntro}</p>
      <ListView<AuditRow>
        aria-label={t.tabs.audit}
        className={s.grow}
        rows={audit.data ?? []}
        rowKey={(row) => String(row.id)}
        emptyText={audit.busy ? de.common.loading : t.empty}
        columns={[
          {
            key: 'at',
            title: t.auditColumns.at,
            width: 160,
            sortValue: (row) => row.at,
            render: (row) => <span className={s.mono}>{fmtDateTime(row.at)}</span>,
          },
          {
            key: 'who',
            title: t.auditColumns.who,
            width: 120,
            sortValue: (row) => row.actor ?? '',
            render: (row) => row.actor ?? '–',
          },
          {
            key: 'what',
            title: t.auditColumns.what,
            width: 210,
            sortValue: (row) => t.actions[row.action] ?? row.action,
            render: (row) => (
              <span className={s.what}>
                <span>{t.actions[row.action] ?? row.action}</span>
                {row.ok ? null : <Badge tone="danger">{t.refused}</Badge>}
              </span>
            ),
          },
          {
            key: 'target',
            title: t.auditColumns.target,
            wrap: true,
            render: (row) => row.about ?? (row.target === 'locked' ? t.lockedOut : (row.target ?? '')),
          },
        ]}
      />
      <div className={s.row}>
        <Button size="small" onClick={audit.reload}>
          {de.os.desktop.refresh}
        </Button>
      </div>
    </div>
  );
}

/** ADMIN_TOOLS.exe on a real server: the log, one block, and who looked something up. (Opus 5.6) */
export default function Protocol({ params }: AppWindowProps) {
  const lookup = useRight('lookup');
  const admin = useRight('admin');
  const asked = JSON.stringify(params);
  const [view, setView] = useState<{ from: string; tab: string; spot: Spot | null } | null>(null);
  const [search, setSearch] = useState<{ from: string; query: string } | null>(null);
  const start = params.q ?? 't:1d u:*';
  const fromParams: Spot | null =
    params.block && params.world
      ? { world: params.world, x: Number(params.x), y: Number(params.y), z: Number(params.z) }
      : null;
  const now = view && view.from === asked ? view : null;
  const tab = now?.tab ?? (fromParams ? 'block' : lookup ? 'search' : 'audit');
  const spot = now?.spot ?? fromParams;
  return (
    <AppFrame scroll={false} status={[live.source]}>
      <div className={s.fill}>
        <Tabs
          className={s.grow}
          value={tab}
          onChange={(id) => setView({ from: asked, tab: id, spot })}
          tabs={[
            ...(lookup
              ? [
                  {
                    id: 'search',
                    label: t.tabs.search,
                    content: (
                      <SearchPage
                        key={start}
                        query={search && search.from === start ? search.query : start}
                        onQuery={(query) => setSearch({ from: start, query })}
                        onBlock={(row) =>
                          hasPlace(row) &&
                          setView({
                            from: asked,
                            tab: 'block',
                            spot: { world: row.world, x: row.x, y: row.y, z: row.z },
                          })
                        }
                      />
                    ),
                  },
                  {
                    id: 'block',
                    label: t.tabs.block,
                    content: <BlockPage key={JSON.stringify(spot)} initial={spot} />,
                  },
                ]
              : []),
            ...(admin ? [{ id: 'audit', label: t.tabs.audit, content: <AuditPage /> }] : []),
            ...(lookup || admin
              ? []
              : [{ id: 'audit', label: t.tabs.search, content: <p>{live.players.noRightDeeds}</p> }]),
          ]}
        />
      </div>
    </AppFrame>
  );
}
