'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ConsoleLevel, ServerStatus } from '@/data';
import { fmtDecimal } from '@/data/format';
import { fmtClock } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { useLiveNow } from '@/os/clock';
import { downloadText } from '@/lib/download';
import { ask, secure } from '@/os/dialogs';
import { completeCommand } from '@/state/commands';
import { serverIsUp, useServerStore, type ConsoleLine } from '@/state/server';
import { Button, cx, GroupBox, Select, Table, TextField, type SelectOption } from '@/ui';
import type { AppWindowProps } from '../registry';
import { LineChart } from '../shared/LineChart';
import { SideTabs } from '../shared/SideTabs';
import { BackupsPage, FilesPage } from './PanelFiles';
import { SchedulesPage } from './Schedules';
import s from './panel.module.css';

const t = de.panel;
type LevelFilter = 'all' | Exclude<ConsoleLevel, 'input'>;

const LAMP: Record<ServerStatus, string> = {
  online: s.lampOnline ?? '',
  starting: s.lampStarting ?? '',
  stopping: s.lampStopping ?? '',
  offline: s.lampOffline ?? '',
  crashed: s.lampCrashed ?? '',
};
const LINE: Record<ConsoleLevel, string> = {
  info: s.lineInfo ?? '',
  warn: s.lineWarn ?? '',
  error: s.lineError ?? '',
  chat: s.lineChat ?? '',
  plugin: s.linePlugin ?? '',
  input: s.lineInput ?? '',
};

const pad = (n: number): string => String(n).padStart(2, '0');
function uptimeText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const rest = total % 86400;
  return t.uptimeValue(
    days,
    `${pad(Math.floor(rest / 3600))}:${pad(Math.floor((rest % 3600) / 60))}:${pad(rest % 60)}`,
  );
}

function Header() {
  const status = useServerStore((server) => server.status);
  const info = useServerStore((server) => server.info);
  const bootAt = useServerStore((server) => server.bootAt);
  const latest = useServerStore((server) => server.metrics[server.metrics.length - 1]);
  const now = useLiveNow(1000);
  const up = serverIsUp(status);
  const online = up ? (info?.online.length ?? 0) : 0;
  const store = useServerStore.getState;

  const stop = async () => {
    if (await secure({ action: t.actionStop })) store().stop();
  };
  const restart = async () => {
    if (await secure({ action: t.actionRestart })) store().restart();
  };
  const kill = async () => {
    if ((await ask(t.killAsk1, { title: t.killTitle, danger: true })) !== 'yes') return;
    if ((await ask(t.killAsk2, { title: t.killTitle, danger: true })) !== 'yes') return;
    if (await secure({ action: t.actionKill })) store().kill();
  };

  return (
    <div className={s.header} data-panel-header="true">
      <span
        className={s.state}
        role="status"
        aria-label={t.statusAria(t.status[status])}
        data-server-status={status}
      >
        <span className={cx(s.lamp, LAMP[status])} aria-hidden="true" />
        <strong>{t.status[status]}</strong>
      </span>
      <strong className={s.serverName}>{info?.name}</strong>
      <span className={s.fact}>{info?.version}</span>
      <span className={s.fact} data-panel-uptime="true">
        {t.uptime} {up ? uptimeText(now - bootAt) : '–'}
      </span>
      <span className={s.fact} data-panel-players="true">
        {t.players} {online}/{info?.slots ?? 0}
      </span>
      <span className={s.fact} data-panel-tps="true">
        {t.tps} {fmtDecimal(up ? (latest?.tps ?? 0) : 0, 1)}
      </span>
      <span className={s.fact} data-panel-ram="true">
        {t.ram}{' '}
        {t.ramValue(
          fmtDecimal((up ? (latest?.ramMb ?? 0) : 0) / 1024, 1),
          fmtDecimal((info?.ramMaxMb ?? 0) / 1024, 1),
        )}
      </span>
      <span className={s.fact} data-panel-cpu="true">
        {t.cpu} {t.percent(Math.round(up ? (latest?.cpu ?? 0) : 0))}
      </span>
      <span className={s.actions}>
        <Button
          size="small"
          disabled={status !== 'offline' && status !== 'crashed'}
          onClick={() => store().start()}
          data-server-action="start"
        >
          {t.start}
        </Button>
        <Button
          size="small"
          disabled={status !== 'online'}
          onClick={() => void stop()}
          data-server-action="stop"
        >
          {t.stop}
        </Button>
        <Button
          size="small"
          disabled={status !== 'online'}
          onClick={() => void restart()}
          data-server-action="restart"
        >
          {t.restart}
        </Button>
        <Button
          size="small"
          danger
          disabled={status === 'offline' || status === 'crashed'}
          onClick={() => void kill()}
          data-server-action="kill"
        >
          {t.kill}
        </Button>
      </span>
    </div>
  );
}

function ConsolePage() {
  const c = t.console;
  const lines = useServerStore((server) => server.lines);
  const paused = useServerStore((server) => server.paused);
  const [filter, setFilter] = useState('');
  const [level, setLevel] = useState<LevelFilter>('all');
  const [input, setInput] = useState('');
  const [stick, setStick] = useState(true);
  const history = useRef<string[]>([]);
  const cursor = useRef(-1);
  /** What Tab is going through: the offers for the text typed by hand. */
  const tab = useRef<{ offers: string[]; at: number } | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return lines.filter(
      (line) =>
        (level === 'all' || line.level === level) &&
        (needle === '' || line.text.toLowerCase().includes(needle)),
    );
  }, [lines, filter, level]);

  useEffect(() => {
    const el = logRef.current;
    if (el && stick) el.scrollTop = el.scrollHeight;
  }, [shown, stick]);

  const send = () => {
    const command = input.trim();
    if (!command) return;
    history.current = [...history.current, command].slice(-50);
    cursor.current = -1;
    // Stopping the server needs the PIN here as well, like the buttons above.
    const word = command.replace(/^\//, '').toLowerCase();
    if ((word === 'stop' || word === 'restart') && useServerStore.getState().status === 'online') {
      const action = word === 'stop' ? t.actionStop : t.actionRestart;
      void secure({ action }).then((ok) => ok && useServerStore.getState().command(command));
    } else useServerStore.getState().command(command);
    tab.current = null;
    setInput('');
    setStick(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const past = history.current;
    if (event.key === 'Enter') {
      event.preventDefault();
      send();
    } else if (event.key === 'ArrowUp' && past.length > 0) {
      event.preventDefault();
      cursor.current = cursor.current < 0 ? past.length - 1 : Math.max(0, cursor.current - 1);
      setInput(past[cursor.current] ?? '');
    } else if (event.key === 'ArrowDown' && cursor.current >= 0) {
      event.preventDefault();
      cursor.current = cursor.current + 1 >= past.length ? -1 : cursor.current + 1;
      setInput(cursor.current < 0 ? '' : (past[cursor.current] ?? ''));
    } else if (event.key === 'Tab' && !event.shiftKey && input !== '') {
      const last = tab.current;
      const going = last !== null && last.offers[last.at] === input;
      const offers = going
        ? last.offers
        : completeCommand(input, useServerStore.getState().info?.online ?? []);
      const at = going ? (last.at + 1) % offers.length : 0;
      const next = offers[at];
      if (next === undefined) return;
      event.preventDefault();
      tab.current = { offers, at };
      setInput(next);
    }
  };
  const download = () =>
    downloadText(
      c.downloadName,
      `${lines
        .map((line) =>
          line.level === 'input' ? line.text : `[${fmtClock(line.at)} ${c.tag[line.level]}]: ${line.text}`,
        )
        .join('\n')}\n`,
    );

  const options: Array<SelectOption<LevelFilter>> = (
    ['all', 'info', 'warn', 'error', 'chat', 'plugin'] as const
  ).map((value) => ({ value, label: c.levels[value] }));
  const renderLine = (line: ConsoleLine) => (
    <div key={line.id} className={cx(s.line, LINE[line.level])} data-console-level={line.level}>
      {line.level === 'input' ? null : (
        <span className={s.lineTime}>
          [{fmtClock(line.at)} {c.tag[line.level]}]:{' '}
        </span>
      )}
      {line.text}
    </div>
  );

  return (
    <div className={s.console}>
      <div className={s.consoleBar}>
        <TextField
          label={c.filter}
          inline
          value={filter}
          onChange={setFilter}
          placeholder={c.filterPlaceholder}
          width={170}
          data-console-filter="true"
        />
        <Select label={c.level} value={level} options={options} onChange={setLevel} width={110} />
        <span className={s.grow} />
        {paused ? <span className={s.paused}>{c.paused}</span> : null}
        <Button size="small" onClick={() => useServerStore.getState().clear()} data-console-clear="true">
          {c.clear}
        </Button>
        <Button
          size="small"
          pressed={paused}
          onClick={() => useServerStore.getState().setPaused(!paused)}
          data-console-pause="true"
        >
          {paused ? c.resume : c.pause}
        </Button>
        <Button size="small" disabled={lines.length === 0} onClick={download} data-console-download="true">
          {c.download}
        </Button>
      </div>
      <div className={s.logWrap}>
        <div
          ref={logRef}
          className={s.log}
          role="log"
          aria-label={c.aria}
          tabIndex={0}
          data-console-log="true"
          onScroll={(event) => {
            const el = event.currentTarget;
            setStick(el.scrollTop + el.clientHeight >= el.scrollHeight - 6);
          }}
        >
          {shown.length === 0 ? <div className={s.lineEmpty}>{c.empty}</div> : shown.map(renderLine)}
        </div>
        {stick ? null : (
          <Button size="small" className={s.toEnd} onClick={() => setStick(true)} data-console-end="true">
            ▼ {c.toEnd}
          </Button>
        )}
      </div>
      <div className={s.inputRow}>
        <TextField
          aria-label={c.input}
          mono
          block
          value={input}
          onChange={setInput}
          onKeyDown={onKeyDown}
          placeholder={c.inputPlaceholder}
          data-console-input="true"
        />
        <Button onClick={send} disabled={input.trim() === ''}>
          {c.send}
        </Button>
      </div>
    </div>
  );
}

function ResourcesPage() {
  const r = t.resources;
  const metrics = useServerStore((server) => server.metrics);
  const info = useServerStore((server) => server.info);
  const status = useServerStore((server) => server.status);
  const latest = metrics[metrics.length - 1];
  const up = serverIsUp(status);
  const series = (pick: (typeof metrics)[number] extends infer P ? (point: P) => number : never) =>
    metrics.map((point) => ({ at: point.at, value: pick(point) }));
  const whole = (value: number): string => String(Math.round(value));

  return (
    <div className={s.resources}>
      <div className={s.charts}>
        <LineChart
          testId="cpu"
          title={r.cpu}
          points={series((p) => p.cpu)}
          min={0}
          max={100}
          color="var(--chart-1)"
          format={(v) => t.percent(Math.round(v))}
        />
        <LineChart
          testId="ram"
          title={r.ram}
          points={series((p) => p.ramMb)}
          min={0}
          max={9000}
          color="var(--chart-2)"
          format={(v) => r.mb(whole(v))}
          limit={{ value: info?.ramMaxMb ?? 8192, label: r.limit(info?.ramMaxMb ?? 8192) }}
        />
        <LineChart
          testId="tps"
          title={r.tps}
          points={series((p) => p.tps)}
          min={0}
          max={22}
          color="var(--chart-3)"
          format={(v) => fmtDecimal(v, 1)}
          limit={{ value: 20, label: r.target(20) }}
        />
        <LineChart
          testId="players"
          title={r.players}
          points={series((p) => p.players)}
          min={0}
          max={info?.slots ?? 20}
          color="var(--chart-4)"
          format={whole}
        />
      </div>
      <p className={s.hint}>{r.window}</p>
      <div className={s.counters}>
        {(
          [
            [r.netIn, r.kbs(fmtDecimal(latest?.netInKb ?? 0, 1))],
            [r.netOut, r.kbs(fmtDecimal(latest?.netOutKb ?? 0, 1))],
            [r.chunks, whole(latest?.chunks ?? 0)],
            [r.entities, whole(latest?.entities ?? 0)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className={s.counter}>
            <span className={s.counterLabel}>{label}</span>
            <span className={s.counterValue}>{value}</span>
          </div>
        ))}
      </div>
      <GroupBox title={r.worlds}>
        <Table
          head={[r.world, r.size, r.worldChunks, r.worldEntities]}
          rows={(info?.worlds ?? []).map((world) => [
            <code key="n">{world.name}</code>,
            world.sizeMb >= 1024 ? r.gb(fmtDecimal(world.sizeMb / 1024, 2)) : r.mb(whole(world.sizeMb)),
            up ? String(world.chunks) : '0',
            up ? String(world.entities) : '0',
          ])}
        />
      </GroupBox>
    </div>
  );
}

export default function PanelApp({ params }: AppWindowProps) {
  const info = useServerStore((server) => server.info);
  const lineCount = useServerStore((server) => server.lines.length);
  const [tab, setTab] = useState(params.tab ?? 'console');

  useEffect(() => {
    void useServerStore.getState().hydrate();
  }, []);

  return (
    <AppFrame
      scroll={false}
      state={info ? 'ready' : 'loading'}
      status={[info ? t.statusBar.lines(lineCount) : de.common.loading, t.statusBar.source]}
    >
      <div className={s.root}>
        <Header />
        <div className={s.body}>
          <SideTabs
            testId="panel"
            label={t.tabsAria}
            value={tab}
            onChange={setTab}
            width={132}
            tabs={[
              { id: 'console', label: t.tabs.console, content: <ConsolePage />, flush: true },
              { id: 'resources', label: t.tabs.resources, content: <ResourcesPage /> },
              { id: 'files', label: t.tabs.files, content: <FilesPage />, flush: true },
              { id: 'backups', label: t.tabs.backups, content: <BackupsPage />, flush: true },
              { id: 'schedules', label: t.tabs.schedules, content: <SchedulesPage /> },
            ]}
          />
        </div>
      </div>
    </AppFrame>
  );
}
