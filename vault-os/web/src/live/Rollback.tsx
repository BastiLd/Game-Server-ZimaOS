'use client';

import { useEffect, useState } from 'react';
import type { AppWindowProps } from '@/apps/registry';
import { useQuery } from '@/data';
import { fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { AppFrame } from '@/os/AppFrame';
import { showInfo, showWarning } from '@/os/dialogs';
import { Badge, Button, Checkbox, GroupBox, NumberStepper, Radio, Select } from '@/ui';
import { call } from './api';
import s from './live.module.css';
import { LogTable } from './LogTable';
import { worldName } from './names';
import { useLiveServer } from './server';
import { serverNow, useRight } from './session';
import type { PreviewReply, RollbackReply } from './types';
import { reasonOf } from './useLog';

const t = live.rollback;
const ACTIONS = ['break', 'place', 'explosion', 'container', 'state', 'entity'] as const;
type Action = (typeof ACTIONS)[number];
const RANGES = [15, 60, 180, 720, 1440, 4320, 10080] as const;
const EVERYONE = '';
const POLL_MS = 3000;

interface Choice {
  actions: Action[];
  player: string;
  minutes: number;
  area: boolean;
  world: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * ROLLBACK_CONSOLE on a real server. The page only counts and lists; the world changes after the
 * person has seen the preview in the game and typed /vl confirm there. (Opus 5.6)
 */
export default function Rollback({ params }: AppWindowProps) {
  const right = useRight('rollback');
  const server = useLiveServer((state) => state.server);
  const worlds = server?.worlds ?? [];
  const players = useQuery('players', (provider) => provider.listPlayers());
  const status = useQuery('live-rollback', () =>
    right ? call<RollbackReply>('/rollback', { idle: true }) : Promise.resolve(null),
  );
  const [choice, setChoice] = useState<Choice>(() => ({
    actions: ['break', 'place', 'explosion', 'container'],
    player: params.player ?? EVERYONE,
    minutes: 60,
    area: params.x !== undefined,
    world: params.world ?? '',
    x: Number(params.x ?? 0),
    z: Number(params.z ?? 0),
    radius: 20,
  }));
  const [preview, setPreview] = useState<{ body: Record<string, unknown>; answer: PreviewReply } | null>(
    null,
  );
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const { reload } = status;
  useEffect(() => {
    if (!right) return undefined;
    const timer = window.setInterval(() => !document.hidden && reload(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [right, reload]);

  const world = worlds.find((one) => one.name === choice.world) ?? worlds[0];
  const change = (part: Partial<Choice>) => {
    setChoice((now) => ({ ...now, ...part }));
    setStale(true);
  };
  const names = (players.data ?? []).map((player) => player.name);
  if (choice.player && !names.includes(choice.player)) names.unshift(choice.player);

  const count = async (): Promise<void> => {
    if (!choice.actions.length) return void showWarning(t.needWhat);
    if (!choice.player && !choice.area) return void showWarning(t.needWho);
    const to = serverNow();
    const body: Record<string, unknown> = {
      from: String(Math.round(to - choice.minutes * 60_000)),
      to: String(Math.round(to)),
      actions: choice.actions,
      players: choice.player ? [choice.player] : [],
    };
    if (choice.area && world)
      body.area = {
        world: world.name,
        minX: choice.x - choice.radius,
        maxX: choice.x + choice.radius,
        minY: world.minY,
        maxY: world.maxY,
        minZ: choice.z - choice.radius,
        maxZ: choice.z + choice.radius,
      };
    setBusy(true);
    try {
      setPreview({ body, answer: await call<PreviewReply>('/rollback/preview', { body }) });
      setStale(false);
    } catch (error) {
      void showWarning(reasonOf(error));
    } finally {
      setBusy(false);
    }
  };

  const send = async (path: string, body: Record<string, unknown>, text: string): Promise<void> => {
    setBusy(true);
    try {
      await call(path, { body });
      reload();
      void showInfo(text, t.sentTitle);
    } catch (error) {
      const problem = reasonOf(error);
      void showWarning((error as { code?: string }).code === 'offline' && status.data ? t.offline : problem);
    } finally {
      setBusy(false);
    }
  };

  const now = status.data;
  const online = now?.online ?? false;
  const free = now?.state === 'idle' || now?.state === 'waiting';
  const answer = preview?.answer;
  return (
    <AppFrame
      scroll={false}
      state={right ? 'ready' : 'empty'}
      emptyText={live.errors.right}
      emptyIcon="rollback"
      status={[now ? t.states[now.state] : de.common.loading, live.source]}
    >
      <div className={s.fill}>
        <p className={s.dim}>{t.intro}</p>
        <div className={s.boxes}>
          <GroupBox title={t.what}>
            <div className={s.checks}>
              {ACTIONS.map((action) => (
                <Checkbox
                  key={action}
                  label={t.actions[action]}
                  checked={choice.actions.includes(action)}
                  onChange={(on) =>
                    change({
                      actions: on
                        ? [...choice.actions, action]
                        : choice.actions.filter((other) => other !== action),
                    })
                  }
                  data-rollback-action={action}
                />
              ))}
            </div>
          </GroupBox>
          <GroupBox title={`${t.who}, ${t.when}, ${t.where}`}>
            <div className={s.stack}>
              <span className={s.row}>
                <Select
                  label={t.player}
                  value={choice.player}
                  options={[
                    { value: EVERYONE, label: t.everyone },
                    ...names.map((name) => ({ value: name, label: name })),
                  ]}
                  onChange={(player) => change({ player })}
                  width={130}
                />
                <Select
                  label={t.last}
                  value={String(choice.minutes)}
                  options={RANGES.map((minutes) => ({
                    value: String(minutes),
                    label: t.ranges[minutes] ?? '',
                  }))}
                  onChange={(minutes) => change({ minutes: Number(minutes) })}
                  width={112}
                />
              </span>
              <span className={s.row} role="radiogroup" aria-label={t.where}>
                <Radio
                  name="rollback-where"
                  label={t.everywhere}
                  checked={!choice.area}
                  onChange={() => change({ area: false })}
                />
                <Radio
                  name="rollback-where"
                  label={t.around}
                  checked={choice.area}
                  onChange={() => change({ area: true })}
                  data-rollback-around="true"
                />
              </span>
              <span className={s.row}>
                <NumberStepper
                  aria-label={t.around}
                  value={choice.radius}
                  onChange={(radius) => change({ radius })}
                  min={1}
                  max={500}
                  width={62}
                  disabled={!choice.area}
                />
                <span>{t.radius}</span>
                {(['x', 'z'] as const).map((axis) => (
                  <NumberStepper
                    key={axis}
                    label={live.protocol[axis]}
                    value={choice[axis]}
                    onChange={(value) => change({ [axis]: Math.round(value) })}
                    min={-30_000_000}
                    max={30_000_000}
                    width={74}
                    disabled={!choice.area}
                  />
                ))}
                {worlds.length > 1 ? (
                  <Select
                    aria-label={live.protocol.world}
                    value={world?.name ?? ''}
                    options={worlds.map((one) => ({ value: one.name, label: worldName(one.name) }))}
                    onChange={(name) => change({ world: name })}
                    width={104}
                    disabled={!choice.area}
                  />
                ) : null}
              </span>
            </div>
          </GroupBox>
        </div>
        <div className={s.row}>
          <Button isDefault disabled={busy} onClick={() => void count()} data-rollback-count="true">
            {t.preview}
          </Button>
          <Button
            danger
            disabled={busy || stale || !answer?.total || !online || !free}
            title={online ? undefined : t.offline}
            onClick={() => preview && void send('/rollback/start', preview.body, t.sent)}
            data-rollback-start="true"
          >
            {t.start}
          </Button>
          <span
            className={s.dim}
            role="status"
            data-rollback-total={answer && !stale ? answer.total : undefined}
          >
            {busy
              ? de.common.loading
              : !answer
                ? ''
                : stale
                  ? t.changed
                  : answer.total
                    ? `${t.found(answer.total, answer.chunks)}${answer.total > answer.rows.length ? ` ${t.shown(answer.rows.length)}` : ''}${online ? '' : ` ${t.offline}`}`
                    : t.nothing}
          </span>
        </div>
        <LogTable
          rows={stale ? [] : (answer?.rows ?? [])}
          label={t.listAria}
          emptyText={answer && !stale ? t.nothing : ''}
        />
        <GroupBox title={t.history}>
          <div className={s.row}>
            <div className={`${s.history} ${s.grow}`} data-rollback-history={now?.rows.length ?? 0}>
              {now?.rows.length ? (
                now.rows.map((row) => (
                  <div key={row.at}>
                    <span className={s.mono}>{fmtDateTime(row.at)}</span> {row.actor ?? '–'}:{' '}
                    {t.historyLine(row.blocks, row.items, row.entities)}{' '}
                    {row.reverted ? <Badge tone="muted">{t.reverted}</Badge> : null}{' '}
                    <span className={s.dim}>{row.query}</span>
                  </div>
                ))
              ) : (
                <span className={s.dim}>{t.noHistory}</span>
              )}
            </div>
            <Button
              size="small"
              disabled={busy || !online || !free || !now?.rows.some((row) => !row.reverted)}
              title={online ? undefined : t.offline}
              onClick={() => void send('/rollback/undo', {}, t.sentUndo)}
              data-rollback-undo="true"
            >
              {t.undo}
            </Button>
          </div>
        </GroupBox>
      </div>
    </AppFrame>
  );
}
