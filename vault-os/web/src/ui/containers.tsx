'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { play } from '@/audio/engine';
import { de } from '@/i18n/de';
import { cx } from './cx';
import { GlyphClose } from './glyphs';
import { Popup } from './popup';
import s from './ui.module.css';

// ---- Tabs -------------------------------------------------------------------------
export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

export interface TabsProps {
  tabs: TabItem[];
  value?: string;
  onChange?: (id: string) => void;
  className?: string;
  style?: CSSProperties;
  /** Padding of the panel can be removed for full-bleed content. */
  flush?: boolean;
}

export function Tabs({ tabs, value, onChange, className, style, flush }: TabsProps) {
  const [inner, setInner] = useState(tabs[0]?.id ?? '');
  const active = value ?? inner;
  const baseId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const select = (id: string) => {
    play('click');
    setInner(id);
    onChange?.(id);
  };
  const onKey = (e: KeyboardEvent, index: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + tabs.length) % tabs.length;
    const tab = tabs[next];
    if (tab) select(tab.id);
    refs.current[next]?.focus();
  };
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  return (
    <div className={cx(s.tabs, className)} style={style}>
      <div className={s.tabList} role="tablist">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-t-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`${baseId}-p`}
            tabIndex={tab.id === current?.id ? 0 : -1}
            className={cx(s.skin, s.tab, tab.id === current?.id && s.tabActive)}
            onClick={() => select(tab.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        className={cx(s.skin, s.tabPanel)}
        role="tabpanel"
        id={`${baseId}-p`}
        aria-labelledby={current ? `${baseId}-t-${current.id}` : undefined}
      >
        {/* The frame stays put while the content scrolls; a new tab starts at the top. */}
        <div key={current?.id} className={s.tabScroll} style={flush ? { padding: 3 } : undefined}>
          {current?.content}
        </div>
      </div>
    </div>
  );
}

// ---- GroupBox, Panel ------------------------------------------------------------------
export function GroupBox({
  title,
  children,
  className,
  style,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <fieldset className={cx(s.skin, s.group, className)} style={style}>
      <legend>{title}</legend>
      {children}
    </fieldset>
  );
}

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  /** raised (default), sunken, or field: sunken with the white field background */
  variant?: 'raised' | 'sunken' | 'field';
  flush?: boolean;
}

export function Panel({ variant = 'raised', flush, className, children, ...rest }: PanelProps) {
  return (
    <div
      className={cx(
        s.skin,
        s.panel,
        variant === 'sunken' && s.panelSunken,
        variant === 'field' && s.panelField,
        flush && s.panelFlush,
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

// ---- Badge ---------------------------------------------------------------------------
export type BadgeTone = 'warn' | 'danger' | 'info' | 'ok' | 'muted';

/** Label in square brackets, for example [IN HÖRWEITE – POTENZIELLER LAUSCHER], VANISHED, SNEAKING. */
export function Badge({
  tone = 'warn',
  brackets,
  children,
}: {
  tone?: BadgeTone;
  brackets?: boolean;
  children: ReactNode;
}) {
  const toneClass = {
    warn: undefined,
    danger: s.badgeDanger,
    info: s.badgeInfo,
    ok: s.badgeOk,
    muted: s.badgeMuted,
  }[tone];
  return (
    <span className={cx(s.badge, toneClass)}>
      {brackets ? '[' : null}
      {children}
      {brackets ? ']' : null}
    </span>
  );
}

// ---- Console block ------------------------------------------------------------------------
export function ConsoleBlock({ children, className, style, ...rest }: HTMLAttributes<HTMLPreElement>) {
  return (
    <pre className={cx(s.console, className)} style={style} tabIndex={0} {...rest}>
      {children}
    </pre>
  );
}
export const consoleDim = s.consoleDim;

// ---- Tooltip ---------------------------------------------------------------------------------
export function Tooltip({
  text,
  children,
  below,
}: {
  text: string;
  children: ReactNode;
  /** Prefers the side below the control. */
  below?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const anchor = useRef<HTMLSpanElement>(null);
  const id = useId();
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);
  const show = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), 350);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <span
      ref={anchor}
      className={s.tipAnchor}
      onPointerEnter={show}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(e) => {
        // (Opus 5.6) Only the keyboard focus opens it; after a click it would stay in the way.
        if (e.target.matches(':focus-visible')) setOpen(true);
      }}
      onBlur={hide}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open ? (
        <Popup
          kind="tip"
          side={below ? 'below' : 'above'}
          gap={6}
          anchor={anchor}
          onDetach={hide}
          role="tooltip"
          id={id}
          className={s.tip}
        >
          {text}
        </Popup>
      ) : null}
    </span>
  );
}

// ---- Balloon notification ----------------------------------------------------------------------
export function Balloon({
  title,
  icon,
  children,
  onClose,
  style,
}: {
  title: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  onClose?: () => void;
  style?: CSSProperties;
}) {
  return (
    <div className={s.balloon} role="status" style={style}>
      <div className={s.balloonTitle}>
        {icon}
        <span>{title}</span>
      </div>
      <div>{children}</div>
      {onClose ? (
        <button type="button" className={s.balloonClose} aria-label={de.common.close} onClick={onClose}>
          <GlyphClose />
        </button>
      ) : null}
    </div>
  );
}

// ---- small helpers ----------------------------------------------------------------------------
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx(s.toolbar, className)} role="toolbar">
      {children}
    </div>
  );
}
export const ToolbarSeparator = () => <span className={s.sep} aria-hidden="true" />;
export const Divider = () => <hr className={s.hr} />;
export function Led({ color, title }: { color?: string; title?: string }) {
  return (
    <span
      className={s.led}
      style={color ? ({ '--led': color } as CSSProperties) : undefined}
      title={title}
      aria-hidden={title ? undefined : true}
    />
  );
}
