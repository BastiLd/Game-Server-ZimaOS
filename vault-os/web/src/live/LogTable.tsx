'use client';

import { fmtClock, fmtDate, fmtDateTime } from '@/data/time';
import { live } from '@/i18n/p13/live';
import { cx, Icon, ListView, type Column, type IconName } from '@/ui';
import { ItemIcon } from '../apps/shared/ItemIcon';
import s from './live.module.css';
import { causeOf, deedOf, pictureOf, whoOf, worldName } from './names';
import { serverNow } from './session';
import type { LogRow } from './types';

const t = live.protocol;
const SYMBOL: Record<LogRow['table'], IconName> = {
  b: 'folder',
  c: 'folder',
  e: 'player',
  t: 'chat',
  k: 'notepad',
  s: 'key',
};

export const rowKey = (row: LogRow): string => `${row.table}${row.action}:${row.id}`;
export const hasPlace = (row: LogRow): row is LogRow & { world: string; x: number; y: number; z: number } =>
  row.world !== undefined && row.x !== undefined && row.y !== undefined && row.z !== undefined;

/** Entries of the log, newest first: when, who, what and where. (Opus 5.6) */
export function LogTable({
  rows,
  label,
  emptyText,
  selected,
  onSelect,
  hideWho = false,
}: {
  rows: LogRow[];
  label: string;
  emptyText: string;
  selected?: string | null;
  onSelect?: (row: LogRow) => void;
  hideWho?: boolean;
}) {
  const today = fmtDate(serverNow());
  const columns: Array<Column<LogRow>> = [
    {
      key: 'at',
      title: t.columns.at,
      width: 118,
      sortValue: (row) => row.at,
      render: (row) => (
        <span className={s.mono} title={fmtDateTime(row.at)}>
          {fmtDate(row.at) === today
            ? fmtClock(row.at)
            : `${fmtDate(row.at).slice(0, 6)} ${fmtClock(row.at)}`}
        </span>
      ),
    },
    ...(hideWho
      ? []
      : [
          {
            key: 'who',
            title: t.columns.who,
            width: '20%',
            sortValue: (row: LogRow) => whoOf(row),
            render: (row: LogRow) => whoOf(row),
          },
        ]),
    {
      key: 'what',
      title: t.columns.what,
      wrap: true,
      render: (row) => {
        const picture = pictureOf(row);
        return (
          <span className={s.what}>
            {picture ? <ItemIcon id={picture} size={16} /> : <Icon name={SYMBOL[row.table]} size={16} />}
            <span className={cx(row.undone && s.undone)} title={row.undone ? t.undone : undefined}>
              {deedOf(row)}
              {hideWho && causeOf(row) && row.source !== 'fire' ? ` (${causeOf(row)})` : ''}
            </span>
          </span>
        );
      },
    },
    {
      key: 'where',
      title: t.columns.where,
      width: 176,
      render: (row) =>
        hasPlace(row) ? (
          <span className={s.mono}>
            {row.x} / {row.y} / {row.z}
            {row.world === 'world' ? '' : ` ${worldName(row.world)}`}
          </span>
        ) : null,
    },
  ];
  return (
    <ListView
      aria-label={label}
      className={s.grow}
      columns={columns}
      rows={rows}
      rowKey={rowKey}
      selectedKey={selected}
      onSelect={onSelect}
      isMuted={(row) => row.undone}
      emptyText={emptyText}
    />
  );
}
