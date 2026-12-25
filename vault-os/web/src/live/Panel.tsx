'use client';

import { useState } from 'react';
import p from '@/apps/panel/panel.module.css';
import type { AppWindowProps } from '@/apps/registry';
import { LineChart } from '@/apps/shared/LineChart';
import { useQuery } from '@/data';
import { fmtBytes, fmtDecimal } from '@/data/format';
import { fmtDateTime, fmtDuration } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Badge, Button, cx, GroupBox, Table, Tabs } from '@/ui';
import { call } from './api';
import s from './live.module.css';
import { worldName } from './names';
import { useLiveServer } from './server';
import { serverNow, useRight } from './session';
import type { ServerReply, SizeReply } from './types';

const t = live.panel;
const whole = (value: number): string => Math.round(value).toLocaleString('de-DE');
const SIZES = ['blocks', 'containers', 'entities', 'chat', 'commands', 'minutes', 'inventories'] as const;

function Overview({ server, up }: { server: ServerReply; up: boolean }) {
  const players = useLiveServer((state) => state.online?.players) ?? [];
  return (
    <div className={s.page} data-panel-page="overview">
      <GroupBox title={t.server}>
        <dl className={s.facts}>
          <dt>{t.version}</dt>
          <dd>{server.version}</dd>
          <dt>{t.plugin}</dt>
          <dd>{server.plugin}</dd>
          <dt>{t.uptime}</dt>
          <dd>
            {fmtDateTime(server.startedAt)}
            {up ? ` (${fmtDuration(serverNow() - server.startedAt)})` : ''}
          </dd>
          <dt>{t.players}</dt>
          <dd className={s.names}>
            {players.length && up
              ? players.map((player) => (
                  <Button
                    key={player.uuid}
                    size="small"
                    onClick={() => void launch('players', { player: player.uuid })}
                    data-panel-player={player.name}
                  >
                    {player.name}
                  </Button>
                ))
              : t.nobody}
          </dd>
        </dl>
      </GroupBox>
      <Table
        head={[
          t.worldColumns.name,
          t.worldColumns.players,
          t.worldColumns.chunks,
          t.worldColumns.entities,
          t.worldColumns.size,
        ]}
        rows={server.worlds.map((world) => [
          worldName(world.name),
          whole(world.players),
          whole(world.chunks),
          whole(world.entities),
          world.bytes === null ? t.size : fmtBytes(world.bytes),
        ])}
      />
      <p className={s.dim}>{t.readOnly}</p>
    </div>
  );
}

function Resources({ server }: { server: ServerReply }) {
  const metrics = useLiveServer((state) => state.metrics);
  const line = (key: 'cpu' | 'ramMb' | 'tps' | 'mspt') =>
    metrics.map((point) => ({ at: point.at, value: point[key] }));
  return (
    <div className={s.charts} data-panel-page="resources">
      <LineChart
        title={t.tps}
        points={line('tps')}
        min={0}
        max={20}
        color="var(--chart-1)"
        format={(value) => fmtDecimal(value)}
        testId="live-tps"
      />
      <LineChart
        title={t.mspt}
        points={line('mspt')}
        min={0}
        max={Math.max(50, ...metrics.map((point) => point.mspt))}
        color="var(--chart-3)"
        format={(value) => t.ms(fmtDecimal(value))}
        testId="live-mspt"
      />
      <LineChart
        title={t.ram}
        points={line('ramMb')}
        min={0}
        max={server.ramMaxMb}
        color="var(--chart-2)"
        format={(value) => `${whole(value)} MB`}
        testId="live-ram"
      />
      <LineChart
        title={t.cpu}
        points={line('cpu')}
        min={0}
        max={100}
        color="var(--chart-4)"
        format={(value) => `${whole(value)} %`}
        testId="live-cpu"
      />
    </div>
  );
}

function Recorder({ server }: { server: ServerReply }) {
  const size = useQuery('live-size', () => call<SizeReply>('/size'));
  const { recorder } = server;
  return (
    <div className={s.page} data-panel-page="recorder">
      <p className={s.dim}>{t.recorderIntro}</p>
      <span>
        <Badge tone={recorder.trouble ? 'danger' : 'ok'}>{recorder.trouble ? t.trouble : t.recording}</Badge>
      </span>
      <div className={s.boxes}>
        <GroupBox title={t.plugin}>
          <dl className={s.facts}>
            <dt>{t.written}</dt>
            <dd data-recorder="written">{whole(recorder.written)}</dd>
            <dt>{t.pending}</dt>
            <dd>{whole(recorder.pending)}</dd>
            <dt>{t.dropped}</dt>
            <dd data-recorder="dropped">{whole(recorder.dropped)}</dd>
            <dt>{t.batch}</dt>
            <dd>{t.ms(whole(recorder.lastBatchMs))}</dd>
            <dt>{t.file}</dt>
            <dd>{fmtBytes(recorder.bytes)}</dd>
          </dl>
        </GroupBox>
        <GroupBox title={t.stored}>
          <dl className={s.facts}>
            {SIZES.map((key) => (
              <div key={key} style={{ display: 'contents' }}>
                <dt>{t.rows[key]}</dt>
                <dd data-recorder={key}>{size.data ? whole(size.data[key]) : '…'}</dd>
              </div>
            ))}
          </dl>
        </GroupBox>
      </div>
    </div>
  );
}

/** SERVER_PANEL.exe on a real server: how it is doing. Starting and stopping stays with its own panel. (Opus 5.6) */
export default function Panel({ params }: AppWindowProps) {
  const server = useLiveServer((state) => state.server);
  const up = useLiveServer((state) => state.up);
  const last = useLiveServer((state) => state.metrics.at(-1));
  const count = useLiveServer((state) => state.online?.players.length ?? 0);
  const lookup = useRight('lookup');
  const [tab, setTab] = useState(params.tab ?? 'overview');
  return (
    <AppFrame scroll={false} state={server ? 'ready' : up ? 'loading' : 'error'} status={[live.source]}>
      {server ? (
        <div className={s.fill}>
          <div className={p.header}>
            <span className={p.state} data-panel-state={up ? 'up' : 'down'}>
              <span className={cx(p.lamp, up ? p.lampOnline : p.lampOffline)} aria-hidden="true" />
              <strong>{up ? t.up : t.down}</strong>
            </span>
            <strong className={p.serverName}>{server.name}</strong>
            <span className={p.fact}>
              {t.players} {up ? count : 0}/{server.slots}
            </span>
            <span className={p.fact}>
              {t.tps} {fmtDecimal(up ? (last?.tps ?? 0) : 0)}
            </span>
            <span className={p.fact}>
              {t.ram} {whole(last?.ramMb ?? 0)}/{whole(server.ramMaxMb)} MB
            </span>
          </div>
          <Tabs
            className={s.grow}
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: t.tabs.overview, content: <Overview server={server} up={up} /> },
              { id: 'resources', label: t.tabs.resources, content: <Resources server={server} /> },
              ...(lookup
                ? [{ id: 'recorder', label: t.tabs.recorder, content: <Recorder server={server} /> }]
                : []),
            ]}
          />
        </div>
      ) : (
        de.common.loading
      )}
    </AppFrame>
  );
}
