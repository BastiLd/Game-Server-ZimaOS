'use client';

import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { play } from '@/audio/engine';
import { de } from '@/i18n/de';
import { cx } from './cx';
import { GlyphDown, GlyphUp } from './glyphs';
import { Icon, type IconName } from './icons/Icon';
import s from './ui.module.css';

// ---- ListView with sortable columns ---------------------------------------------------
export interface Column<T> {
  key: string;
  title: string;
  width?: number | string;
  align?: 'left' | 'right';
  /** (Opus 5.6) Long texts continue on a second line instead of pushing the last column out. */
  wrap?: boolean;
  /** Value used for sorting; a column without it is not sortable. */
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface ListViewProps<T> {
  columns: Array<Column<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  selectedKey?: string | null;
  onSelect?: (row: T) => void;
  onActivate?: (row: T) => void;
  /** Right click or the menu key on a row. */
  onContext?: (row: T, position: { x: number; y: number }) => void;
  /** Rows shown dimmed (for example players outside the height window). */
  isMuted?: (row: T) => boolean;
  emptyText?: string;
  className?: string;
  style?: CSSProperties;
  'aria-label': string;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
}

export function ListView<T>({
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  onActivate,
  onContext,
  isMuted,
  emptyText,
  className,
  style,
  initialSort,
  ...rest
}: ListViewProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initialSort ?? null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((c) => c.key === sort.key);
    const getter = column?.sortValue;
    if (!getter) return rows;
    const factor = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
      return String(va).localeCompare(String(vb), 'de') * factor;
    });
  }, [rows, sort, columns]);

  const move = (e: KeyboardEvent<HTMLTableRowElement>, index: number) => {
    const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (delta) {
      e.preventDefault();
      const next = sorted[index + delta];
      if (next) {
        onSelect?.(next);
        const sibling =
          delta > 0 ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling;
        if (sibling instanceof HTMLElement) sibling.focus();
      }
    } else if (e.key === 'Enter') {
      const row = sorted[index];
      if (row) (onActivate ?? onSelect)?.(row);
    }
  };

  return (
    <div className={cx(s.skin, s.listView, className)} style={style}>
      <div className={s.listScroll}>
        <table className={s.table} aria-label={rest['aria-label']}>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    style={{ width: c.width }}
                    aria-sort={active ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <button
                      type="button"
                      className={cx(s.thBtn, c.align === 'right' && s.alignRight)}
                      disabled={!c.sortValue}
                      onClick={() => {
                        play('click');
                        setSort((prev) =>
                          prev?.key === c.key
                            ? { key: c.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                            : { key: c.key, dir: 'asc' },
                        );
                      }}
                    >
                      <span>{c.title}</span>
                      {active ? sort?.dir === 'asc' ? <GlyphUp /> : <GlyphDown /> : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, i) => {
              const key = rowKey(row);
              const selected = key === selectedKey;
              return (
                <tr
                  key={key}
                  className={cx(
                    s.row,
                    (onSelect || onActivate) && s.rowClickable,
                    selected && s.rowSelected,
                    isMuted?.(row) && s.rowMuted,
                  )}
                  tabIndex={
                    onSelect || onActivate
                      ? selected || (selectedKey == null && i === 0)
                        ? 0
                        : -1
                      : undefined
                  }
                  aria-selected={onSelect ? selected : undefined}
                  onClick={() => onSelect?.(row)}
                  onDoubleClick={() => onActivate?.(row)}
                  onContextMenu={
                    onContext
                      ? (e) => {
                          e.preventDefault();
                          onSelect?.(row);
                          onContext(row, { x: e.clientX, y: e.clientY });
                        }
                      : undefined
                  }
                  onKeyDown={(e) => move(e, i)}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cx(c.align === 'right' && s.alignRight, c.wrap && s.tdWrap)}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {sorted.length === 0 ? <div className={s.empty}>{emptyText ?? de.common.empty}</div> : null}
      </div>
    </div>
  );
}

// ---- plain table ------------------------------------------------------------------------
export function Table({
  head,
  rows,
  className,
  'aria-label': ariaLabel,
}: {
  head?: ReactNode[];
  rows: ReactNode[][];
  className?: string;
  'aria-label'?: string;
}) {
  return (
    <table className={cx(s.plainTable, className)} aria-label={ariaLabel}>
      {head ? (
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---- TreeView ----------------------------------------------------------------------------
export interface TreeNode {
  id: string;
  label: ReactNode;
  icon?: IconName;
  children?: TreeNode[];
}

export interface TreeViewProps {
  nodes: TreeNode[];
  selectedId?: string | null;
  onSelect?: (node: TreeNode) => void;
  onActivate?: (node: TreeNode) => void;
  defaultExpanded?: string[];
  className?: string;
  style?: CSSProperties;
  'aria-label': string;
}

export function TreeView({
  nodes,
  selectedId,
  onSelect,
  onActivate,
  defaultExpanded = [],
  className,
  style,
  ...rest
}: TreeViewProps) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(defaultExpanded));
  const toggle = (id: string) => {
    play('click');
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const renderNode = (node: TreeNode): ReactNode => {
    const hasChildren = Boolean(node.children?.length);
    const expanded = open.has(node.id);
    return (
      <li
        key={node.id}
        role="treeitem"
        aria-expanded={hasChildren ? expanded : undefined}
        aria-selected={node.id === selectedId}
      >
        <div
          className={cx(s.treeRow, node.id === selectedId && s.treeSelected)}
          tabIndex={0}
          onClick={() => onSelect?.(node)}
          onDoubleClick={() => (hasChildren ? toggle(node.id) : onActivate?.(node))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onSelect?.(node);
              onActivate?.(node);
            } else if (e.key === 'ArrowRight' && hasChildren && !expanded) toggle(node.id);
            else if (e.key === 'ArrowLeft' && hasChildren && expanded) toggle(node.id);
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              className={cx(s.treeToggle, expanded && s.treeToggleOpen)}
              tabIndex={-1}
              aria-label={expanded ? de.common.collapse : de.common.expand}
              onClick={(e) => {
                e.stopPropagation();
                toggle(node.id);
              }}
            />
          ) : (
            <span className={s.treeSpacer} />
          )}
          <span className={s.treeLabel}>
            {node.icon ? <Icon name={node.icon} size={16} /> : null}
            {node.label}
          </span>
        </div>
        {hasChildren && expanded ? <ul role="group">{node.children?.map(renderNode)}</ul> : null}
      </li>
    );
  };
  return (
    <ul className={cx(s.skin, s.tree, className)} style={style} role="tree" aria-label={rest['aria-label']}>
      {nodes.map(renderNode)}
    </ul>
  );
}

// ---- Icon grid -----------------------------------------------------------------------------
export interface IconGridItem {
  id: string;
  icon: IconName;
  label: string;
}

export function IconGrid({
  items,
  selectedIds = [],
  onSelect,
  onOpen,
  iconSize = 32,
  className,
}: {
  items: IconGridItem[];
  selectedIds?: string[];
  onSelect?: (id: string) => void;
  onOpen?: (id: string) => void;
  iconSize?: number;
  className?: string;
}) {
  return (
    <div className={cx(s.iconGrid, className)}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={cx(s.iconCell, selectedIds.includes(item.id) && s.iconCellSelected)}
          onClick={() => onSelect?.(item.id)}
          onDoubleClick={() => onOpen?.(item.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onOpen?.(item.id);
          }}
        >
          <Icon name={item.icon} size={iconSize} />
          <span className={s.iconCellLabel}>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
