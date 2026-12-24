'use client';

// (Opus 5.6) Popups that hang on a control: select lists and tooltips. They used to sit inside
// their control and were cut off by every scrolling box around it. Now they are drawn into the
// window (or the page) and placed so that they are always completely visible.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

const EDGE = 2;

/** The part of the screen a popup may use: above the taskbar when there is one. */
export function popupArea(): { left: number; top: number; right: number; bottom: number } {
  const bar = document.querySelector('[data-taskbar]')?.getBoundingClientRect();
  return {
    left: EDGE,
    top: EDGE,
    right: window.innerWidth - EDGE,
    bottom: (bar ? bar.top : window.innerHeight) - EDGE,
  };
}

/** Element a popup of `anchor` is rendered into: its window, else its theme scope, else the page. */
function hostOf(anchor: Element, inWindow: boolean): Element {
  const win = inWindow ? anchor.closest('[data-window]') : null;
  if (win) return win;
  const scope = anchor.closest('[data-theme]');
  return scope && scope !== document.documentElement ? scope : document.body;
}

export interface PopupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  anchor: RefObject<Element | null>;
  children: ReactNode;
  /** 'list' has at least the width of the anchor and scrolls; 'tip' is centred on it. */
  kind: 'list' | 'tip';
  /** Preferred side; the other one is taken when there is more room. */
  side?: 'above' | 'below';
  gap?: number;
  maxHeight?: number;
  /** The anchor moved or a box around it scrolled. */
  onDetach: () => void;
  ref?: Ref<HTMLDivElement>;
}

export function Popup({
  anchor,
  children,
  kind,
  side = 'below',
  gap = 0,
  maxHeight = 260,
  onDetach,
  ref,
  style,
  ...rest
}: PopupProps) {
  const own = useRef<HTMLDivElement | null>(null);
  const [host, setHost] = useState<Element | null>(null);
  const setRefs = useCallback(
    (el: HTMLDivElement | null) => {
      own.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  // Rendered in place for a moment, only to learn which window it belongs to.
  const findHost = useCallback(
    (el: HTMLSpanElement | null) => {
      if (el) setHost(hostOf(el, kind === 'list'));
    },
    [kind],
  );

  useLayoutEffect(() => {
    const el = own.current;
    const from = anchor.current?.getBoundingClientRect();
    if (!el || !from) return;
    const area = popupArea();
    // A window is a compositor layer, so "fixed" is measured from the window there: the
    // popup is put at 0/0 first, and what the browser makes of it is the origin.
    Object.assign(el.style, { left: '0px', top: '0px', maxHeight: '', minWidth: '' });
    if (kind === 'list') el.style.minWidth = `${from.width}px`;
    const origin = el.getBoundingClientRect();
    const wanted = Math.min(origin.height, kind === 'list' ? maxHeight : Infinity);
    const below = area.bottom - from.bottom - gap;
    const above = from.top - area.top - gap;
    const down = side === 'below' ? wanted <= below || below >= above : wanted > above && below > above;
    const height = Math.min(wanted, Math.max(40, down ? below : above));
    if (kind === 'list') el.style.maxHeight = `${height}px`;
    const width = el.getBoundingClientRect().width;
    const wish = kind === 'list' ? from.left : from.left + from.width / 2 - width / 2;
    const left = Math.max(area.left, Math.min(wish, area.right - width));
    const top = down ? from.bottom + gap : from.top - gap - height;
    el.style.left = `${Math.round(left - origin.left)}px`;
    el.style.top = `${Math.round(top - origin.top)}px`;
  });

  const detach = useRef(onDetach);
  useEffect(() => {
    detach.current = onDetach;
  }, [onDetach]);
  useEffect(() => {
    const onScroll = (event: Event) => {
      if (!own.current?.contains(event.target as Node)) detach.current();
    };
    const onResize = () => detach.current();
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (!host) return <span hidden ref={findHost} />;
  return createPortal(
    <div ref={setRefs} style={{ position: 'fixed', left: 0, top: 0, ...style }} {...rest}>
      {children}
    </div>,
    host,
  );
}
