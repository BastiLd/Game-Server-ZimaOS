'use client';

import { useId, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { de } from '@/i18n/de';
import { cx } from './cx';
import { GlyphClose, GlyphDown, GlyphMax, GlyphMin, GlyphRestore, GlyphSysBox, GlyphUp } from './glyphs';
import s from './ui.module.css';

export type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const HANDLES: Array<[ResizeDir, string | undefined]> = [
  ['n', s.hN],
  ['s', s.hS],
  ['e', s.hE],
  ['w', s.hW],
  ['ne', s.hNE],
  ['nw', s.hNW],
  ['se', s.hSE],
  ['sw', s.hSW],
];

export interface WindowProps {
  title: string;
  icon?: ReactNode;
  active?: boolean;
  maximized?: boolean;
  /** Hides minimise and maximise (dialogs). */
  dialog?: boolean;
  resizable?: boolean;
  menuBar?: ReactNode;
  toolbar?: ReactNode;
  /** Cells of the status bar; a string is one flexible cell. */
  status?: ReactNode[];
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** When false the content area does not scroll (3D scenes manage their own size). */
  scroll?: boolean;
  labelledBy?: string;
  role?: 'dialog' | 'alertdialog' | 'region';
  /** True for dialogs that block the rest of the interface. */
  modal?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onTitlePointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeStart?: (dir: ResizeDir, event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerDownCapture?: () => void;
}

/** The window frame: title bar, optional menu, toolbar, content, status bar and eight resize handles. */
export function Window({
  title,
  icon,
  active = true,
  maximized = false,
  dialog = false,
  resizable = false,
  menuBar,
  toolbar,
  status,
  children,
  className,
  style,
  scroll = true,
  labelledBy,
  role = 'region',
  modal = false,
  onClose,
  onMinimize,
  onMaximize,
  onTitlePointerDown,
  onResizeStart,
  onPointerDownCapture,
}: WindowProps) {
  const t = de.window;
  const titleId = useId();
  const stop = (e: ReactPointerEvent) => e.stopPropagation();
  return (
    <section
      className={cx(s.skin, s.window, !active && s.inactive, maximized && s.windowMax, className)}
      style={style}
      role={role}
      aria-labelledby={labelledBy ?? titleId}
      aria-modal={modal ? true : undefined}
      onPointerDownCapture={onPointerDownCapture}
    >
      <div
        className={s.title}
        data-titlebar
        onPointerDown={onTitlePointerDown}
        onDoubleClick={dialog ? undefined : onMaximize}
      >
        {/* Pixel theme: system box on the left closes the window */}
        <button
          type="button"
          className={s.sysBox}
          aria-label={t.close}
          onPointerDown={stop}
          onClick={onClose}
          tabIndex={-1}
        >
          <GlyphSysBox />
        </button>
        {icon ? <span className={s.titleIcon}>{icon}</span> : null}
        <span className={s.titleText} id={titleId}>
          {title}
        </span>
        <span className={s.titleBtns} onPointerDown={stop} onDoubleClick={(e) => e.stopPropagation()}>
          {!dialog && onMinimize ? (
            <>
              <button
                type="button"
                className={cx(s.skin, s.titleBtn)}
                aria-label={t.minimize}
                onClick={onMinimize}
              >
                <GlyphMin />
              </button>
              <button
                type="button"
                className={s.arrowBtn}
                aria-label={t.minimize}
                onClick={onMinimize}
                tabIndex={-1}
              >
                <GlyphDown />
              </button>
            </>
          ) : null}
          {!dialog && onMaximize ? (
            <>
              <button
                type="button"
                className={cx(s.skin, s.titleBtn)}
                aria-label={maximized ? t.restore : t.maximize}
                onClick={onMaximize}
              >
                {maximized ? <GlyphRestore /> : <GlyphMax />}
              </button>
              <button
                type="button"
                className={s.arrowBtn}
                aria-label={maximized ? t.restore : t.maximize}
                onClick={onMaximize}
                tabIndex={-1}
              >
                <GlyphUp />
              </button>
            </>
          ) : null}
          {onClose ? (
            <button
              type="button"
              className={cx(s.skin, s.titleBtn, s.titleBtnGap)}
              aria-label={t.close}
              onClick={onClose}
            >
              <GlyphClose />
            </button>
          ) : null}
        </span>
      </div>
      {menuBar}
      {toolbar}
      <div className={s.windowBody}>
        <div className={s.windowContent} style={scroll ? undefined : { overflow: 'hidden' }}>
          {children}
        </div>
      </div>
      {status && status.length > 0 ? (
        <div className={s.statusBar}>
          {status.map((cell, i) => (
            <span key={i} className={cx(s.statusCell, i > 0 && s.statusCellFixed)}>
              {cell}
            </span>
          ))}
        </div>
      ) : null}
      {resizable && !maximized && onResizeStart
        ? HANDLES.map(([dir, cls]) => (
            <div key={dir} className={cx(s.handle, cls)} onPointerDown={(e) => onResizeStart(dir, e)} />
          ))
        : null}
    </section>
  );
}
