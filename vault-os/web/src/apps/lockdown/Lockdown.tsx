'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { play } from '@/audio/engine';
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { getProvider, useQuery, type LockdownMode, type LockdownRecord, type OnlinePlayer } from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock, fmtDate, fmtDuration } from '@/data/time';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { formatTime, mockNow } from '@/os/clock';
import { ask, requestAuth, requestPin } from '@/os/dialogs';
import { useLockdownStore } from '@/state/lockdown';
import {
  Badge,
  Button,
  Checkbox,
  cx,
  GroupBox,
  Icon,
  ListView,
  Radio,
  Table,
  Tabs,
  TextArea,
  TextField,
  type Column,
} from '@/ui';
import { useOnline } from '@/state/roster';
import { serverIsUp, useServerStore } from '@/state/server';
import type { AppWindowProps } from '../registry';
import { combineStates } from '../shared/query';
import { SkinHead } from '../shared/SkinHead';
import s from './lockdown.module.css';

const t = de.lockdown;
const REPLY_DELAY_MS = 2600;

function InterrogationChat({ record }: { record: LockdownRecord }) {
  const active = useLockdownStore((state) => state.active);
  const chat = useLockdownStore((state) => state.chat);
  const addChat = useLockdownStore((state) => state.addChat);
  const [text, setText] = useState('');
  const sent = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);
  const live = active !== null && active.isolateChat;

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [chat.length, live]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message || !active) return;
    setText('');
    addChat({ at: mockNow(), author: PLAYERS.admin, staff: true, text: message });
    const replies = await getProvider().listInterrogationReplies(active.targetUuid);
    const reply = replies[Math.min(sent.current, replies.length - 1)];
    sent.current += 1;
    window.setTimeout(() => {
      const current = useLockdownStore.getState().active;
      if (reply && current && current.targetUuid === active.targetUuid)
        addChat({ at: mockNow(), author: active.targetName, staff: false, text: reply });
    }, REPLY_DELAY_MS);
  };

  return (
    <div className={s.chat}>
      <p className={s.chatHead}>
        {live
          ? t.chatLive(active.targetName)
          : active
            ? t.chatNotIsolated
            : t.chatArchive(record.caseId, fmtDate(record.startedAt))}
      </p>
      <div
        className={s.chatLog}
        ref={logRef}
        role="log"
        aria-label={t.chatAria}
        tabIndex={0}
        data-lockdown-chat={live ? 'live' : 'archive'}
      >
        {live
          ? chat.map((line) => (
              <div key={line.id} className={cx(line.system && s.chatSystem, line.staff && s.chatStaff)}>
                {line.system
                  ? `[${formatTime(line.at, true)}] ${line.text}`
                  : t.chatLine(formatTime(line.at, true), line.author, line.text)}
              </div>
            ))
          : record.interrogation.map((line) => (
              <div key={line.id} className={cx(line.staff && s.chatStaff)}>
                {t.chatLine(fmtClock(line.at), line.author, line.text)}
              </div>
            ))}
      </div>
      <form className={s.chatInput} onSubmit={send}>
        <TextField
          block
          value={text}
          onChange={setText}
          disabled={!live}
          aria-label={t.chatInput}
          placeholder={live ? t.chatInput : t.chatDisabled}
          data-lockdown-input="true"
        />
        <Button type="submit" disabled={!live || !text.trim()}>
          {t.chatSend}
        </Button>
      </form>
    </div>
  );
}

function CombatLog({ record }: { record: LockdownRecord }) {
  const active = useLockdownStore((state) => state.active);
  const log = record.combatLog;
  return (
    <div className={s.combat}>
      <h3 className={s.h3}>{t.combatTitle(record.caseId)}</h3>
      <ol className={s.flow}>
        <li className={cx(s.step, s.stepLeave)}>
          <strong>{t.combatLeave}</strong>
          <span className={s.mono}>{fmtClock(log.leftAt)}</span>
          <span>{record.targetName}</span>
        </li>
        <li className={s.step}>
          <span className={s.tick}>
            <Icon name="check" size={16} /> {t.combatInventory}
          </span>
          <span className={s.tick}>
            <Icon name="check" size={16} /> {t.combatClone}
          </span>
          <span className={s.dim}>{t.combatOffline(fmtDuration(log.rejoinedAt - log.leftAt))}</span>
        </li>
        <li className={cx(s.step, s.stepRejoin)}>
          <strong>{t.combatRejoin}</strong>
          <span className={s.mono}>{fmtClock(log.rejoinedAt)}</span>
          <span>{log.note}</span>
        </li>
      </ol>
      {active ? <p className={s.dim}>{active.combatLog ? t.combatLive : t.combatLiveOff}</p> : null}
    </div>
  );
}

function Protocol({ record }: { record: LockdownRecord }) {
  const log = useLockdownStore((state) => state.log);
  return (
    <div className={s.protocol}>
      <h3 className={s.h3}>{t.protocolTitle(record.caseId)}</h3>
      <Table
        head={[t.colTime, t.colActor, t.colEntry]}
        rows={record.protocol.map((entry) => [
          fmtClock(entry.at, entry.at % 1000 !== 0),
          entry.actor,
          entry.text,
        ])}
      />
      <h3 className={s.h3}>{t.protocolSession}</h3>
      {log.length === 0 ? (
        <p className={s.dim}>{t.protocolEmptySession}</p>
      ) : (
        <Table
          head={[t.colTime, t.colActor, t.colEntry]}
          rows={log.map((entry) => [formatTime(entry.at, true), PLAYERS.admin, entry.text])}
        />
      )}
    </div>
  );
}

export default function Lockdown({ params }: AppWindowProps) {
  const online = useOnline();
  const record = useQuery(`lockdown:${CASE_IDS.lockdown}`, (p) => p.getLockdownRecord(CASE_IDS.lockdown));
  const active = useLockdownStore((state) => state.active);
  const lifted = useLockdownStore((state) => state.lifted);
  const [selected, setSelected] = useState<string | null>(params.player ?? null);
  const [mode, setMode] = useState<LockdownMode>('freeze');
  const [block, setBlock] = useState(true);
  const [isolate, setIsolate] = useState(true);
  const [combat, setCombat] = useState(true);
  const [reason, setReason] = useState('');
  const [tab, setTab] = useState('chat');
  const [working, setWorking] = useState(false);

  // Without a running server nobody is online and nobody can be locked (PLAN 9.14).
  const serverUp = useServerStore((state) => serverIsUp(state.status));
  const players = serverUp ? (online.data?.players ?? []) : [];
  const target = players.find((p) => p.player.uuid === selected) ?? null;
  const modeLabel = (m: LockdownMode): string => (m === 'freeze' ? t.modeFreeze : t.modeInterrogation);

  const trigger = async () => {
    if (!target || active) return;
    const store = useLockdownStore.getState();
    const name = target.player.name;
    const action = t.triggerAction(name);
    setWorking(true);
    try {
      if (!(await requestPin(action))) {
        store.addLog(mockNow(), t.logCancelled);
        return;
      }
      store.addLog(mockNow(), t.logPin);
      if (!(await requestAuth(action))) {
        store.addLog(mockNow(), t.logCancelled);
        return;
      }
      store.addLog(mockNow(), t.logAuth);
      const since = mockNow();
      play('lockdown');
      store.trigger({
        targetUuid: target.player.uuid,
        targetName: name,
        mode,
        reason: reason.trim(),
        block,
        isolateChat: isolate,
        combatLog: combat,
        since,
      });
      store.addLog(since, t.logTrigger(name, modeLabel(mode)));
      if (isolate)
        store.addChat({
          at: since,
          author: de.data.server,
          staff: false,
          system: true,
          text: t.chatLiveOpen(name),
        });
      setTab('chat');
    } finally {
      setWorking(false);
    }
  };

  const lift = async () => {
    if (!active) return;
    const store = useLockdownStore.getState();
    const name = active.targetName;
    if ((await ask(t.liftQuestion(name), { title: t.liftTitle, danger: true })) !== 'yes') return;
    setWorking(true);
    try {
      if (!(await requestPin(t.liftAction(name)))) return;
      store.addLog(mockNow(), t.logPin);
      if (!(await requestAuth(t.liftAction(name)))) return;
      store.addLog(mockNow(), t.logAuth);
      const at = mockNow();
      store.lift(at);
      store.addLog(at, t.logLift(name));
    } finally {
      setWorking(false);
    }
  };

  const columns: Array<Column<OnlinePlayer>> = [
    {
      key: 'player',
      title: t.colPlayer,
      width: '34%',
      sortValue: (row) => row.player.name,
      render: (row) => (
        <span className={s.player}>
          <SkinHead skin={row.player.skin} name={row.player.name} size={20} />
          {row.player.name}
          {active?.targetUuid === row.player.uuid ? <Badge tone="danger">{t.badge}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'mode',
      title: t.colMode,
      width: '18%',
      sortValue: (row) => row.gamemode,
      render: (row) => row.gamemode,
    },
    {
      key: 'place',
      title: t.colPlace,
      sortValue: (row) => row.worldLabel,
      render: (row) =>
        active?.targetUuid === row.player.uuid && active.mode === 'interrogation' && record.data
          ? t.place(row.worldLabel, fmtCoords(record.data.interrogationRoom))
          : t.place(row.worldLabel, fmtCoords(row.position)),
    },
    {
      key: 'ping',
      title: t.colPing,
      width: '13%',
      align: 'right',
      sortValue: (row) => row.pingMs,
      render: (row) => de.data.ping(row.pingMs),
    },
  ];

  const state = combineStates(online.state === 'empty' ? 'ready' : online.state, record.state);
  const lockState = active ? 'active' : lifted ? 'lifted' : 'none';

  return (
    <AppFrame
      scroll={false}
      state={state}
      emptyText={t.noneOnline}
      emptyIcon="lockdown"
      onRetry={() => {
        online.reload();
        record.reload();
      }}
      status={[
        active ? t.statusActive(active.targetName) : lifted ? t.statusLifted : t.statusNone,
        online.data ? t.onlineCount(players.length, online.data.slots) : de.common.loading,
        de.data.source,
      ]}
    >
      <div className={s.root} data-lockdown-state={lockState}>
        {active ? (
          <div className={s.banner} role="alert" data-lockdown-banner="true">
            <Icon name="lockdown" size={16} />
            <strong>{t.banner(active.targetName, formatTime(active.since, true))}</strong>
            <span>
              {active.mode === 'interrogation' && record.data
                ? t.bannerRoom(fmtCoords(record.data.interrogationRoom))
                : t.bannerFrozen}
            </span>
            <Button
              className={s.liftButton}
              onClick={() => void lift()}
              disabled={working}
              data-lockdown-lift="true"
            >
              {t.lift}
            </Button>
          </div>
        ) : lifted ? (
          <div className={s.lifted} role="status" data-lockdown-lifted="true">
            <Icon name="info" size={16} />
            {t.lifted(lifted.targetName, formatTime(lifted.at, true))}
          </div>
        ) : null}
        <div className={s.top}>
          <GroupBox title={t.online} className={s.onlineBox}>
            <ListView
              aria-label={t.online}
              className={s.onlineList}
              columns={columns}
              rows={players}
              rowKey={(row) => row.player.uuid}
              selectedKey={selected}
              onSelect={(row) => setSelected(row.player.uuid)}
              emptyText={serverUp ? t.noneOnline : de.players.serverOffline}
            />
          </GroupBox>
          <GroupBox title={t.panel} className={s.panel}>
            <p className={s.target} data-lockdown-target="true">
              <span className={s.dim}>{t.target}:</span>{' '}
              {target ? (
                <span className={s.player}>
                  <SkinHead skin={target.player.skin} name={target.player.name} size={20} />
                  <strong>{target.player.name}</strong>
                </span>
              ) : (
                t.noTarget
              )}
            </p>
            <div className={s.options} role="radiogroup" aria-label={t.mode}>
              <Radio
                name="lockdown-mode"
                label={t.modeFreeze}
                checked={mode === 'freeze'}
                onChange={() => setMode('freeze')}
                disabled={Boolean(active)}
              />
              <Radio
                name="lockdown-mode"
                label={t.modeInterrogation}
                checked={mode === 'interrogation'}
                onChange={() => setMode('interrogation')}
                disabled={Boolean(active)}
              />
            </div>
            <div className={s.options}>
              <Checkbox label={t.optBlock} checked={block} onChange={setBlock} disabled={Boolean(active)} />
              <Checkbox
                label={t.optIsolate}
                checked={isolate}
                onChange={setIsolate}
                disabled={Boolean(active)}
              />
              <Checkbox
                label={t.optCombatLog}
                checked={combat}
                onChange={setCombat}
                disabled={Boolean(active)}
              />
            </div>
            <TextArea
              label={t.reason}
              rows={2}
              value={reason}
              onChange={setReason}
              placeholder={t.reasonHint}
              disabled={Boolean(active)}
            />
            <Button
              danger
              isDefault
              className={s.trigger}
              disabled={!target || Boolean(active) || working}
              onClick={() => void trigger()}
              data-lockdown-trigger="true"
            >
              {t.trigger}
            </Button>
          </GroupBox>
        </div>
        {record.data ? (
          <Tabs
            className={s.tabs}
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'chat', label: t.tabChat, content: <InterrogationChat record={record.data} /> },
              { id: 'combat', label: t.tabCombat, content: <CombatLog record={record.data} /> },
              { id: 'protocol', label: t.tabProtocol, content: <Protocol record={record.data} /> },
            ]}
          />
        ) : null}
      </div>
    </AppFrame>
  );
}
