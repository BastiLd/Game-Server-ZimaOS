'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { play } from '@/audio/engine';
import { cx } from './cx';
import { GlyphRight } from './glyphs';
import { popupArea } from './popup';
import s from './ui.module.css';

export interface MenuEntry {
  id: string;
  label?: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  separator?: boolean;
  checked?: boolean;
  children?: MenuEntry[];
  onSelect?: () => void;
}

interface MenuProps {
  items: MenuEntry[];
  onClose: () => void;
  /** (Opus 5.6) An entry was chosen: closes the whole menu, not only this submenu. */
  onDone?: () => void;
  className?: string;
  style?: CSSProperties;
  /** Focus the first entry when the menu appears (keyboard use). */
  autoFocus?: boolean;
  label?: string;
  submenu?: boolean;
}

/** A popup menu with submenus that open to the right. Used by menu bars, context menus and the start menu. */
export function Menu({
  items,
  onClose,
  onDone = onClose,
  className,
  style,
  autoFocus = true,
  label,
  submenu = false,
}: MenuProps) {
  const [cursor, setCursor] = useState(-1);
  const [sub, setSub] = useState<string | null>(null);
  const ref = useRef<HTMLUListElement>(null);
  const actionable = items
    .map((item, i) => (!item.separator && !item.disabled ? i : -1))
    .filter((i) => i >= 0);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // A menu that would leave the viewport at the bottom or right moves back in (start menu, small
  // screens). (Opus 5.6) On every render: a context menu keeps its entries and changes its place.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.marginTop = '';
    el.style.marginLeft = '';
    const area = popupArea();
    const rect = el.getBoundingClientRect();
    const overY = rect.bottom - area.bottom;
    if (overY > 0) el.style.marginTop = `${-Math.min(overY, Math.max(0, rect.top - area.top))}px`;
    const overX = rect.right - area.right;
    if (overX <= 0) return;
    // (Opus 5.6) A submenu flips to the left of its parent instead of covering it.
    const parent = submenu ? el.parentElement?.getBoundingClientRect() : undefined;
    const shift =
      parent && parent.left - rect.width > area.left ? rect.left - parent.left + rect.width : overX;
    el.style.marginLeft = `${-Math.min(shift, Math.max(0, rect.left - area.left))}px`;
  });

  const step = (delta: 1 | -1) => {
    if (!actionable.length) return;
    const pos = actionable.indexOf(cursor);
    const next = actionable[(pos + delta + actionable.length) % actionable.length];
    if (next !== undefined) {
      setCursor(next);
      setSub(null);
    }
  };
  const activate = (item: MenuEntry) => {
    if (item.disabled || item.separator) return;
    if (item.children?.length) {
      setSub(item.id);
      return;
    }
    play('click');
    onDone();
    item.onSelect?.();
  };
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.target !== e.currentTarget) return; // a submenu handles its own keys
    const item = items[cursor];
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowRight' && item?.children?.length)) {
      e.preventDefault();
      if (item) activate(item);
    } else if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <ul
      ref={ref}
      className={cx(s.skin, s.menu, className)}
      style={style}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKey}
    >
      {items.map((item, i) =>
        item.separator ? (
          <li key={item.id} role="separator" className={s.menuSep} />
        ) : (
          <li key={item.id} role="none" style={{ position: 'relative' }}>
            <button
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked}
              aria-haspopup={item.children?.length ? 'menu' : undefined}
              aria-expanded={item.children?.length ? sub === item.id : undefined}
              className={cx(s.menuItem, i === cursor && s.menuItemActive)}
              disabled={item.disabled}
              tabIndex={-1}
              onPointerEnter={() => {
                setCursor(i);
                setSub(item.children?.length && !item.disabled ? item.id : null);
              }}
              onClick={() => activate(item)}
            >
              <span className={s.menuIcon}>{item.checked ? '✓' : item.icon}</span>
              <span className={s.menuLabel}>{item.label}</span>
              {item.shortcut ? <span className={s.menuShortcut}>{item.shortcut}</span> : null}
              {item.children?.length ? <GlyphRight className={s.menuArrow} /> : null}
            </button>
            {item.children?.length && sub === item.id ? (
              <Menu
                items={item.children}
                submenu
                className={s.menuSub}
                label={item.label}
                onDone={onDone}
                onClose={() => {
                  setSub(null);
                  ref.current?.focus();
                }}
              />
            ) : null}
          </li>
        ),
      )}
    </ul>
  );
}

/** Closes a popup on outside click and on Escape. */
function useDismiss(open: boolean, ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, ref, close]);
}

// ---- MenuBar ------------------------------------------------------------------------------
export interface MenuBarProps {
  menus: Array<{ id: string; label: string; items: MenuEntry[] }>;
}

export function MenuBar({ menus }: MenuBarProps) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btns = useRef<Array<HTMLButtonElement | null>>([]);
  // (Opus 5.6) The menu the pointer itself has just opened by moving over; the click that
  // usually follows must not close it again.
  const slid = useRef<string | null>(null);
  useDismiss(open !== null, ref, () => setOpen(null));
  return (
    <div className={s.menuBar} role="menubar" ref={ref}>
      {menus.map((menu, i) => (
        <span key={menu.id} className={s.menuAnchor}>
          <button
            ref={(el) => {
              btns.current[i] = el;
            }}
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === menu.id}
            className={cx(s.menuBarItem, open === menu.id && s.menuBarItemOpen)}
            onClick={() => {
              play('click');
              const keep = slid.current === menu.id;
              slid.current = null;
              setOpen((prev) => (prev === menu.id && !keep ? null : menu.id));
            }}
            onPointerEnter={() => {
              if (open === null || open === menu.id) return;
              slid.current = menu.id;
              setOpen(menu.id);
            }}
            onPointerLeave={() => {
              slid.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setOpen(menu.id);
              } else if (e.key === 'ArrowRight') btns.current[(i + 1) % menus.length]?.focus();
              else if (e.key === 'ArrowLeft') btns.current[(i - 1 + menus.length) % menus.length]?.focus();
            }}
          >
            {menu.label}
          </button>
          {open === menu.id ? (
            <Menu
              items={menu.items}
              label={menu.label}
              style={{ top: '100%', left: 0 }}
              onClose={() => {
                setOpen(null);
                btns.current[i]?.focus();
              }}
            />
          ) : null}
        </span>
      ))}
    </div>
  );
}

// ---- ContextMenu ---------------------------------------------------------------------------
export interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
  label?: string;
}

/**
 * A menu at a screen position; it moves back into the viewport when it would overflow.
 * It is rendered into the nearest theme scope instead of its parent, because windows are
 * compositor layers (transformed), inside which `position: fixed` would not refer to the screen.
 */
export function ContextMenu({ x, y, items, onClose, label }: ContextMenuProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  useDismiss(true, ref, onClose);
  useLayoutEffect(() => {
    const scope = anchor.current?.closest('[data-theme]');
    setHost(scope && scope !== document.documentElement ? scope : document.body);
  }, []);
  return (
    <>
      <span ref={anchor} hidden />
      {host
        ? createPortal(
            <div ref={ref} onContextMenu={(e) => e.preventDefault()}>
              <Menu
                items={items}
                onClose={onClose}
                label={label}
                className={s.menuFixed}
                style={{ left: x, top: y }}
              />
            </div>,
            host,
          )
        : null}
    </>
  );
}

export type { ReactNode as MenuIcon };
