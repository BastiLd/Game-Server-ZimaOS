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
  className?: string;
  style?: CSSProperties;
  /** Focus the first entry when the menu appears (keyboard use). */
  autoFocus?: boolean;
  label?: string;
}

/** A popup menu with submenus that open to the right. Used by menu bars, context menus and the start menu. */
export function Menu({ items, onClose, className, style, autoFocus = true, label }: MenuProps) {
  const [cursor, setCursor] = useState(-1);
  const [sub, setSub] = useState<string | null>(null);
  const ref = useRef<HTMLUListElement>(null);
  const actionable = items
    .map((item, i) => (!item.separator && !item.disabled ? i : -1))
    .filter((i) => i >= 0);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // A menu that would leave the viewport at the bottom or right moves back in (start menu, small screens).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.marginTop = '';
    el.style.marginLeft = '';
    const rect = el.getBoundingClientRect();
    const overY = rect.bottom - (window.innerHeight - 2);
    if (overY > 0) el.style.marginTop = `${-Math.min(overY, Math.max(0, rect.top - 2))}px`;
    const overX = rect.right - (window.innerWidth - 2);
    if (overX > 0) el.style.marginLeft = `${-Math.min(overX, Math.max(0, rect.left - 2))}px`;
  }, [items.length]);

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
    onClose();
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
                className={s.menuSub}
                label={item.label}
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
              setOpen((prev) => (prev === menu.id ? null : menu.id));
            }}
            onPointerEnter={() => {
              if (open !== null) setOpen(menu.id);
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
  const [pos, setPos] = useState({ left: x, top: y });
  useDismiss(true, ref, onClose);
  useLayoutEffect(() => {
    const scope = anchor.current?.closest('[data-theme]');
    setHost(scope && scope !== document.documentElement ? scope : document.body);
  }, []);
  useLayoutEffect(() => {
    const menu = ref.current?.firstElementChild;
    if (!(menu instanceof HTMLElement)) return;
    const rect = menu.getBoundingClientRect();
    setPos({
      left: Math.max(2, Math.min(x, window.innerWidth - rect.width - 4)),
      top: Math.max(2, Math.min(y, window.innerHeight - rect.height - 4)),
    });
  }, [x, y, host]);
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
                style={{ left: pos.left, top: pos.top }}
              />
            </div>,
            host,
          )
        : null}
    </>
  );
}

export type { ReactNode as MenuIcon };
