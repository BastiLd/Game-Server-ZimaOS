'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { play } from '@/audio/engine';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import os from '@/os/os.module.css';
import { Button, cx, Icon, PasswordField, Window } from '@/ui';
import { ApiFailure } from './api';
import s from './live.module.css';
import { readInvitation, resume, signIn, takeToken, useSession, type Invitation } from './session';

const t = live.login;
const RETRY_MS = 4000;

type Step =
  | { kind: 'checking' }
  | { kind: 'offline' }
  /** Nobody is signed in and there is no usable link; `reason` says what happened. */
  | { kind: 'link'; reason: string | null }
  | { kind: 'pin'; invitation: Invitation };

// The link can be used once, but React runs effects twice in development: read it once per page.
let token: string | null | undefined;

/**
 * Sign-in to a real server: the link that `/vl web` shows in the game, then the PIN. Without a
 * link the window explains how to get one. (Opus 5.6)
 */
export function LiveLogin({ onSuccess }: { onSuccess: () => void }) {
  const lost = useSession((state) => state.lost);
  const [step, setStep] = useState<Step>({ kind: 'checking' });
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const done = useRef(onSuccess);
  useEffect(() => {
    done.current = onSuccess;
  });

  const check = useCallback(async (): Promise<void> => {
    try {
      token = takeToken() ?? token;
      if (token) {
        const invitation = await readInvitation(token);
        setPin('');
        setAgain('');
        setProblem(null);
        setStep({ kind: 'pin', invitation });
      } else if (await resume()) done.current();
      else setStep({ kind: 'link', reason: null });
    } catch (error) {
      const failure = error as ApiFailure;
      if (failure.code === 'offline') setStep({ kind: 'offline' });
      else {
        token = null;
        setStep({ kind: 'link', reason: failure.code === 'expired' ? t.expired : null });
      }
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void check(), 0);
    // A new link clicked while this page is open only changes the part behind the #.
    const onHash = () => void check();
    window.addEventListener('hashchange', onHash);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener('hashchange', onHash);
    };
  }, [check]);

  const offline = step.kind === 'offline';
  useEffect(() => {
    if (!offline) return undefined;
    const timer = window.setInterval(() => void check(), RETRY_MS);
    return () => window.clearInterval(timer);
  }, [offline, check]);

  const refuse = (text: string) => {
    setProblem(text);
    setShake((value) => value + 1);
    play('loginFail');
  };

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (step.kind !== 'pin' || busy || !pin) return;
    const { invitation } = step;
    if (invitation.first && pin !== again) {
      refuse(t.differ);
      return;
    }
    setBusy(true);
    try {
      await signIn(invitation.token, pin);
      token = null;
      play('loginOk');
      onSuccess();
    } catch (error) {
      const { code } = error as ApiFailure;
      setPin('');
      setAgain('');
      if (code === 'locked' || code === 'expired') {
        token = null;
        play('loginFail');
        setStep({ kind: 'link', reason: code === 'locked' ? t.locked : t.expired });
      } else
        refuse(
          code === 'pin'
            ? t.wrong
            : code === 'weak'
              ? t.weak(invitation.pinLength)
              : code === 'offline'
                ? t.offline
                : t.failed,
        );
    } finally {
      setBusy(false);
    }
  };

  const reason = step.kind === 'link' ? (step.reason ?? (lost ? t.lost : null)) : null;

  return (
    <div className={os.login} data-screen="login" data-live-login={step.kind}>
      <div key={shake} className={cx(os.loginBox, shake > 0 && os.shake)}>
        <p className={os.loginBanner} role="note">
          <Icon name="lockdown" size={16} /> {t.banner}
        </p>
        <Window title={t.title} icon={<Icon name="key" size={16} />} dialog role="dialog" scroll={false}>
          <form className={os.loginForm} onSubmit={(event) => void submit(event)} noValidate>
            <div className={os.loginLogo}>
              <Icon name="start" size={64} />
            </div>
            <div className={os.loginFields}>
              {step.kind === 'checking' ? <p role="status">{t.checking}</p> : null}
              {step.kind === 'offline' ? (
                <div role="status">
                  <strong>{t.offline}</strong>
                  <p>{t.offlineHelp}</p>
                </div>
              ) : null}
              {step.kind === 'link' ? (
                <div data-login="link">
                  {reason ? (
                    <p className={s.problem} role="alert" data-login="problem">
                      <Icon name="warning" size={16} /> {reason}
                    </p>
                  ) : null}
                  <strong>{t.getLink}</strong>
                  <ol className={s.steps}>
                    {t.steps.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ol>
                  <p className={os.loginHint}>{t.note}</p>
                </div>
              ) : null}
              {step.kind === 'pin' ? (
                <>
                  <strong data-login="name">{t.hello(step.invitation.name)}</strong>
                  <p id="login-help" className={s.plain}>
                    {step.invitation.first ? t.choosePin(step.invitation.pinLength) : t.enterPin}
                  </p>
                  <label className={os.loginRow}>
                    <span>{t.pin}</span>
                    <PasswordField
                      block
                      value={pin}
                      onChange={setPin}
                      inputMode="numeric"
                      autoComplete={step.invitation.first ? 'new-password' : 'current-password'}
                      maxLength={12}
                      disabled={busy}
                      autoFocus
                      aria-describedby="login-help"
                      data-login="pin"
                    />
                  </label>
                  {step.invitation.first ? (
                    <label className={os.loginRow}>
                      <span>{t.pinAgain}</span>
                      <PasswordField
                        block
                        value={again}
                        onChange={setAgain}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={12}
                        disabled={busy}
                        data-login="again"
                      />
                    </label>
                  ) : null}
                  {problem ? (
                    <p className={s.problem} role="alert" data-login="problem">
                      <Icon name="warning" size={16} /> {problem}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
            {step.kind === 'pin' ? (
              <div className={os.loginButtons}>
                <Button type="submit" isDefault disabled={busy || !pin} sound={null} data-login="submit">
                  {step.invitation.first ? t.submitFirst : t.submit}
                </Button>
              </div>
            ) : null}
          </form>
        </Window>
        <p className={os.loginLegal} data-legal="login">
          {de.alpha.mojang}
        </p>
      </div>
    </div>
  );
}
