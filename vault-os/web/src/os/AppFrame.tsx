'use client';

import { createContext, useContext, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { AppDef } from '@/apps/registry';
import { de } from '@/i18n/de';
import { Dialog, Icon, Window, type IconName, type ResizeDir } from '@/ui';
import s from './os.module.css';
import { AppIcon } from './AppIcon';
import { useOsStore } from './store';

export type FrameState = 'ready' | 'loading' | 'empty' | 'error';

/** What the window manager hands to the program inside a window. */
export interface FrameContextValue {
  app: AppDef;
  windowId: string;
  active: boolean;
  maximized: boolean;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onTitlePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeStart: (dir: ResizeDir, event: ReactPointerEvent<HTMLDivElement>) => void;
}

export const FrameContext = createContext<FrameContextValue | null>(null);

export function useFrame(): FrameContextValue {
  const frame = useContext(FrameContext);
  if (!frame) throw new Error('AppFrame must be rendered inside a managed window');
  return frame;
}

export interface AppFrameProps {
  /** Overrides the title from the registry (e.g. with a file name). */
  title?: string;
  menuBar?: ReactNode;
  toolbar?: ReactNode;
  status?: ReactNode[];
  /** When false the content does not scroll (3D scenes). */
  scroll?: boolean;
  /** Data state of the window (PLAN 9.24). `?state=` overrides it in development. */
  state?: FrameState;
  emptyText?: string;
  emptyIcon?: IconName;
  errorText?: string;
  onRetry?: () => void;
  /**
   * (Opus 5.5) The program draws its own loading, empty and error cards (REPLAY.exe, PLAN
   * 11.9): `?state=` is then handled by the program, not by the frame.
   */
  ownStates?: boolean;
  /**
   * (Opus 5.5, part D) The loading frame of the window manager while the program code is
   * fetched: it does not carry the `data-app-ready` marker of the real program.
   */
  fallback?: boolean;
  children?: ReactNode;
}

/** The frame every program renders: the window chrome plus the loading, empty and error states. */
export function AppFrame({
  title,
  menuBar,
  toolbar,
  status,
  scroll = true,
  state = 'ready',
  emptyText,
  emptyIcon = 'folder',
  errorText,
  onRetry,
  ownStates = false,
  fallback = false,
  children,
}: AppFrameProps) {
  const frame = useFrame();
  const forced = useOsStore((os) => os.forcedState);
  const current: FrameState = ownStates ? state : (forced ?? state);
  const t = de.os.frame;
  const { app } = frame;

  return (
    <Window
      title={title ?? app.title}
      icon={<AppIcon appId={app.id} icon={app.icon} size={16} />}
      role="dialog"
      active={frame.active}
      maximized={frame.maximized}
      dialog={app.dialog}
      resizable={!app.dialog}
      menuBar={menuBar}
      toolbar={toolbar}
      status={status}
      scroll={scroll && current === 'ready'}
      className={s.frame}
      onClose={frame.onClose}
      onMinimize={frame.onMinimize}
      onMaximize={frame.onMaximize}
      onTitlePointerDown={frame.onTitlePointerDown}
      onResizeStart={frame.onResizeStart}
    >
      {/* Marks the real program (not the loading fallback of the window manager) for tests. */}
      {fallback ? null : <span hidden data-app-ready={app.id} />}
      {current === 'ready' ? children : null}
      {current === 'loading' ? (
        <div className={s.stateLoading} role="status" aria-live="polite" data-state="loading">
          <div className={s.skeletonHead} />
          {[92, 78, 85, 64, 88, 71, 80].map((width, i) => (
            <div key={i} className={s.skeletonRow} style={{ width: `${width}%` }} />
          ))}
          <p className={s.stateText}>{t.loading}</p>
        </div>
      ) : null}
      {current === 'empty' ? (
        <div className={s.stateEmpty} data-state="empty">
          <Icon name={emptyIcon} size={48} />
          <p className={s.stateText}>{emptyText ?? t.empty}</p>
        </div>
      ) : null}
      {current === 'error' ? (
        <div className={s.stateError} data-state="error">
          <Dialog
            kind="error"
            title={t.errorTitle}
            message={errorText ?? t.errorMessage}
            detail={t.errorDetail}
            autoFocus={false}
            buttons={[{ id: 'retry', label: t.retry, isDefault: true, onClick: onRetry }]}
          />
        </div>
      ) : null}
    </Window>
  );
}
