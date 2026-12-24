'use client';

// (Opus 5.6) The extras of the page "Sicherheit": sessions, second factor, allowed addresses.
import { useMemo, useState } from 'react';
import { OS_NAME, PLAYERS } from '@/config/brand';
import { de } from '@/i18n/de';
import { qrCode } from '@/lib/qr';
import { checkTotp, newSecret } from '@/lib/totp';
import { ask, secure } from '@/os/dialogs';
import { useOsStore } from '@/os/store';
import { useSecurityStore, validAddress } from '@/state/security';
import { Badge, Button, GroupBox, Table, TextField } from '@/ui';
import s from './settings.module.css';

const t = de.settings;

function QrCode({ text }: { text: string }) {
  const cells = useMemo(() => qrCode(text), [text]);
  const size = cells.length;
  const path = cells.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return (
    <svg
      className={s.pattern}
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      role="img"
      aria-label={t.twoFactor.qrAria}
      shapeRendering="crispEdges"
    >
      <rect x={-4} y={-4} width={size + 8} height={size + 8} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

function Sessions() {
  const [ended, setEnded] = useState(false);
  const ts = t.sessions;
  const endOwn = async () => {
    const answer = await ask(de.os.dialogs.logoutQuestion, { title: de.os.dialogs.logoutTitle });
    if (answer === 'yes') useOsStore.getState().endSession('login');
  };
  return (
    <GroupBox title={ts.title}>
      <Table
        aria-label={ts.aria}
        head={[ts.user, ts.device, ts.since, ts.state, '']}
        rows={[
          [
            PLAYERS.admin,
            ts.thisDevice,
            ts.now,
            <Badge key="b" tone="ok">
              {ts.active}
            </Badge>,
            <Button
              key="e"
              size="small"
              aria-label={ts.endOwn}
              onClick={() => void endOwn()}
              data-session-end="own"
            >
              {ts.end}
            </Button>,
          ],
          [
            PLAYERS.admin,
            ts.office,
            '07.12.2026 00:21',
            <Badge key="b" tone="muted">
              {ended ? ts.ended : ts.expired}
            </Badge>,
            <Button
              key="e"
              size="small"
              disabled={ended}
              aria-label={ts.endAria(ts.office)}
              onClick={() => setEnded(true)}
              data-session-end="office"
            >
              {ts.end}
            </Button>,
          ],
        ]}
      />
    </GroupBox>
  );
}

function TwoFactor() {
  const active = useSecurityStore((state) => state.secret !== null);
  const [secret, setSecret] = useState(() => newSecret());
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const tf = t.twoFactor;
  const issuer = OS_NAME.replace(/\s+/g, '-');
  const confirm = () => {
    if (checkTotp(secret, code)) useSecurityStore.getState().setSecret(secret);
    setWrong(!checkTotp(secret, code));
    setCode('');
  };
  const turnOff = async () => {
    if (!(await secure({ action: tf.offAction }))) return;
    useSecurityStore.getState().setSecret(null);
    setSecret(newSecret());
  };
  if (active)
    return (
      <GroupBox title={tf.title}>
        <div className={s.inline} data-2fa="on">
          <Badge tone="ok">{tf.on}</Badge>
          <span className={s.dim}>{tf.onHelp}</span>
          <Button size="small" onClick={() => void turnOff()} data-2fa-off="true">
            {tf.off}
          </Button>
        </div>
      </GroupBox>
    );
  return (
    <GroupBox title={tf.title}>
      <div className={s.twoFactor} data-2fa="off">
        <QrCode text={`otpauth://totp/${issuer}:${PLAYERS.admin}?secret=${secret}&issuer=${issuer}`} />
        <div className={s.twoFactorText}>
          <p>{tf.intro}</p>
          <p className={s.dim}>
            {tf.manual}{' '}
            <code className={s.secret} data-2fa-secret={secret}>
              {secret.match(/.{4}/g)?.join(' ')}
            </code>
          </p>
          <form
            className={s.inline}
            onSubmit={(event) => {
              event.preventDefault();
              if (code.length === 6) confirm();
            }}
          >
            <TextField
              label={tf.code}
              inline
              mono
              width={116}
              maxLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={tf.codeHint}
              value={code}
              invalid={wrong}
              onChange={(value) => {
                setWrong(false);
                setCode(value.replace(/\D/g, '').slice(0, 6));
              }}
              data-2fa-code="true"
            />
            <Button type="submit" size="small" disabled={code.length !== 6} data-2fa-confirm="true">
              {tf.confirm}
            </Button>
          </form>
          <p className={s.problem} role="alert">
            {wrong ? tf.wrong : ''}
          </p>
        </div>
      </div>
    </GroupBox>
  );
}

function Addresses() {
  const addresses = useSecurityStore((state) => state.addresses);
  const [text, setText] = useState('');
  const value = text.trim();
  const ti = t.ipList;
  const problem =
    value === '' ? '' : !validAddress(value) ? ti.invalid : addresses.includes(value) ? ti.taken : '';
  const add = () => {
    if (!value || problem) return;
    useSecurityStore.getState().addAddress(value);
    setText('');
  };
  return (
    <GroupBox title={ti.title}>
      <div className={s.inline} data-ip-list={addresses.length || 'empty'}>
        {addresses.length === 0 ? <Badge tone="muted">{ti.empty}</Badge> : null}
        <span className={s.dim}>{addresses.length === 0 ? ti.help : ti.active}</span>
      </div>
      {addresses.length > 0 ? (
        <ul className={s.addresses}>
          {addresses.map((address) => (
            <li key={address}>
              <code>{address}</code>
              <Button
                size="small"
                aria-label={ti.removeAria(address)}
                onClick={() => useSecurityStore.getState().removeAddress(address)}
                data-ip-remove={address}
              >
                {ti.remove}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className={s.inline}
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <TextField
          aria-label={ti.add}
          mono
          width={190}
          maxLength={49}
          placeholder={ti.placeholder}
          value={text}
          invalid={problem !== ''}
          onChange={setText}
          data-ip-text="true"
        />
        <Button type="submit" size="small" disabled={!value || problem !== ''} data-ip-add="true">
          {ti.add}
        </Button>
      </form>
      <p className={s.problem} role="alert">
        {problem}
      </p>
    </GroupBox>
  );
}

export function SecurityExtras() {
  return (
    <>
      <Sessions />
      <TwoFactor />
      <Addresses />
    </>
  );
}
