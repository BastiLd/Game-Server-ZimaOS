'use client';

import { useState } from 'react';
import { CASE_DATE } from '@/config/brand';
import { getProvider, useQuery } from '@/data';
import { fmtCoords } from '@/data/format';
import { fmtClock, fmtDate, tryDate } from '@/data/time';
import type { RollbackAction, RollbackChange, RollbackPreview, RollbackQuery, Vec3 } from '@/data/types';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { liveNow, useLiveNow } from '@/os/clock';
import { secure, showProgress } from '@/os/dialogs';
import { logAudit } from '@/state/audit';
import { pickOnMap } from '@/state/mapPick';
import { serverIsUp, useServerStore } from '@/state/server';
import {
  Badge,
  Button,
  Checkbox,
  GroupBox,
  Icon,
  ListView,
  NumberStepper,
  Radio,
  Slider,
  TextField,
  TimeField,
  cx,
  type Column,
} from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './rollback.module.css';

const t = de.rollback;
const ACTIONS: readonly RollbackAction[] = ['break', 'place', 'state', 'container', 'explosion'];
const AXES = ['X', 'Y', 'Z'] as const;
const LARGE = 100_000;
const UNDO_MS = 30_000;
const [YEAR, MONTH, DAY] = CASE_DATE.split('-');
const DEFAULT_DATE = `${DAY}.${MONTH}.${YEAR}`;
const count = (n: number): string => n.toLocaleString('de-DE');

interface Form {
  date: string;
  from: number;
  to: number;
  min: Vec3;
  max: Vec3;
  everyone: boolean;
  players: string[];
  actions: RollbackAction[];
  backup: boolean;
}
const DEFAULT_FORM: Form = {
  date: DEFAULT_DATE,
  from: 33 * 60,
  to: 34 * 60,
  min: [140, -8, -20],
  max: [155, 14, -8],
  everyone: true,
  players: [],
  actions: [...ACTIONS],
  backup: true,
};

type Outcome = { kind: 'done'; blocks: number; until: number } | { kind: 'undone' } | null;

const columns: Array<Column<RollbackChange>> = [
  { key: 'time', title: t.colTime, width: 102, sortValue: (r) => r.at, render: (r) => fmtClock(r.at, true) },
  { key: 'block', title: t.colBlock, sortValue: (r) => r.block, render: (r) => r.block },
  { key: 'pos', title: t.colPosition, width: 96, render: (r) => fmtCoords(r.position) },
  { key: 'change', title: t.colChange, render: (r) => t.change(r.before, r.after) },
  { key: 'source', title: t.colSource, width: 98, sortValue: (r) => r.source, render: (r) => r.source },
];

function Layer({
  title,
  changes,
  after,
  box,
  y,
}: {
  title: string;
  changes: readonly RollbackChange[];
  after: boolean;
  box: { minX: number; maxX: number; minZ: number; maxZ: number };
  y: number;
}) {
  const cols = box.maxX - box.minX + 1;
  const rows = box.maxZ - box.minZ + 1;
  const cell = Math.max(6, Math.min(14, Math.floor(224 / Math.max(cols, rows))));
  return (
    <figure className={s.layer} data-rollback-layer={after ? 'after' : 'before'}>
      <figcaption>{title}</figcaption>
      <div
        className={s.grid}
        style={{
          width: cols * cell + 1,
          height: rows * cell + 1,
          backgroundSize: `${cell}px ${cell}px`,
        }}
      >
        {changes
          .filter((row) => row.position[1] === y)
          .map((row) => (
            <span
              key={row.id}
              className={cx(s.tile, after && s.tileOn)}
              data-kind={row.blockKind}
              title={t.tile(row.block, row.position[0], row.position[2], after ? row.after : row.before)}
              style={{
                left: (row.position[0] - box.minX) * cell,
                top: (row.position[2] - box.minZ) * cell,
                width: cell + 1,
                height: cell + 1,
              }}
            />
          ))}
      </div>
    </figure>
  );
}

/** ROLLBACK.exe (PLAN 9.18). */
export default function Rollback(_props: AppWindowProps) {
  const players = useQuery('players', (p) => p.listPlayers());
  const serverUp = useServerStore((state) => serverIsUp(state.status));
  const now = useLiveNow(1000);
  const [form, setForm] = useState<Form>(DEFAULT_FORM);
  const [preview, setPreview] = useState<{ key: string; result: RollbackPreview } | null>(null);
  const [busy, setBusy] = useState(false);
  const [layerY, setLayerY] = useState(12);
  const [selected, setSelected] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]): void =>
    setForm((current) => ({ ...current, [key]: value }));
  const setAxis = (which: 'min' | 'max', axis: number, value: number): void =>
    setForm((current) => {
      const next = [...current[which]] as [number, number, number];
      next[axis] = value;
      return { ...current, [which]: next };
    });

  const dayStart = tryDate(form.date);
  const dateWrong = dayStart === undefined;
  const periodWrong = form.to < form.from;
  const span = (axis: number): number => Math.abs(form.max[axis as 0] - form.min[axis as 0]) + 1;
  const volume = span(0) * span(1) * span(2);
  const noPlayers = !form.everyone && form.players.length === 0;
  const key = JSON.stringify(form);
  const current = preview && preview.key === key ? preview.result : null;
  const stale = Boolean(preview) && !current;
  const changes = current?.changes ?? [];
  const levels = [...new Set(changes.map((row) => row.position[1]))].sort((a, b) => b - a);
  const minY = Math.min(form.min[1], form.max[1]);
  const maxY = Math.max(form.min[1], form.max[1]);
  const y = Math.max(minY, Math.min(maxY, layerY));
  const box = {
    minX: Math.min(form.min[0], form.max[0]),
    maxX: Math.max(form.min[0], form.max[0]),
    minZ: Math.min(form.min[2], form.max[2]),
    maxZ: Math.max(form.min[2], form.max[2]),
  };
  // A huge region would give tiles too small to see: show the part around the changes.
  const tight =
    changes.length && (box.maxX - box.minX > 40 || box.maxZ - box.minZ > 40)
      ? {
          minX: Math.min(...changes.map((row) => row.position[0])) - 4,
          maxX: Math.max(...changes.map((row) => row.position[0])) + 4,
          minZ: Math.min(...changes.map((row) => row.position[2])) - 4,
          maxZ: Math.max(...changes.map((row) => row.position[2])) + 4,
        }
      : box;

  const runPreview = (): void => {
    if (dayStart === undefined || periodWrong) return;
    const query: RollbackQuery = {
      from: dayStart + form.from * 1000,
      to: dayStart + form.to * 1000 + 999,
      min: form.min,
      max: form.max,
      players: form.everyone ? null : form.players,
      actions: form.actions,
    };
    setBusy(true);
    setOutcome(null);
    void getProvider()
      .previewRollback(query)
      .then((result) => {
        setPreview({ key, result });
        const first = result.changes[0];
        if (first) setLayerY(first.position[1]);
        setSelected(null);
      })
      .finally(() => setBusy(false));
  };
  const pickRegion = async (): Promise<void> => {
    const region = await pickOnMap('region');
    if (!region) return;
    setForm((currentForm) => ({
      ...currentForm,
      min: [region.minX, currentForm.min[1], region.minZ],
      max: [region.maxX, currentForm.max[1], region.maxZ],
    }));
  };
  const run = async (): Promise<void> => {
    if (!current || !changes.length) return;
    if (!(await secure({ action: t.runAction, auth: true }))) return;
    if (form.backup) await showProgress(t.backupProgress, 1500, t.progressTitle);
    await showProgress(t.progress, 2600, t.progressTitle);
    setOutcome({ kind: 'done', blocks: changes.length, until: liveNow() + UNDO_MS });
    logAudit(
      de.audit.rollbackRun,
      de.audit.rollbackTarget(changes.length, t.regionText(fmtCoords(form.min), fmtCoords(form.max))),
    );
  };
  const undoLeft = outcome?.kind === 'done' ? Math.ceil((outcome.until - now) / 1000) : 0;

  return (
    <AppFrame state={players.state} onRetry={players.reload} emptyIcon="rollback">
      <div className={s.window}>
        <div className={s.band} role="note" data-rollback-band="true">
          <Icon name="warning" size={16} />
          <span>{form.backup ? t.warning : t.warningNoBackup}</span>
        </div>
        <div className={s.body}>
          <div className={s.form}>
            <div className={s.fields}>
              <GroupBox title={t.period}>
                <div className={s.row}>
                  <TextField
                    label={t.date}
                    inline
                    mono
                    width={104}
                    value={form.date}
                    placeholder={t.dateHint}
                    invalid={dateWrong}
                    onChange={(value) => set('date', value)}
                    data-rollback-date="true"
                  />
                </div>
                <div className={s.row}>
                  <TimeField
                    label={t.from}
                    aria-label={t.fromAria}
                    value={form.from}
                    onChange={(v) => set('from', v)}
                  />
                  <TimeField
                    label={t.to}
                    aria-label={t.toAria}
                    value={form.to}
                    onChange={(v) => set('to', v)}
                  />
                </div>
                {dateWrong ? <p className={s.error}>{t.dateWrong}</p> : null}
                {periodWrong ? <p className={s.error}>{t.periodWrong}</p> : null}
              </GroupBox>
              <GroupBox title={t.region}>
                <div className={s.axes}>
                  {AXES.map((axis, i) => (
                    <div key={axis} className={s.row}>
                      <NumberStepper
                        label={t.axisFrom(axis)}
                        value={form.min[i] ?? 0}
                        min={-30000}
                        max={30000}
                        width={72}
                        onChange={(value) => setAxis('min', i, value)}
                      />
                      <NumberStepper
                        label={t.to}
                        aria-label={t.axisTo(axis)}
                        value={form.max[i] ?? 0}
                        min={-30000}
                        max={30000}
                        width={72}
                        onChange={(value) => setAxis('max', i, value)}
                      />
                    </div>
                  ))}
                </div>
                <div className={s.row}>
                  <Button size="small" onClick={() => void pickRegion()} data-rollback-pick="true">
                    {t.pickOnMap}
                  </Button>
                  <span className={s.volume} data-rollback-volume={volume}>
                    {t.volume(count(volume))}
                  </span>
                </div>
                {volume >= LARGE ? (
                  <p className={s.warn} data-rollback-large="true">
                    <Icon name="warning" size={16} /> {t.tooLarge(count(volume))}
                  </p>
                ) : null}
              </GroupBox>
              <GroupBox title={t.playerFilter}>
                <div className={s.row} role="radiogroup" aria-label={t.playerFilter}>
                  <Radio
                    name="rollback-players"
                    label={t.allPlayers}
                    checked={form.everyone}
                    onChange={() => set('everyone', true)}
                  />
                  <Radio
                    name="rollback-players"
                    label={t.somePlayers}
                    checked={!form.everyone}
                    onChange={() => set('everyone', false)}
                    data-rollback-some="true"
                  />
                </div>
                {form.everyone ? null : (
                  <div className={s.checks}>
                    {(players.data ?? [])
                      .filter((p) => p.caseRole)
                      .map((p) => (
                        <Checkbox
                          key={p.uuid}
                          label={p.name}
                          checked={form.players.includes(p.name)}
                          onChange={(on) =>
                            set(
                              'players',
                              on ? [...form.players, p.name] : form.players.filter((n) => n !== p.name),
                            )
                          }
                          data-rollback-player={p.name}
                        />
                      ))}
                    {noPlayers ? <p className={s.error}>{t.noPlayerPicked}</p> : null}
                  </div>
                )}
              </GroupBox>
              <GroupBox title={t.actions}>
                <div className={s.checks}>
                  {ACTIONS.map((action) => (
                    <Checkbox
                      key={action}
                      label={t.actionNames[action]}
                      checked={form.actions.includes(action)}
                      onChange={(on) =>
                        set(
                          'actions',
                          on ? [...form.actions, action] : form.actions.filter((a) => a !== action),
                        )
                      }
                      data-rollback-action={action}
                    />
                  ))}
                </div>
              </GroupBox>
            </div>
            <Checkbox
              label={t.backup}
              checked={form.backup}
              onChange={(on) => set('backup', on)}
              data-rollback-backup="true"
            />
            <div className={s.row}>
              <Button
                onClick={runPreview}
                disabled={busy || dateWrong || periodWrong}
                data-rollback-preview="true"
              >
                {t.preview}
              </Button>
              <Button
                danger
                onClick={() => void run()}
                disabled={!serverUp || busy || !changes.length}
                data-rollback-run="true"
              >
                {t.run}
              </Button>
            </div>
            {serverUp ? null : (
              <p className={s.warn} data-rollback-offline="true">
                <Icon name="warning" size={16} /> {t.offline}
              </p>
            )}
          </div>

          <div className={s.result} aria-live="polite">
            {outcome ? (
              <div className={s.outcome} data-rollback-outcome={outcome.kind}>
                <Icon name={outcome.kind === 'done' ? 'check' : 'info'} size={16} />
                <span>{outcome.kind === 'done' ? t.done(outcome.blocks) : t.undone}</span>
                {outcome.kind === 'done' && undoLeft > 0 ? (
                  <>
                    <Button
                      size="small"
                      onClick={() => {
                        setOutcome({ kind: 'undone' });
                        logAudit(de.audit.rollbackUndone);
                      }}
                      data-rollback-undo="true"
                    >
                      {t.undo}
                    </Button>
                    <span className={s.left}>{t.undoLeft(undoLeft)}</span>
                  </>
                ) : null}
              </div>
            ) : null}
            {busy ? (
              <p className={s.hint} data-rollback-state="busy">
                <Icon name="hourglass" size={16} /> {t.previewBusy}
              </p>
            ) : stale ? (
              <p className={s.hint} data-rollback-state="stale">
                {t.stale}
              </p>
            ) : !current ? (
              <p className={s.hint} data-rollback-state="idle">
                {t.previewHint}
              </p>
            ) : !changes.length ? (
              <p className={s.hint} data-rollback-state="empty">
                {t.empty}
              </p>
            ) : (
              <>
                <p className={s.summary} data-rollback-state="ready" data-rollback-summary="true">
                  <Badge tone="info">{t.result(changes.length, current.chunks)}</Badge>
                  <span className={s.dateText}>{dayStart === undefined ? '' : fmtDate(dayStart)}</span>
                </p>
                <ListView
                  aria-label={t.tableAria}
                  columns={columns}
                  rows={changes}
                  rowKey={(row) => row.id}
                  selectedKey={selected}
                  onSelect={(row) => {
                    setSelected(row.id);
                    setLayerY(row.position[1]);
                  }}
                  initialSort={{ key: 'time', dir: 'asc' }}
                />
                <GroupBox title={t.layers} className={s.layers}>
                  <div className={s.row}>
                    <span className={s.yValue} data-rollback-y={y}>
                      {t.layerY(y)}
                    </span>
                    <Slider
                      aria-label={t.layerAria}
                      value={y}
                      min={minY}
                      max={maxY}
                      step={1}
                      onChange={setLayerY}
                      width={170}
                    />
                    <span className={s.jump} role="group" aria-label={t.layerJump}>
                      {levels.map((level) => (
                        <Button
                          key={level}
                          size="small"
                          pressed={level === y}
                          onClick={() => setLayerY(level)}
                          data-rollback-level={level}
                        >
                          {t.layerY(level)}
                        </Button>
                      ))}
                    </span>
                  </div>
                  <div className={s.pair}>
                    <Layer title={t.before} changes={changes} after={false} box={tight} y={y} />
                    <Layer title={t.after} changes={changes} after box={tight} y={y} />
                  </div>
                  {changes.some((row) => row.position[1] === y) ? null : (
                    <p className={s.hint}>{t.layerEmpty}</p>
                  )}
                </GroupBox>
              </>
            )}
          </div>
        </div>
      </div>
    </AppFrame>
  );
}
