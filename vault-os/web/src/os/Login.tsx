'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { play } from '@/audio/engine';
import { PLAYERS } from '@/config/brand';
import { de } from '@/i18n/de';
import { Button, cx, Icon, PasswordField, TextField, Window } from '@/ui';
import { showMessage, showProgress } from './dialogs';
import { PREVIEW_LINKS } from './links';
import { checkTotp } from '@/lib/totp';
import { useSecurityStore } from '@/state/security';
import s from './os.module.css';

const LOCK_SECONDS = 30;
const MAX_ATTEMPTS = 3;

/** Level 1: user name, password and 2FA code (PLAN 9.2). */
export function Login({ onSuccess, onCancel }: { onSuccess: () => void; onCancel: () => void }) {
  const t = de.os.login;
  const [user, setUser] = useState<string>(PLAYERS.admin);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<string[]>(['', '', '', '', '', '']);
  const [attempts, setAttempts] = useState(MAX_ATTEMPTS);
  const [lockedFor, setLockedFor] = useState(0);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const cells = useRef<Array<HTMLInputElement | null>>([]);
  const locked = lockedFor > 0;

  useEffect(() => {
    if (!locked) return undefined;
    const id = window.setInterval(() => {
      setLockedFor((value) => {
        if (value <= 1) {
          setAttempts(MAX_ATTEMPTS);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [locked]);

  const setDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    setCode((prev) => prev.map((item, i) => (i === index ? digit : item)));
    if (digit) {
      play('type');
      cells.current[index + 1]?.focus();
    }
  };
  const onCellKey = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !code[index]) cells.current[index - 1]?.focus();
    else if (event.key === 'ArrowLeft') cells.current[index - 1]?.focus();
    else if (event.key === 'ArrowRight') cells.current[index + 1]?.focus();
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6).split('');
    if (digits.length === 0) return;
    event.preventDefault();
    setCode((prev) => prev.map((item, i) => digits[i] ?? item));
    cells.current[Math.min(5, digits.length)]?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (locked || busy) return;
    const joined = code.join('');
    // Mock rules (PLAN 9.2): an empty field or the password "falsch" fails, code 000000 is invalid.
    if (!user.trim() || !password || password === 'falsch') {
      const left = attempts - 1;
      setAttempts(left);
      setShake((value) => value + 1);
      play('loginFail');
      await showMessage({
        kind: 'error',
        title: t.failTitle,
        message: t.failMessage,
        detail: left > 0 ? t.attempts(left) : t.locked(LOCK_SECONDS),
        shake: true,
        silent: true,
      });
      if (left <= 0) setLockedFor(LOCK_SECONDS);
      return;
    }
    // (Opus 5.6) Once a second factor was set up in this session, its code is really checked.
    const secret = useSecurityStore.getState().secret;
    if (joined.length < 6 || joined === '000000' || (secret && !checkTotp(secret, joined))) {
      setShake((value) => value + 1);
      play('loginFail');
      await showMessage({
        kind: 'error',
        title: t.failTitle,
        message: t.codeInvalid,
        shake: true,
        silent: true,
      });
      cells.current[0]?.focus();
      return;
    }
    setBusy(true);
    play('loginOk');
    await showProgress(t.loadingProfile, 1500, t.title);
    onSuccess();
  };

  return (
    <div className={s.login} data-screen="login">
      <div key={shake} className={cx(s.loginBox, shake > 0 && s.shake)}>
        <p className={s.loginBanner} role="note">
          <Icon name="lockdown" size={16} /> {t.banner}
        </p>
        <Window
          title={t.title}
          icon={<Icon name="key" size={16} />}
          dialog
          role="dialog"
          scroll={false}
          status={[locked ? t.locked(lockedFor) : t.lastLogin]}
        >
          <form className={s.loginForm} onSubmit={submit} noValidate>
            <div className={s.loginLogo}>
              <Icon name="start" size={64} />
            </div>
            <div className={s.loginFields}>
              <label className={s.loginRow}>
                <span>{t.user}</span>
                <TextField
                  block
                  value={user}
                  onChange={setUser}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                  data-login="user"
                />
              </label>
              <label className={s.loginRow}>
                <span>{t.password}</span>
                <PasswordField
                  block
                  value={password}
                  onChange={setPassword}
                  disabled={busy}
                  autoFocus
                  data-login="password"
                />
              </label>
              <div className={s.loginCodeRow}>
                <span id="login-code-label">{t.code}</span>
                <span className={s.loginCode} role="group" aria-labelledby="login-code-label">
                  {code.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        cells.current[i] = el;
                      }}
                      className={s.codeCell}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={1}
                      value={digit}
                      disabled={busy}
                      aria-label={t.codeDigit(i + 1)}
                      data-login-code={i}
                      onChange={(e) => setDigit(i, e.target.value)}
                      onKeyDown={(e) => onCellKey(i, e)}
                      onPaste={onPaste}
                      onFocus={(e) => e.target.select()}
                    />
                  ))}
                </span>
              </div>
              <p className={s.loginHint}>{t.hint}</p>
            </div>
            <div className={s.loginButtons}>
              <Button type="submit" isDefault disabled={locked || busy} sound={null} data-login="submit">
                {t.submit}
              </Button>
              <Button onClick={onCancel} disabled={busy}>
                {de.common.cancel}
              </Button>
            </div>
          </form>
        </Window>
        {/* (Opus 5.5) Stage 10, B5: the trademark note, read before anybody signs in. */}
        <p className={s.loginLegal} data-legal="login">
          {de.alpha.mojang}
          {PREVIEW_LINKS.contact ? (
            <>
              {' '}
              <a href={PREVIEW_LINKS.contact} data-link="contact">
                {de.alpha.contact}
              </a>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
