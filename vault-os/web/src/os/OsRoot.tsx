'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isAppId } from '@/apps/registry';
import { MIN_VIEWPORT } from '@/config/brand';
import { LIVE } from '@/config/live';
import { de } from '@/i18n/de';
import { Dialog } from '@/ui';
import { installEllipsisTitles } from '@/ui/ellipsis';
import { BlueScreen } from './BlueScreen';
import { Boot, PowerScreen } from './Boot';
import { mockNow, startMockClock } from './clock';
import { Desktop } from './Desktop';
import { DialogHost } from './DialogHost';
import { useDialogStore } from './dialogs';
import * as dialogs from './dialogs';
import { launch } from './launch';
import { Login } from './Login';
import { LiveLogin } from '@/live/LiveLogin';
import { useLiveServer } from '@/live/server';
import { watchForLoss } from '@/live/session';
import { Screensaver, useIdleSaver } from './Screensaver';
import s from './os.module.css';
import { useOsStore, type ForcedState, type Phase } from './store';
import { Taskbar } from './Taskbar';
import { ToastHost } from './Toasts';
import { useAlarmStore } from '@/state/alarms';
import { useAuditStore } from '@/state/audit';
import { useFilesStore } from '@/state/files';
import { usePrefsStore } from '@/state/prefs';
import { useSettingsStore } from '@/state/settings';
import { useServerStore } from '@/state/server';
import { useSystemStore } from '@/state/system';

const IS_DEV = process.env.NODE_ENV === 'development';

const subscribeResize = (callback: () => void): (() => void) => {
  window.addEventListener('resize', callback);
  return () => window.removeEventListener('resize', callback);
};
const viewportSnapshot = (): string => `${window.innerWidth}x${window.innerHeight}`;
const serverViewport = (): string => `${MIN_VIEWPORT.width}x${MIN_VIEWPORT.height}`;

/** Notice below 1280×720 (PLAN 9.7). It can be dismissed and returns after the next resize. */
function SmallScreenNotice() {
  const size = useSyncExternalStore(subscribeResize, viewportSnapshot, serverViewport);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [w = 0, h = 0] = size.split('x').map(Number);
  if (w >= MIN_VIEWPORT.width && h >= MIN_VIEWPORT.height) return null;
  if (dismissed === size) return null;
  const t = de.os.dialogs;
  return (
    <div className={s.modalLayer} style={{ zIndex: 7000 }} data-small-screen="true">
      <Dialog
        kind="warning"
        title={t.smallTitle}
        message={t.smallMessage}
        detail={t.smallDetail(w, h)}
        onClose={() => setDismissed(size)}
        buttons={[{ id: 'go', label: t.smallContinue, isDefault: true, onClick: () => setDismissed(size) }]}
      />
    </div>
  );
}

/** (Opus 5.5) ?start=desktop (development and the checks) skips the alpha notice for the visit. */
let alphaSuppressed = false;

/**
 * (Opus 5.5) Stage 10: the alpha notice opens once per visitor when the login screen appears,
 * before anybody types a password. Closing it is remembered in the prefs storage.
 */
function useAlphaNotice(phase: Phase): void {
  const hydrated = usePrefsStore((prefs) => prefs.hydrated);
  const seen = usePrefsStore((prefs) => prefs.alphaNoticeSeen);
  const shown = useRef(false);
  useEffect(() => {
    if (LIVE || phase !== 'login' || !hydrated || seen || alphaSuppressed || shown.current) return;
    shown.current = true;
    void dialogs
      .showMessage({
        kind: 'info',
        title: de.alpha.noticeTitle,
        message: <span data-alpha-notice="true">{de.alpha.notice}</span>,
      })
      .then(() => usePrefsStore.getState().setAlphaNoticeSeen());
  }, [phase, hydrated, seen]);
}

function useStartParams(): void {
  useEffect(() => {
    if (LIVE) return;
    const params = new URLSearchParams(window.location.search);
    const os = useOsStore.getState();
    // ?start=boot|login|desktop jumps into the sequence, ?open=a,b opens programs (used by the screenshots).
    const start = params.get('start');
    if (start === 'boot' || start === 'login') os.setPhase(start);
    if (start === 'desktop') {
      alphaSuppressed = true;
      startMockClock();
      os.setPhase('desktop');
      const wanted = (params.get('open') ?? '').split(',').filter(isAppId);
      // The desktop measures its area first, so the windows open one frame later.
      window.requestAnimationFrame(() => wanted.forEach((id) => useOsStore.getState().openWindow(id)));
    }
    if (params.get('banner') === 'offline') os.setDisconnected(true);
    if (params.get('auth') === 'timeout') useDialogStore.getState().setAuthNeverConfirms(true);
    // ?server=offline shows the windows with a stopped server (PLAN 9.14).
    if (params.get('server') === 'offline') useServerStore.setState({ status: 'offline' });
    // ?state= forces the data state of every window; development only (PLAN 9.24).
    const state = params.get('state');
    if (IS_DEV && (state === 'loading' || state === 'empty' || state === 'error'))
      os.setForcedState(state as ForcedState);
    if (IS_DEV) {
      (window as unknown as { __vault?: unknown }).__vault = {
        os: useOsStore,
        dialogStore: useDialogStore,
        dialogs,
        launch,
        server: useServerStore,
        alarms: useAlarmStore,
        settings: useSettingsStore,
        system: useSystemStore,
        audit: useAuditStore,
        files: useFilesStore,
        now: () => mockNow().getTime(),
      };
    }
  }, []);
}

/** (Opus 5.6) Keeps the live values running while somebody is signed in to a real server. */
function useLiveSession(phase: Phase): void {
  useEffect(() => {
    if (LIVE) watchForLoss(() => useOsStore.getState().endSession('login'));
  }, []);
  useEffect(() => {
    if (!LIVE || phase !== 'desktop') return undefined;
    useLiveServer.getState().start();
    return () => useLiveServer.getState().stop();
  }, [phase]);
}

/** App shortcuts (PLAN 9.24). Combinations reserved by browsers are not used. */
function useShortcuts(phase: Phase): void {
  useEffect(() => {
    if (phase !== 'desktop') return undefined;
    const onKey = (event: KeyboardEvent) => {
      const os = useOsStore.getState();
      const modalOpen = useDialogStore.getState().stack.length > 0;
      if (event.key === 'F1') {
        event.preventDefault();
        if (!modalOpen) void launch('help', os.activeId ? { topic: os.activeId } : undefined);
        return;
      }
      if (!event.altKey || event.ctrlKey || event.metaKey || modalOpen) return;
      const key = event.key.toLowerCase();
      if (key === 'w') {
        event.preventDefault();
        os.cycleWindows();
      } else if (key === 'q' && os.activeId) {
        event.preventDefault();
        os.closeWindow(os.activeId);
      } else if (key === 'm' && os.activeId) {
        event.preventDefault();
        os.minimizeWindow(os.activeId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);
}

/** The whole system: power screen, boot, login, desktop (PLAN 9.1 to 9.7). */
export function OsRoot() {
  const phase = useOsStore((os) => os.phase);
  useStartParams();
  useAlphaNotice(phase);
  useLiveSession(phase);
  useShortcuts(phase);
  useIdleSaver(phase);
  useEffect(installEllipsisTitles, []);

  const toBoot = useCallback(() => useOsStore.getState().setPhase(LIVE ? 'login' : 'boot'), []);
  const toLogin = useCallback(() => useOsStore.getState().setPhase('login'), []);
  const toPower = useCallback(() => useOsStore.getState().setPhase('power'), []);
  const toDesktop = useCallback(() => {
    startMockClock();
    useOsStore.getState().setPhase('desktop');
  }, []);

  return (
    <main className={s.root} data-phase={phase}>
      {phase === 'power' ? <PowerScreen text={de.os.boot.pressKey} onStart={toBoot} /> : null}
      {phase === 'off' ? (
        <PowerScreen text={de.os.dialogs.offHint} hint={de.os.dialogs.off} onStart={toBoot} />
      ) : null}
      {phase === 'boot' ? <Boot onDone={toLogin} /> : null}
      {phase === 'login' && !LIVE ? <Login onSuccess={toDesktop} onCancel={toPower} /> : null}
      {phase === 'login' && LIVE ? <LiveLogin onSuccess={toDesktop} /> : null}
      {phase === 'desktop' ? (
        <div className={s.shell}>
          <Desktop />
          <Taskbar />
          <ToastHost />
        </div>
      ) : null}
      <DialogHost />
      <SmallScreenNotice />
      <Screensaver />
      <BlueScreen />
    </main>
  );
}
