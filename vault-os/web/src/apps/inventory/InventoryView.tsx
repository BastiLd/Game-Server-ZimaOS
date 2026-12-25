'use client';

import { useMemo, useState } from 'react';
import {
  useQuery,
  type InventoryMoment,
  type InventorySnapshot,
  type InvItem,
  type InvSlot,
  type Player,
} from '@/data';
import { LIVE } from '@/config/live';
import { fmtClock, fmtDateTime } from '@/data/time';
import { de } from '@/i18n/de';
import { live as liveTexts } from '@/i18n/p13/live';
import { ask, secure, showInfo } from '@/os/dialogs';
import { launch } from '@/os/launch';
import { logAudit } from '@/state/audit';
import { clearInventory, giveItem, removeItem, useInventoryStore, withEdits } from '@/state/inventory';
import { useModerationStore } from '@/state/moderation';
import { serverIsUp, useServerStore } from '@/state/server';
import { Badge, Button, cx, GroupBox, Select, Tabs, Tooltip, type SelectOption } from '@/ui';
import { ItemIcon } from '../shared/ItemIcon';
import { askGive } from './give';
import s from './inventory.module.css';

const t = de.inventory;
type Area = 'hotbar' | 'main' | 'armor' | 'offhand' | 'ender';
interface SlotRef {
  area: Area;
  index: number;
}
type Mark = 'added' | 'removed';

const key = (area: Area, index: number): string => `${area}:${index}`;

export function momentLabel(moment: InventoryMoment, viewedUuid: string): string {
  const withMs = moment.kind === 'event';
  // (Opus 5.6) A real server keeps the inventories of many days.
  const time = LIVE && withMs ? fmtDateTime(moment.at) : fmtClock(moment.at, withMs);
  const base =
    moment.kind === 'live'
      ? t.moments.live(time)
      : moment.kind === 'join'
        ? t.moments.join(time)
        : moment.kind === 'leave'
          ? t.moments.leave(time)
          : t.moments.event(time, moment.note ?? '');
  return moment.playerUuid === viewedUuid ? base : `${base}${t.moments.other(moment.playerName)}`;
}

function slotLabel(area: Area, index: number): string {
  if (area === 'armor') return t.armorNames[index] ?? t.areas.armor;
  if (area === 'offhand') return t.areas.offhand;
  return t.slot(t.areas[area], index + 1);
}

function tooltip(item: InvItem): string {
  const lines = [item.count > 1 ? `${item.count}× ${item.name}` : item.name];
  if (item.enchantments?.length) lines.push(item.enchantments.join(', '));
  if (item.durability)
    lines.push(`${t.durability} ${t.durabilityValue(item.durability[0], item.durability[1])}`);
  if (item.dnaId) lines.push(`${t.dna} ${item.dnaId}`);
  if (item.batchId) lines.push(`${t.batch} ${item.batchId}`);
  if (item.firstSeen) lines.push(t.firstSeen(fmtClock(item.firstSeen.at, true), item.firstSeen.by));
  return lines.join('\n');
}

function slotsOf(snapshot: InventorySnapshot, area: Area): InvSlot[] {
  return area === 'offhand' ? [snapshot.offhand] : snapshot[area];
}
const AREAS: Area[] = ['hotbar', 'main', 'armor', 'offhand', 'ender'];

/** Slot by slot: what is new in `current` and what is missing compared with `other`. */
function diff(current: InventorySnapshot, other: InventorySnapshot) {
  const marks = new Map<string, Mark>();
  const ghosts = new Map<string, InvItem>();
  const lines: Array<{ mark: Mark; label: string; name: string }> = [];
  for (const area of AREAS) {
    const now = slotsOf(current, area);
    const then = slotsOf(other, area);
    for (let i = 0; i < Math.max(now.length, then.length); i += 1) {
      const a = now[i] ?? null;
      const b = then[i] ?? null;
      if (a && (!b || b.type !== a.type || b.dnaId !== a.dnaId)) {
        marks.set(key(area, i), 'added');
        lines.push({ mark: 'added', label: slotLabel(area, i), name: a.name });
      }
      if (b && (!a || a.type !== b.type || a.dnaId !== b.dnaId)) {
        if (!a) {
          marks.set(key(area, i), 'removed');
          ghosts.set(key(area, i), b);
        }
        lines.push({ mark: 'removed', label: slotLabel(area, i), name: b.name });
      }
    }
  }
  return { marks, ghosts, lines };
}

export function InventoryView({
  player,
  embedded = false,
  initialMoment,
}: {
  player: Player;
  /** Inside SPIELER.exe the view has less room. */
  embedded?: boolean;
  initialMoment?: string;
}) {
  const uuid = player.uuid;
  const status = useServerStore((server) => server.status);
  const gone = useModerationStore((state) => state.gone[player.name]);
  const up = serverIsUp(status) && gone === undefined;
  const edits = useInventoryStore((state) => state.edits);
  const moments = useQuery(`inv-moments:${uuid}`, (p) => p.listInventoryMoments(uuid));
  const [momentId, setMomentId] = useState<string | null>(initialMoment ?? null);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [tab, setTab] = useState('inventory');

  const offered = useMemo(
    () => (moments.data ?? []).filter((m) => up || m.kind !== 'live'),
    [moments.data, up],
  );
  const moment = offered.find((m) => m.id === momentId) ?? offered[0] ?? null;
  const owner = moment?.playerUuid ?? uuid;
  const snap = useQuery(
    `inv:${owner}:${moment?.id ?? 'none'}`,
    (p) => (moment ? p.getInventory(owner, moment.id) : Promise.resolve(null)),
    (data) => data === null,
  );
  const others = offered.filter((m) => m.id !== moment?.id);
  const compareMoment = others.find((m) => m.id === compareId) ?? null;
  const compare = useQuery(
    `inv-compare:${compareMoment?.playerUuid ?? ''}:${compareMoment?.id ?? 'none'}`,
    (p) =>
      compareMoment ? p.getInventory(compareMoment.playerUuid, compareMoment.id) : Promise.resolve(null),
  );

  const snapshot = snap.state === 'ready' ? withEdits(snap.data, uuid, edits) : null;
  const delta =
    snapshot && compareMoment && compare.data
      ? diff(snapshot, withEdits(compare.data, uuid, edits) ?? compare.data)
      : null;
  const hasLive = (moments.data ?? []).some((m) => m.kind === 'live');
  const live = moment?.kind === 'live' && up;
  const chosen = snapshot && selected ? (slotsOf(snapshot, selected.area)[selected.index] ?? null) : null;

  const allowed = (label: string) => secure({ action: t.actionText(label, player.name), auth: true });
  const removeChosen = async () => {
    if (!selected || !chosen || !(await allowed(t.remove))) return;
    if (await removeItem(uuid, selected.area, selected.index))
      logAudit(de.audit.itemRemoved, `${player.name}: ${chosen.count}× ${chosen.name}`);
  };
  const give = async () => {
    const wanted = await askGive(player.name);
    if (!wanted || !(await allowed(t.give))) return;
    const placed = await giveItem(uuid, wanted.type, wanted.count);
    logAudit(de.audit.itemGiven, `${player.name}: ${placed}× ${wanted.name}`);
    if (placed < wanted.count) void showInfo(t.full(placed, wanted.count), t.fullTitle);
  };
  const clear = async () => {
    if ((await ask(t.clearAsk(player.name), { title: t.clear, danger: true })) !== 'yes') return;
    if (!(await allowed(t.clear))) return;
    if (await clearInventory(uuid)) logAudit(de.audit.inventoryCleared, player.name);
  };

  const renderSlot = (area: Area, index: number, item: InvSlot) => {
    const id = key(area, index);
    const mark = delta?.marks.get(id);
    const ghost = delta?.ghosts.get(id) ?? null;
    const shown = item ?? ghost;
    const label = slotLabel(area, index);
    const isSelected = selected?.area === area && selected.index === index;
    const button = (
      <button
        type="button"
        className={cx(
          s.slot,
          isSelected && s.slotSelected,
          mark === 'added' && s.slotAdded,
          mark === 'removed' && s.slotRemoved,
        )}
        aria-label={item ? t.slotItem(label, item.name, item.count) : t.slotEmpty(label)}
        aria-pressed={isSelected}
        onClick={() => setSelected({ area, index })}
        data-slot={id}
        data-slot-item={item?.type}
        data-slot-mark={mark}
      >
        {shown ? (
          <span className={cx(s.icon, !item && s.ghost)}>
            <ItemIcon id={shown.type} size={32} />
          </span>
        ) : null}
        {item?.dnaId ? <span className={s.corner} data-dna-corner="true" /> : null}
        {item?.batchId ? <span className={s.stripe} data-batch-stripe="true" /> : null}
        {item && item.count > 1 ? <span className={s.count}>{item.count}</span> : null}
      </button>
    );
    return item ? (
      <Tooltip key={id} text={tooltip(item)}>
        {button}
      </Tooltip>
    ) : (
      <span key={id} className={s.slotWrap}>
        {button}
      </span>
    );
  };

  const grid = (area: Area, slots: InvSlot[], columns: number) => (
    <div
      className={s.grid}
      style={{ gridTemplateColumns: `repeat(${columns}, auto)` }}
      role="group"
      aria-label={t.areas[area]}
    >
      {slots.map((item, i) => renderSlot(area, i, item))}
    </div>
  );

  const momentOptions: Array<SelectOption<string>> = offered.map((m) => ({
    value: m.id,
    label: momentLabel(m, uuid),
  }));
  const compareOptions: Array<SelectOption<string>> = others.map((m) => ({
    value: m.id,
    label: momentLabel(m, uuid),
  }));

  const body = () => {
    if (moments.state === 'loading' || snap.state === 'loading')
      return (
        <p className={s.note} role="status" data-inventory-state="loading">
          {de.common.loading}
        </p>
      );
    if (!moment)
      return (
        <p className={s.note} data-inventory-state="none">
          {t.noMoments}
        </p>
      );
    if (!snapshot)
      return (
        <p className={s.missing} data-inventory-state="missing">
          {t.missing}
        </p>
      );
    return (
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'inventory',
            label: t.tabs.inventory,
            content: (
              <div className={s.board}>
                <div className={s.side}>
                  <span className={s.areaTitle}>{t.areas.armor}</span>
                  {grid('armor', snapshot.armor, 1)}
                  <span className={s.areaTitle}>{t.areas.offhand}</span>
                  {grid('offhand', [snapshot.offhand], 1)}
                </div>
                <div className={s.mainArea}>
                  <span className={s.areaTitle}>{t.areas.main}</span>
                  {grid('main', snapshot.main, 9)}
                  <span className={s.areaTitle}>{t.areas.hotbar}</span>
                  {grid('hotbar', snapshot.hotbar, 9)}
                </div>
              </div>
            ),
          },
          {
            id: 'ender',
            label: t.tabs.ender,
            content: (
              <div className={s.mainArea}>
                <span className={s.areaTitle}>{t.areas.ender}</span>
                {grid('ender', snapshot.ender, 9)}
              </div>
            ),
          },
        ]}
      />
    );
  };

  return (
    <div
      className={cx(s.view, embedded && s.embedded)}
      data-inventory={player.name}
      data-inventory-moment={moment?.id}
    >
      <div className={s.bar}>
        {momentOptions.length > 0 ? (
          <Select
            label={t.moment}
            value={moment?.id ?? ''}
            options={momentOptions}
            onChange={(id) => {
              setMomentId(id);
              setSelected(null);
              setCompareId(null);
            }}
            width={embedded ? 300 : 340}
          />
        ) : null}
        {moment ? <Badge tone={live ? 'ok' : 'muted'}>{live ? t.live : t.readOnly}</Badge> : null}
        {moment && moment.playerUuid !== uuid ? (
          <span className={s.owner}>{t.ownerNote(moment.playerName)}</span>
        ) : null}
        {moments.state === 'loading' ? null : !hasLive ? (
          <span className={s.note}>{t.offline}</span>
        ) : !up ? (
          <span className={s.note}>{t.serverOffline}</span>
        ) : null}
      </div>
      <div className={s.columns}>
        <div className={s.left}>{body()}</div>
        <div className={s.right}>
          <GroupBox title={t.detail}>
            {!selected || !snapshot ? (
              <p className={s.note}>{t.pick}</p>
            ) : !chosen ? (
              <p className={s.note}>{t.emptySlot}</p>
            ) : (
              <div className={s.detail} data-inventory-detail={chosen.type}>
                <div className={s.detailHead}>
                  <ItemIcon id={chosen.type} size={48} />
                  <div>
                    <strong>{chosen.name}</strong>
                    <div className={s.small}>{slotLabel(selected.area, selected.index)}</div>
                  </div>
                </div>
                {chosen.enchantments?.length ? (
                  <div className={s.enchant}>{chosen.enchantments.join(', ')}</div>
                ) : null}
                <dl className={s.facts}>
                  <dt>{t.count}</dt>
                  <dd>{chosen.count}</dd>
                  {chosen.durability ? (
                    <>
                      <dt>{t.durability}</dt>
                      <dd>{t.durabilityValue(chosen.durability[0], chosen.durability[1])}</dd>
                    </>
                  ) : null}
                  {chosen.dnaId ? (
                    <>
                      <dt>{t.dna}</dt>
                      <dd>{chosen.dnaId}</dd>
                    </>
                  ) : null}
                  {chosen.batchId ? (
                    <>
                      <dt>{t.batch}</dt>
                      <dd>{chosen.batchId}</dd>
                    </>
                  ) : null}
                </dl>
                {chosen.firstSeen ? (
                  <div className={s.small}>
                    {t.firstSeen(fmtClock(chosen.firstSeen.at, true), chosen.firstSeen.by)}
                  </div>
                ) : null}
                {LIVE ? null : (
                  <Button
                    disabled={!chosen.dnaId && !chosen.batchId}
                    onClick={() =>
                      void launch('dna', {
                        q: chosen.dnaId ?? chosen.batchId ?? '',
                        item: chosen.dnaId ?? '',
                      })
                    }
                    data-inventory-timeline="true"
                  >
                    {t.timeline}
                  </Button>
                )}
                {!LIVE && !chosen.dnaId && !chosen.batchId ? <div className={s.small}>{t.noDna}</div> : null}
              </div>
            )}
          </GroupBox>
          <GroupBox title={t.compare}>
            {compareOptions.length === 0 ? (
              <p className={s.note}>{moments.state === 'loading' ? de.common.loading : t.compareNone}</p>
            ) : (
              <div className={s.detail}>
                <span className={s.small}>{t.compareWith}</span>
                <Select
                  aria-label={t.compareWith}
                  value={compareMoment?.id ?? compareOptions[0]?.value ?? ''}
                  options={compareOptions}
                  onChange={setCompareId}
                  width="100%"
                />
                <div className={s.buttons}>
                  <Button
                    pressed={!!compareMoment}
                    disabled={!snapshot}
                    onClick={() => setCompareId(compareMoment ? null : (compareOptions[0]?.value ?? null))}
                    data-inventory-compare="true"
                  >
                    {compareMoment ? t.compareOff : t.compare}
                  </Button>
                </div>
                {delta ? (
                  <div className={s.diff} data-inventory-diff="true">
                    <strong>
                      {t.diff.title}:{' '}
                      {t.diff.summary(
                        delta.lines.filter((l) => l.mark === 'added').length,
                        delta.lines.filter((l) => l.mark === 'removed').length,
                      )}
                    </strong>
                    {delta.lines.length === 0 ? (
                      <span>{t.diff.none}</span>
                    ) : (
                      delta.lines.map((line, i) => (
                        <span key={i} className={line.mark === 'added' ? s.diffAdded : s.diffRemoved}>
                          {t.diff.line(t.diff[line.mark], line.label, line.name)}
                        </span>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </GroupBox>
        </div>
      </div>
      {LIVE ? (
        <p className={s.note} data-inventory-give-back="true">
          {liveTexts.inventory.giveBack(player.name)}
        </p>
      ) : (
        <div className={s.actions}>
          <span className={s.actionsTitle}>⚠ {t.actions}</span>
          {(
            [
              [t.remove, removeChosen, !chosen],
              [t.give, give, false],
              [t.clear, clear, false],
            ] as const
          ).map(([label, act, blocked]) => (
            <Button
              key={label}
              size="small"
              danger
              disabled={!live || !snapshot || blocked}
              onClick={() => void act()}
              data-inventory-action={label}
            >
              {label}
            </Button>
          ))}
          {moments.state === 'loading' ? null : !live ? (
            <span className={s.note}>{t.actionsOff}</span>
          ) : !chosen ? (
            <span className={s.note}>{t.removeHint}</span>
          ) : null}
        </div>
      )}
    </div>
  );
}
