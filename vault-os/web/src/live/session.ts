// Who is signed in, and how the browser gets there. (Opus 5.6)
import { create } from 'zustand';
import { call, storedSession, storeSession, whenSessionIsLost } from './api';
import type { Right, SessionReply } from './types';

interface SessionState {
  name: string;
  uuid: string;
  rights: readonly Right[];
  /** What the clock of the server is ahead of this browser. */
  skewMs: number;
  /** The plugin ended the session; the login window says why. */
  lost: boolean;
}

const NOBODY: SessionState = { name: '', uuid: '', rights: [], skewMs: 0, lost: false };
export const useSession = create<SessionState>(() => NOBODY);

export const can = (right: Right): boolean => useSession.getState().rights.includes(right);
export const useRight = (right: Right): boolean => useSession((state) => state.rights.includes(right));

/** The time on the server, the time base of everything in the log. */
export const serverNow = (): number => Date.now() + useSession.getState().skewMs;

function accept(reply: SessionReply): void {
  if (reply.session) storeSession(reply.session);
  useSession.setState({
    name: reply.name,
    uuid: reply.uuid,
    rights: reply.rights,
    skewMs: Math.abs(reply.now - Date.now()) < 1500 ? 0 : reply.now - Date.now(),
    lost: false,
  });
}

export interface Invitation {
  token: string;
  name: string;
  uuid: string;
  /** True when this person has no PIN yet and chooses one now. */
  first: boolean;
  pinLength: number;
}

/** Takes the key out of the address, so that it stays neither there nor in the history. */
export function takeToken(): string | null {
  const token = /^#login=([\w-]{20,100})$/.exec(window.location.hash)?.[1] ?? null;
  if (token) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return token;
}

export async function readInvitation(token: string): Promise<Invitation> {
  const reply = await call<Omit<Invitation, 'token'>>('/login/start', { body: { token } });
  return { ...reply, token };
}

export async function signIn(token: string, pin: string): Promise<void> {
  storeSession(null);
  accept(await call<SessionReply>('/login', { body: { token, pin } }));
}

/** Goes on with the session of this tab after a reload. */
export async function resume(): Promise<boolean> {
  if (!storedSession()) return false;
  accept(await call<SessionReply>('/session'));
  return true;
}

/** Rights can change in the game while somebody is signed in. */
export async function refreshRights(): Promise<void> {
  accept(await call<SessionReply>('/session', { idle: true }));
}

export function signOut(): void {
  if (storedSession()) void call('/logout', { body: {} }).catch(() => undefined);
  storeSession(null);
  useSession.setState(NOBODY);
}

export function watchForLoss(callback: () => void): void {
  whenSessionIsLost(() => {
    useSession.setState({ ...NOBODY, lost: true });
    callback();
  });
}
