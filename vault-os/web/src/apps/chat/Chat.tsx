'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SERVER_NAME, WORLD_NAME } from '@/config/brand';
import { getProvider, useQuery, type ChatChannel, type ChatLine, type Player } from '@/data';
import { clockSpan, fmtClock, fmtDate, tryClock } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { reducedMotion } from '@/state/prefs';
import { openCase } from '@/os/entries';
import { Button, Checkbox, cx, Select, TextField } from '@/ui';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import s from './chat.module.css';

const t = de.chat;
const ALL = 'all';
const CHAT_COLOURS = 10;

/** The colour token of a player: the five main figures have their own, the extras share five. */
const colourOf = (player: Player | undefined): string => {
  if (!player) return 'var(--c-console-dim)';
  const index =
    player.colorIndex < 5 ? player.colorIndex : 5 + ((player.colorIndex - 5) % (CHAT_COLOURS - 5));
  return `var(--chat-${index})`;
};

/** The visible text of a line after its time stamp. */
function wording(line: ChatLine): { tag: string; text: string } {
  if (line.channel === 'voice' && line.voice) {
    const listeners = line.voice.listeners.length ? line.voice.listeners.join(', ') : t.voiceNobody;
    return {
      tag: t.voiceTag,
      text: t.voice(line.playerName ?? '', Math.round(line.voice.durationMs / 1000), listeners),
    };
  }
  if (line.channel === 'system' && line.system) {
    const e = line.system;
    const text =
      e.kind === 'join'
        ? t.sysJoin(e.name)
        : e.kind === 'leave'
          ? t.sysLeave(e.name, e.reason)
          : t.sysLockdown(e.name, e.by);
    return { tag: t.serverTag, text };
  }
  return { tag: t.chatLine(line.playerName ?? ''), text: line.text };
}

/** Splits a text at the search hits; `firstHit` numbers the hits across all lines. */
function mark(
  text: string,
  needle: string,
  firstHit: number,
  current: number,
): { nodes: ReactNode; hits: number } {
  if (!needle) return { nodes: text, hits: 0 };
  const lower = text.toLowerCase();
  const nodes: ReactNode[] = [];
  let from = 0;
  let hits = 0;
  for (;;) {
    const index = lower.indexOf(needle, from);
    if (index < 0) break;
    if (index > from) nodes.push(text.slice(from, index));
    const hit = firstHit + hits;
    nodes.push(
      <mark key={index} className={cx(s.mark, hit === current && s.markCurrent)} data-hit={hit}>
        {text.slice(index, index + needle.length)}
      </mark>,
    );
    hits += 1;
    from = index + needle.length;
  }
  if (from < text.length) nodes.push(text.slice(from));
  return { nodes, hits };
}

/** Marks the hits of all lines and counts them, so that every hit has its number. */
function renderLines(lines: ChatLine[], needle: string, current: number) {
  const rows: Array<{ line: ChatLine; tag: ReactNode; text: ReactNode }> = [];
  let hits = 0;
  for (const line of lines) {
    const { tag, text } = wording(line);
    const tagMarked = mark(tag, needle, hits, current);
    hits += tagMarked.hits;
    const textMarked = mark(text, needle, hits, current);
    hits += textMarked.hits;
    rows.push({ line, tag: tagMarked.nodes, text: textMarked.nodes });
  }
  return { rows, hits };
}

function LevelBar({ level }: { level: number }) {
  const filled = Math.round(level * 10);
  return (
    <span className={s.level} role="img" aria-label={t.voiceLevel(Math.round(level * 100))}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={cx(s.levelCell, i < filled && s.levelOn)} />
      ))}
    </span>
  );
}

export default function Chat({ params }: AppWindowProps) {
  const [player, setPlayer] = useState<string>(params.player ?? ALL);
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [channels, setChannels] = useState<Record<ChatChannel, boolean>>({
    chat: true,
    voice: true,
    system: true,
  });
  const [search, setSearch] = useState(params.q ?? '');
  const [current, setCurrent] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);

  const from = tryClock(fromText);
  const toStart = tryClock(toText);
  const to = toStart == null ? toStart : toStart + clockSpan(toText);
  const active = (Object.keys(channels) as ChatChannel[]).filter((c) => channels[c]);
  const filterKey = JSON.stringify([player, from ?? null, to ?? null, active]);

  const players = useQuery('players', (p) => p.listPlayers());
  const lines = useQuery(`chat:${filterKey}`, (p) =>
    p.listChat({
      playerUuid: player === ALL ? null : player,
      from: from ?? null,
      to: to ?? null,
      channels: active,
    }),
  );

  const byUuid = useMemo(() => new Map((players.data ?? []).map((p) => [p.uuid, p])), [players.data]);
  const options = useMemo(
    () => [
      { value: ALL, label: t.allPlayers },
      ...(players.data ?? []).map((p) => ({ value: p.uuid, label: p.name })),
    ],
    [players.data],
  );

  const needle = search.trim().toLowerCase();
  const rendered = useMemo(
    () => renderLines(lines.data ?? [], needle, current),
    [lines.data, needle, current],
  );

  const total = rendered.hits;
  const shownHit = total === 0 ? 0 : Math.min(current, total - 1);
  useEffect(() => {
    if (!needle || total === 0) return;
    const reduced = reducedMotion();
    logRef.current
      ?.querySelector(`[data-hit="${shownHit}"]`)
      ?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [needle, shownHit, total, lines.data]);

  const step = (delta: number) => {
    if (total > 0) setCurrent((shownHit + delta + total) % total);
  };
  const count = lines.data?.length ?? 0;

  return (
    <AppFrame
      scroll={false}
      state={combineStates(
        players.state,
        lines.state === 'loading' ? 'loading' : lines.state === 'error' ? 'error' : 'ready',
      )}
      emptyText={t.empty}
      emptyIcon="chat"
      onRetry={() => {
        players.reload();
        lines.reload();
      }}
      status={[
        lines.busy ? de.common.loading : t.lines(count),
        needle ? t.hitCount(shownHit + 1, total) : t.noAudio,
        de.data.source,
      ]}
    >
      <div className={s.root}>
        <div className={s.filters}>
          <Select label={t.player} value={player} options={options} onChange={setPlayer} width={150} />
          <span className={s.period}>
            <TextField
              label={`${t.period} ${t.from}`}
              inline
              mono
              width={86}
              value={fromText}
              placeholder={t.timeHint}
              invalid={from === undefined}
              title={from === undefined ? de.data.invalidTime : undefined}
              onChange={setFromText}
              data-chat-from="true"
            />
            <TextField
              label={t.to}
              inline
              mono
              width={86}
              value={toText}
              placeholder={t.timeHint}
              invalid={to === undefined}
              title={to === undefined ? de.data.invalidTime : undefined}
              onChange={setToText}
              data-chat-to="true"
            />
          </span>
          <span className={s.channels}>
            <Checkbox
              label={t.chChat}
              checked={channels.chat}
              onChange={(chat) => setChannels({ ...channels, chat })}
            />
            <Checkbox
              label={t.chVoice}
              checked={channels.voice}
              onChange={(voice) => setChannels({ ...channels, voice })}
            />
            <Checkbox
              label={t.chSystem}
              checked={channels.system}
              onChange={(system) => setChannels({ ...channels, system })}
            />
          </span>
          <span className={s.search}>
            <TextField
              label={t.search}
              inline
              width={170}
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
            <Button
              size="small"
              disabled={total === 0}
              onClick={() => step(-1)}
              aria-label={t.prev}
              title={t.prev}
            >
              {'<'}
            </Button>
            <Button
              size="small"
              disabled={total === 0}
              onClick={() => step(1)}
              aria-label={t.next}
              title={t.next}
            >
              {'>'}
            </Button>
          </span>
        </div>
        <div
          className={s.log}
          ref={logRef}
          role="log"
          aria-label={t.logAria}
          tabIndex={0}
          data-chat-log="true"
          aria-busy={lines.busy}
        >
          <div className={s.meta}>{t.header(fmtDate(getProvider().now()), SERVER_NAME, WORLD_NAME)}</div>
          {rendered.rows.length === 0 ? <div className={s.meta}>{t.empty}</div> : null}
          {rendered.rows.map(({ line, tag, text }) => (
            <div
              key={line.id}
              className={cx(s.line, line.channel === 'system' && s.system)}
              style={
                line.channel === 'system' ? undefined : { color: colourOf(byUuid.get(line.playerUuid ?? '')) }
              }
              data-channel={line.channel}
            >
              {line.caseId ? (
                <button
                  type="button"
                  className={s.stamp}
                  title={t.stampTitle(line.caseId)}
                  onClick={() => void openCase(line.caseId as string)}
                >
                  [{fmtClock(line.at)}]
                </button>
              ) : (
                <span className={s.stampPlain}>[{fmtClock(line.at)}]</span>
              )}{' '}
              <span className={s.tag}>{tag}</span> <span>{text}</span>
              {line.voice ? <LevelBar level={line.voice.level} /> : null}
            </div>
          ))}
          {rendered.rows.length > 0 ? <div className={s.meta}>{t.footer(rendered.rows.length)}</div> : null}
        </div>
      </div>
    </AppFrame>
  );
}
