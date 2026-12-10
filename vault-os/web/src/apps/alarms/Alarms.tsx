'use client';

import { useEffect, useRef, useState } from 'react';
import { REPLAY_WINDOW } from '@/config/brand';
import { fmtClock } from '@/data/time';
import type { Alarm, AlarmChannel, AlarmLevel } from '@/data/types';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { openCase, openReplay } from '@/os/entries';
import { logAudit } from '@/state/audit';
import { unreadCount, useAlarmStore } from '@/state/alarms';
import { Badge, Button, Checkbox, GroupBox, TextField, cx } from '@/ui';
import type { AppWindowProps } from '../registry';
import { Toggle } from '../shared/Toggle';
import s from './alarms.module.css';

const t = de.alarms;
const CHANNELS: readonly AlarmChannel[] = [
  'item-alarm',
  'redstone-falle',
  'lockdown',
  'combat-log',
  'sicherheit',
  'system',
];
const LEVELS: readonly AlarmLevel[] = ['critical', 'warning', 'notice', 'info'];
const TONE = { critical: 'danger', warning: 'warn', notice: 'muted', info: 'info' } as const;

/** One alarm of the feed (also the body of a toast, in a shorter form). */
function AlarmCard({ alarm, focused }: { alarm: Alarm; focused: boolean }) {
  const markRead = useAlarmStore((state) => state.markRead);
  return (
    <article
      className={cx(s.card, !alarm.read && s.cardNew, focused && s.cardFocus)}
      data-alarm={alarm.id}
      data-alarm-level={alarm.level}
      data-alarm-read={alarm.read ? 'true' : 'false'}
    >
      <header className={s.cardHead}>
        <Badge tone={TONE[alarm.level]}>{t.levels[alarm.level]}</Badge>
        <h3 className={s.cardTitle}>{alarm.title}</h3>
        {alarm.read ? null : <span className={s.newMark}>{t.isNew}</span>}
        <span className={s.cardMeta}>
          {t.channel(alarm.channel)} · <time>{fmtClock(alarm.at)}</time>
        </span>
      </header>
      <dl className={s.fields}>
        {alarm.fields.map((field) => (
          <div key={field.label} className={s.field}>
            <dt>{field.label}</dt>
            <dd>{field.value}</dd>
          </div>
        ))}
      </dl>
      <div className={s.cardActions}>
        {alarm.caseId ? (
          <Button
            size="small"
            onClick={() => void openCase(alarm.caseId ?? '')}
            data-alarm-case={alarm.caseId}
          >
            {t.openCase}
          </Button>
        ) : null}
        {alarm.replay && alarm.caseId ? (
          <Button
            size="small"
            onClick={() =>
              void openReplay({
                caseId: alarm.caseId ?? '',
                from: alarm.at - REPLAY_WINDOW.beforeSeconds * 1000,
                to: alarm.at + REPLAY_WINDOW.afterSeconds * 1000,
                at: alarm.at,
              })
            }
            data-alarm-replay="true"
          >
            {t.replay}
          </Button>
        ) : null}
        <Button
          size="small"
          disabled={alarm.read}
          onClick={() => markRead(alarm.id)}
          data-alarm-read-button="true"
        >
          {alarm.read ? t.isRead : t.markRead}
        </Button>
      </div>
    </article>
  );
}

/** ALARME.log (PLAN 9.22). */
export default function Alarms({ params }: AppWindowProps) {
  const store = useAlarmStore();
  const { alarms, hydrated } = store;
  const [channel, setChannel] = useState<AlarmChannel | 'all'>('all');
  const [levels, setLevels] = useState<readonly AlarmLevel[]>(LEVELS);
  const [search, setSearch] = useState('');
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    useAlarmStore.getState().hydrate();
  }, []);

  const needle = search.trim().toLowerCase();
  const shown = alarms.filter(
    (alarm) =>
      (channel === 'all' || alarm.channel === channel) &&
      levels.includes(alarm.level) &&
      (!needle ||
        alarm.title.toLowerCase().includes(needle) ||
        alarm.fields.some((field) => `${field.label} ${field.value}`.toLowerCase().includes(needle))),
  );
  const unreadIn = (id: AlarmChannel | 'all'): number =>
    alarms.filter((alarm) => !alarm.read && (id === 'all' || alarm.channel === id)).length;
  const last = shown[shown.length - 1]?.id;

  // Auto-scroll: the newest alarm is at the bottom.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const target = params.alarm ? feed.querySelector(`[data-alarm="${params.alarm}"]`) : null;
    if (target) target.scrollIntoView({ block: 'nearest' });
    else feed.scrollTop = feed.scrollHeight;
  }, [last, channel, params.alarm, hydrated]);

  const test = (): void => {
    store.raise({
      channel: 'system',
      level: 'critical',
      title: t.testTitle,
      fields: [{ label: t.testField, value: t.testValue }],
      caseId: null,
      replay: false,
    });
    logAudit(de.audit.testAlarm);
  };

  return (
    <AppFrame
      scroll={false}
      state={hydrated ? 'ready' : 'loading'}
      status={[t.count(shown.length, alarms.length), t.unread(unreadCount(store))]}
      emptyIcon="alarms"
    >
      <div className={s.window}>
        <div className={s.tools} role="toolbar" aria-label={t.toolbarAria}>
          <Button
            size="small"
            onClick={() => store.markAllRead()}
            disabled={!unreadCount(store)}
            data-alarms-all="true"
          >
            {t.markAll}
          </Button>
          <Button size="small" onClick={test} data-alarms-test="true">
            {t.test}
          </Button>
          {store.dnd ? <span className={s.dnd}>{t.dndOn}</span> : null}
        </div>
        <div className={s.body}>
          <nav className={s.channels} aria-label={t.channelsAria}>
            {(['all', ...CHANNELS] as const).map((id) => {
              const count = unreadIn(id);
              return (
                <Button
                  key={id}
                  className={s.channel}
                  pressed={channel === id}
                  aria-pressed={channel === id}
                  onClick={() => setChannel(id)}
                  data-alarm-channel={id}
                >
                  <span className={s.channelName}>{t.channel(id === 'all' ? t.all : id)}</span>
                  {count ? (
                    <span className={s.counter} aria-label={t.unread(count)} data-alarm-unread={count}>
                      {count}
                    </span>
                  ) : null}
                </Button>
              );
            })}
          </nav>
          <div
            className={s.feed}
            ref={feedRef}
            role="log"
            aria-label={t.feedAria}
            tabIndex={0}
            data-alarm-feed={shown.length}
          >
            {shown.length ? (
              shown.map((alarm) => (
                <AlarmCard key={alarm.id} alarm={alarm} focused={alarm.id === params.alarm} />
              ))
            ) : (
              <p className={s.empty}>{t.empty}</p>
            )}
          </div>
          <aside className={s.side}>
            <GroupBox title={t.filters}>
              <div className={s.stack}>
                {LEVELS.map((level) => (
                  <Checkbox
                    key={level}
                    label={
                      <span className={s.levelLabel}>
                        <span className={s.swatch} data-level={level} aria-hidden="true" />
                        {t.levels[level]}
                      </span>
                    }
                    checked={levels.includes(level)}
                    onChange={(on) =>
                      setLevels(
                        on
                          ? LEVELS.filter((l) => l === level || levels.includes(l))
                          : levels.filter((l) => l !== level),
                      )
                    }
                    data-alarm-filter={level}
                  />
                ))}
              </div>
            </GroupBox>
            <TextField
              label={t.search}
              block
              value={search}
              placeholder={t.searchPlaceholder}
              onChange={setSearch}
              data-alarm-search="true"
            />
            <GroupBox title={t.switches}>
              <div className={s.switch}>
                <span>{t.sound}</span>
                <Toggle on={store.sound} onChange={store.setSound} label={t.sound} testId="alarm-sound" />
              </div>
              <div className={s.switch}>
                <span>{t.notifications}</span>
                <Toggle
                  on={store.notifications}
                  onChange={store.setNotifications}
                  label={t.notifications}
                  testId="alarm-notifications"
                />
              </div>
              <div className={s.switch}>
                <span>{t.dnd}</span>
                <Toggle on={store.dnd} onChange={store.setDnd} label={t.dnd} testId="alarm-dnd" />
              </div>
            </GroupBox>
          </aside>
        </div>
      </div>
    </AppFrame>
  );
}
