'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { play } from '@/audio/engine';
import { de } from '@/i18n/de';
import { Button, cx, Dialog, Icon, ProgressBar, Window } from '@/ui';
import {
  cancelDialog,
  useDialogStore,
  type AuthSpec,
  type DialogSpec,
  type MessageSpec,
  type PanelSpec,
  type PinSpec,
  type ProgressSpec,
} from './dialogs';
import s from './os.module.css';

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type TitleDown = (event: ReactPointerEvent<HTMLDivElement>) => void;

/** One modal layer: blocks the interface below, keeps the focus inside and lets the dialog be dragged. */
function ModalLayer({
  top,
  index,
  specId,
  children,
}: {
  top: boolean;
  index: number;
  specId: number;
  children: (onTitlePointerDown: TitleDown) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = ref.current;
    if (node && !node.contains(document.activeElement))
      node.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    return () => previous?.focus({ preventScroll: true });
  }, []);

  // Escape and Tab also work when the focused control has just disappeared (focus on <body>).
  useEffect(() => {
    if (!top) return undefined;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const node = ref.current;
      if (!node) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelDialog(specId);
      } else if (event.key === 'Tab' && !node.contains(document.activeElement)) {
        event.preventDefault();
        node.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [top, specId]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
      (el) => el.offsetParent !== null,
    );
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const onTitlePointerDown = useCallback<TitleDown>(
    (event) => {
      if (event.button !== 0) return;
      const start = { px: event.clientX, py: event.clientY, x: offset.x, y: offset.y };
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);
      const move = (e: PointerEvent) => {
        const maxX = window.innerWidth / 2 - 60;
        const maxY = window.innerHeight / 2 - 40;
        setOffset({
          x: Math.max(-maxX, Math.min(maxX, start.x + e.clientX - start.px)),
          y: Math.max(-maxY, Math.min(maxY, start.y + e.clientY - start.py)),
        });
      };
      const up = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', up);
        target.removeEventListener('pointercancel', up);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', up);
      target.addEventListener('pointercancel', up);
    },
    [offset.x, offset.y],
  );

  return (
    <div
      ref={ref}
      className={s.modalLayer}
      style={{ zIndex: 6000 + index }}
      inert={!top}
      onKeyDown={onKeyDown}
      data-modal="true"
    >
      <div className={s.modalBox} style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}>
        {children(onTitlePointerDown)}
      </div>
    </div>
  );
}

function MessageDialog({ spec, onTitlePointerDown }: { spec: MessageSpec; onTitlePointerDown: TitleDown }) {
  const done = (buttonId: string) => {
    useDialogStore.getState().remove(spec.id);
    spec.resolve(buttonId);
  };
  return (
    <div className={cx(spec.shake && s.shake)}>
      <Dialog
        kind={spec.kind}
        title={spec.title}
        message={spec.message}
        detail={spec.detail}
        onTitlePointerDown={onTitlePointerDown}
        onClose={() => done(spec.cancelId)}
        buttons={spec.buttons.map((button) => ({ ...button, onClick: () => done(button.id) }))}
      />
    </div>
  );
}

function ProgressDialog({ spec, onTitlePointerDown }: { spec: ProgressSpec; onTitlePointerDown: TitleDown }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const id = window.setInterval(() => {
      const share = Math.min(1, (performance.now() - started) / spec.durationMs);
      setValue(share * 100);
      if (share >= 1) {
        window.clearInterval(id);
        useDialogStore.getState().remove(spec.id);
        spec.resolve();
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [spec]);
  const steps = spec.steps ?? [];
  const label = steps[Math.min(steps.length - 1, Math.floor((value / 100) * steps.length))] ?? spec.label;
  return (
    <Window
      title={spec.title}
      dialog
      modal
      role="alertdialog"
      scroll={false}
      onTitlePointerDown={onTitlePointerDown}
      style={{ width: 360 }}
    >
      <div className={s.progressBody} data-progress="true">
        <p className={s.progressLabel}>
          <Icon name="hourglass" size={16} className={s.hourglass} /> {label}
        </p>
        <ProgressBar value={value} label={label} width="100%" />
      </div>
    </Window>
  );
}

function PanelDialog({ spec, onTitlePointerDown }: { spec: PanelSpec; onTitlePointerDown: TitleDown }) {
  const close = (result?: string) => {
    useDialogStore.getState().remove(spec.id);
    spec.resolve(result ?? null);
  };
  return (
    <div data-panel={spec.testId ?? 'true'}>
      <Window
        title={spec.title}
        icon={spec.icon ? <Icon name={spec.icon} size={16} /> : undefined}
        dialog
        modal
        role="dialog"
        onClose={() => close()}
        onTitlePointerDown={onTitlePointerDown}
        style={{ width: spec.width, maxHeight: 'calc(100vh - 48px)' }}
      >
        {spec.render(close)}
      </Window>
    </div>
  );
}

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;
const PIN_LOCK_SECONDS = 30;

function PinDialog({ spec, onTitlePointerDown }: { spec: PinSpec; onTitlePointerDown: TitleDown }) {
  const t = de.os.pin;
  const [digits, setDigits] = useState('');
  const [fails, setFails] = useState(0);
  const [flash, setFlash] = useState(0);
  const [lockedFor, setLockedFor] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const locked = lockedFor > 0;

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!locked) return undefined;
    const id = window.setInterval(() => {
      setLockedFor((value) => {
        if (value <= 1) {
          setFails(0);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [locked]);

  const finish = (ok: boolean) => {
    useDialogStore.getState().remove(spec.id);
    spec.resolve(ok);
  };
  const press = (key: string) => {
    if (locked) return;
    if (key === 'clear') setDigits('');
    else if (key === 'back') setDigits((value) => value.slice(0, -1));
    else setDigits((value) => (value.length < 4 ? value + key : value));
  };
  const confirm = () => {
    if (locked || digits.length < 4) return;
    // Mock rule (PLAN 9.3): 0000 is the wrong PIN, everything else is accepted.
    if (digits !== '0000') {
      finish(true);
      return;
    }
    play('error');
    setDigits('');
    // The confirm button is disabled again, so the focus returns to the dialog for the next digits.
    box.current?.focus({ preventScroll: true });
    setFlash((value) => value + 1);
    setFails((value) => {
      const next = value + 1;
      if (next >= 3) setLockedFor(PIN_LOCK_SECONDS);
      return next;
    });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (/^\d$/.test(event.key)) {
      play('type');
      press(event.key);
    } else if (event.key === 'Backspace') press('back');
    else if (event.key === 'Delete') press('clear');
    else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) confirm();
    else return;
    // Also for Enter: without it the key press would reach the default button of the next dialog.
    event.preventDefault();
  };

  return (
    <div ref={box} tabIndex={-1} className={s.pinHost} onKeyDown={onKeyDown} data-pin="true">
      <Window
        title={t.title}
        dialog
        modal
        role="alertdialog"
        scroll={false}
        onClose={() => finish(false)}
        onTitlePointerDown={onTitlePointerDown}
        style={{ width: 400 }}
      >
        {flash > 0 ? <div key={flash} className={s.pinFlash} aria-hidden="true" /> : null}
        <div className={s.pinHead}>
          <Icon name="warning" size={32} />
          <p>{t.message}</p>
        </div>
        <div className={s.pinDigits} role="group" aria-label={t.title}>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={cx(s.pinDigit, i < digits.length && s.pinDigitSet)}
              role="img"
              aria-label={t.digit(i + 1)}
            >
              {i < digits.length ? '●' : ''}
            </span>
          ))}
        </div>
        <p
          className={cx(s.pinStatus, (fails > 0 || locked) && s.pinStatusError)}
          role="status"
          aria-live="assertive"
        >
          {locked ? t.locked(lockedFor) : fails > 0 ? t.wrong(fails) : t.hint}
        </p>
        <div className={s.pinPad}>
          {PIN_KEYS.map((key) => (
            <Button
              key={key}
              size="small"
              className={s.pinKey}
              disabled={locked}
              aria-label={key === 'clear' ? t.clear : key === 'back' ? t.backspace : t.key(key)}
              onClick={() => press(key)}
            >
              {key === 'clear' ? 'C' : key === 'back' ? '←' : key}
            </Button>
          ))}
        </div>
        <p className={s.pinAction}>{t.action(spec.action)}</p>
        <div className={s.dialogButtons}>
          <Button isDefault disabled={locked || digits.length < 4} onClick={confirm} data-pin-confirm="true">
            {t.confirm}
          </Button>
          <Button onClick={() => finish(false)}>{de.common.cancel}</Button>
        </div>
      </Window>
    </div>
  );
}

const AUTH_CODES = ['482913', '715204', '360958', '924671'] as const;
const AUTH_CONFIRM_MS = 4000;

function AuthDialog({ spec, onTitlePointerDown }: { spec: AuthSpec; onTitlePointerDown: TitleDown }) {
  const t = de.os.auth;
  const neverConfirms = useDialogStore((state) => state.authNeverConfirms);
  // The test hook also shortens the validity so the expired state is reachable quickly.
  const validMs = neverConfirms ? 3000 : 60000;
  const [round, setRound] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState<'waiting' | 'confirmed' | 'expired'>('waiting');
  const code = AUTH_CODES[round % AUTH_CODES.length] ?? AUTH_CODES[0];

  useEffect(() => {
    if (status !== 'waiting') return undefined;
    const started = performance.now();
    const id = window.setInterval(() => {
      const ms = performance.now() - started;
      setElapsed(ms);
      if (!neverConfirms && ms >= AUTH_CONFIRM_MS) {
        play('loginOk');
        setStatus('confirmed');
      } else if (ms >= validMs) {
        play('loginFail');
        setStatus('expired');
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [status, round, neverConfirms, validMs]);

  useEffect(() => {
    if (status !== 'confirmed') return undefined;
    const id = window.setTimeout(() => {
      useDialogStore.getState().remove(spec.id);
      spec.resolve(true);
    }, 900);
    return () => window.clearTimeout(id);
  }, [status, spec]);

  const cancel = () => {
    useDialogStore.getState().remove(spec.id);
    spec.resolve(false);
  };
  const left = Math.max(0, Math.ceil((validMs - elapsed) / 1000));

  return (
    <div data-auth={status}>
      <Window
        title={t.title}
        dialog
        modal
        role="alertdialog"
        scroll={false}
        onClose={cancel}
        onTitlePointerDown={onTitlePointerDown}
        style={{ width: 420 }}
      >
        <div className={s.authBody}>
          <p>{t.prompt}</p>
          <p className={s.authCode}>{t.command(code)}</p>
          <ProgressBar
            variant="smooth"
            value={
              status === 'waiting'
                ? Math.max(0, 100 - (elapsed / validMs) * 100)
                : status === 'confirmed'
                  ? 100
                  : 0
            }
            label={t.remaining(left)}
            width="100%"
          />
          <p className={s.authStatus} role="status" aria-live="polite">
            {status === 'waiting' ? (
              <>
                <Icon name="hourglass" size={16} className={s.hourglass} /> {t.waiting}{' '}
                <span className={s.authLeft}>{t.remaining(left)}</span>
              </>
            ) : null}
            {status === 'confirmed' ? (
              <span className={s.authOk}>
                <Icon name="check" size={16} /> {t.confirmed}
              </span>
            ) : null}
            {status === 'expired' ? (
              <span className={s.authExpired}>
                <Icon name="error" size={16} /> {t.expired}
              </span>
            ) : null}
          </p>
          <p className={s.pinAction}>{de.os.pin.action(spec.action)}</p>
        </div>
        <div className={s.dialogButtons}>
          {status === 'expired' ? (
            <Button
              isDefault
              onClick={() => {
                setElapsed(0);
                setRound((value) => value + 1);
                setStatus('waiting');
              }}
            >
              {t.newCode}
            </Button>
          ) : null}
          <Button onClick={cancel} disabled={status === 'confirmed'}>
            {de.common.cancel}
          </Button>
        </div>
      </Window>
    </div>
  );
}

function renderSpec(spec: DialogSpec, onTitlePointerDown: TitleDown): ReactNode {
  switch (spec.type) {
    case 'message':
      return <MessageDialog spec={spec} onTitlePointerDown={onTitlePointerDown} />;
    case 'progress':
      return <ProgressDialog spec={spec} onTitlePointerDown={onTitlePointerDown} />;
    case 'pin':
      return <PinDialog spec={spec} onTitlePointerDown={onTitlePointerDown} />;
    case 'auth':
      return <AuthDialog spec={spec} onTitlePointerDown={onTitlePointerDown} />;
    case 'panel':
      return <PanelDialog spec={spec} onTitlePointerDown={onTitlePointerDown} />;
  }
}

/** Renders the dialog stack of the dialog service above everything else. */
export function DialogHost() {
  const stack = useDialogStore((state) => state.stack);
  return (
    <>
      {stack.map((spec, index) => (
        <ModalLayer key={spec.id} index={index} specId={spec.id} top={index === stack.length - 1}>
          {(onTitlePointerDown) => renderSpec(spec, onTitlePointerDown)}
        </ModalLayer>
      ))}
    </>
  );
}
