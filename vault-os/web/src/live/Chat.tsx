'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import c from '@/apps/chat/chat.module.css';
import type { AppWindowProps } from '@/apps/registry';
import { useQuery } from '@/data';
import { clockSpan, DAY_MS, dayMs, fmtClock, fmtDate, tryClock, tryDate } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { launch } from '@/os/launch';
import { Button, Checkbox, cx, Select, TextField } from '@/ui';
import { call, pathOf } from './api';
import { colourIndex } from './names';
import { useLiveServer } from './server';
import { serverNow, useRight } from './session';
import type { ChatReply } from './types';

const t = live.chat;
const ALL = 'all';
const REFRESH_MS = 5000;

/** The text with the hits marked; `from` numbers them across all lines. */
function marked(
  text: string,
  needle: string,
  from: number,
  current: number,
): { nodes: ReactNode; hits: number } {
  if (!needle) return { nodes: text, hits: 0 };
  const lower = text.toLowerCase();
  const nodes: ReactNode[] = [];
  let hits = 0;
  let start = 0;
  for (let i = lower.indexOf(needle); i >= 0; i = lower.indexOf(needle, start)) {
    const hit = from + hits;
    nodes.push(
      text.slice(start, i),
      <mark key={i} className={cx(c.mark, hit === current && c.markCurrent)} data-hit={hit}>
        {text.slice(i, i + needle.length)}
      </mark>,
    );
    hits += 1;
    start = i + needle.length;
  }
  nodes.push(text.slice(start));
  return { nodes, hits };
}

/** CHAT_LOGS on a real server: one day, optionally only one person or a part of the day. (Opus 5.6) */
export default function Chat({ params }: AppWindowProps) {
  const lookup = useRight('lookup');
  const server = useLiveServer((state) => state.server?.name ?? '');
  const asked = params.player ?? ALL;
  const [picked, setPicked] = useState<{ from: string; player: string } | null>(null);
  const player = picked && picked.from === asked ? picked.player : asked;
  const [dateText, setDateText] = useState(() => fmtDate(serverNow()));
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [chat, setChat] = useState(true);
  const [system, setSystem] = useState(true);
  const [search, setSearch] = useState(params.q ?? '');
  const [current, setCurrent] = useState(0);
  const [stick, setStick] = useState(true);
  const logRef = useRef<HTMLDivElement>(null);

  const day = tryDate(dateText);
  const start = tryClock(fromText, day);
  const end = tryClock(toText, day);
  const from = start ?? day ?? null;
  const to = end != null ? end + clockSpan(toText) : day !== undefined ? day + DAY_MS - 1 : null;
  const players = useQuery('players', (provider) => provider.listPlayers());
  // A cleared date keeps the last answer on screen until it is a date again.
  const ready = lookup && day !== undefined && start !== undefined && end !== undefined;
  const [last, setLast] = useState('');
  const path = ready
    ? pathOf('/chat', {
        from,
        to,
        player: player === ALL ? null : player,
        chat: chat ? 1 : null,
        system: system ? 1 : null,
      })
    : last;
  if (ready && path !== last) setLast(path);
  const lines = useQuery<ChatReply>(`live-chat:${path}`, () =>
    path ? call<ChatReply>(path) : Promise.resolve({ rows: [], more: false }),
  );

  const { reload } = lines;
  const isToday = day !== undefined && serverNow() - day < DAY_MS && serverNow() >= day;
  useEffect(() => {
    if (!isToday || !lookup) return undefined;
    const timer = window.setInterval(() => !document.hidden && reload(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isToday, lookup, reload]);

  const needle = search.trim().toLowerCase();
  const { rows, hits } = useMemo(() => {
    let count = 0;
    const drawn: Array<{ line: ChatReply['rows'][number]; tag: ReactNode; body: ReactNode }> = [];
    for (const line of lines.data?.rows ?? []) {
      const name = line.name ?? '?';
      const text =
        line.kind === 'chat'
          ? (line.text ?? '')
          : line.kind === 'join'
            ? t.joined(name)
            : t.left(name, live.leaving[line.text ?? ''] ?? line.text ?? '');
      const tag = marked(line.kind === 'chat' ? `<${name}>` : '***', needle, count, current);
      count += tag.hits;
      const body = marked(text, needle, count, current);
      count += body.hits;
      drawn.push({ line, tag: tag.nodes, body: body.nodes });
    }
    return { rows: drawn, hits: count };
  }, [lines.data, needle, current]);

  const shownHit = hits ? Math.min(current, hits - 1) : 0;
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    if (needle && hits) log.querySelector(`[data-hit="${shownHit}"]`)?.scrollIntoView({ block: 'center' });
    else if (stick) log.scrollTop = log.scrollHeight;
  }, [needle, hits, shownHit, stick, rows]);
  const step = (delta: number) => hits && setCurrent((shownHit + delta + hits) % hits);

  const options = [
    { value: ALL, label: t.all },
    ...(players.data ?? []).map((one) => ({ value: one.uuid, label: one.name })),
  ];
  return (
    <AppFrame
      scroll={false}
      state={!lookup ? 'empty' : lines.state === 'error' && !lines.data ? 'error' : 'ready'}
      emptyText={live.players.noRightDeeds}
      emptyIcon="chat"
      onRetry={reload}
      status={[
        t.lines(rows.length),
        needle ? t.hits(shownHit + 1, hits) : live.source,
        ...(lines.data?.more ? [t.more] : []),
      ]}
    >
      <div className={c.root}>
        <div className={c.filters}>
          <Select
            label={t.player}
            value={player}
            options={options}
            onChange={(uuid) => setPicked({ from: asked, player: uuid })}
            width={150}
          />
          <span className={c.period}>
            <TextField
              label={t.day}
              inline
              mono
              width={114}
              value={dateText}
              invalid={day === undefined}
              title={day === undefined ? de.data.invalidDate : undefined}
              onChange={setDateText}
              data-chat-day="true"
            />
            <Button
              size="small"
              pressed={isToday}
              onClick={() => setDateText(fmtDate(serverNow()))}
              data-chat-today="true"
            >
              {t.today}
            </Button>
            <TextField
              label={t.from}
              inline
              mono
              width={72}
              value={fromText}
              placeholder="hh:mm"
              invalid={start === undefined}
              title={start === undefined ? de.data.invalidTime : undefined}
              onChange={setFromText}
              data-chat-from="true"
            />
            <TextField
              label={t.to}
              inline
              mono
              width={72}
              value={toText}
              placeholder="hh:mm"
              invalid={end === undefined}
              title={end === undefined ? de.data.invalidTime : undefined}
              onChange={setToText}
              data-chat-to="true"
            />
          </span>
          <span className={c.channels}>
            <Checkbox label={t.chat} checked={chat} onChange={setChat} />
            <Checkbox label={t.system} checked={system} onChange={setSystem} />
          </span>
          <span className={c.search}>
            <TextField
              label={t.search}
              inline
              width={150}
              value={search}
              placeholder={t.searchHint}
              onChange={(value) => {
                setSearch(value);
                setCurrent(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') step(event.shiftKey ? -1 : 1);
              }}
              data-chat-search="true"
            />
            <Button size="small" disabled={!hits} onClick={() => step(-1)} aria-label={t.prev} title={t.prev}>
              {'<'}
            </Button>
            <Button size="small" disabled={!hits} onClick={() => step(1)} aria-label={t.next} title={t.next}>
              {'>'}
            </Button>
          </span>
        </div>
        <div
          className={c.log}
          ref={logRef}
          role="log"
          aria-label={t.logAria}
          tabIndex={0}
          onScroll={(event) => {
            const el = event.currentTarget;
            setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
          }}
          data-chat-log="true"
          aria-busy={lines.busy}
        >
          <div className={c.meta}>{t.header(fmtDate(day ?? serverNow() - dayMs(serverNow())), server)}</div>
          {rows.length === 0 && !lines.busy ? <div className={c.meta}>{t.empty}</div> : null}
          {rows.map(({ line, tag, body }) => (
            <div
              key={`${line.kind}:${line.id}`}
              className={cx(c.line, line.kind !== 'chat' && c.system)}
              style={line.kind === 'chat' ? { color: `var(--chat-${colourIndex(line.player)})` } : undefined}
              data-channel={line.kind}
            >
              <button
                type="button"
                className={c.stamp}
                title={t.stamp}
                onClick={() => void launch('map', { player: line.player, at: String(line.at) })}
              >
                [{fmtClock(line.at)}]
              </button>{' '}
              <span className={c.tag}>{tag}</span> <span>{body}</span>
            </div>
          ))}
        </div>
      </div>
    </AppFrame>
  );
}
