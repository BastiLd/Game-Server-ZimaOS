// The connection to the VaultLog plugin (docs/ARCHITEKTUR.md, decision 12). (Opus 5.6)
import { BASE_PATH } from '@/config/brand';

const SESSION_KEY = 'vaultos.session';

/** A request the plugin refused, or `offline` when it could not be reached at all. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(`${status} ${code}`);
  }
}

// The key of the session lives in this tab only. A cookie would also go to every other service on
// the same address, because browsers do not separate cookies by port.
let session: string | null = null;

export function storedSession(): string | null {
  try {
    session ??= window.sessionStorage.getItem(SESSION_KEY);
  } catch {
    /* storage is blocked: the session ends with a reload */
  }
  return session;
}

export function storeSession(key: string | null): void {
  session = key;
  try {
    if (key) window.sessionStorage.setItem(SESSION_KEY, key);
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* see above */
  }
}

let onLost: () => void = () => undefined;
/** Called once when the plugin no longer knows the session (time out, right taken away, restart). */
export function whenSessionIsLost(callback: () => void): void {
  onLost = callback;
}

export interface CallOptions {
  body?: Record<string, unknown>;
  /** Asked by the page on its own; such requests do not keep the session alive. */
  idle?: boolean;
}

export type Values = Readonly<Record<string, string | number | null | undefined>>;

/** Path with its values, without those that are not set. */
export function pathOf(path: string, values: Values = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== null && value !== undefined) query.set(key, String(value));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export async function call<T>(path: string, options: CallOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'X-VaultLog': '1' };
  const key = storedSession();
  if (key) headers.Authorization = `Bearer ${key}`;
  if (options.idle) headers['X-VaultLog-Idle'] = '1';
  let answer: Response;
  try {
    answer = await fetch(`${BASE_PATH}/api${path}`, {
      method: options.body ? 'POST' : 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    throw new ApiFailure(0, 'offline');
  }
  const data: unknown = await answer.json().catch(() => null);
  if (answer.ok) return data as T;
  const { error, ...details } = (data ?? {}) as Record<string, unknown>;
  const code = typeof error === 'string' ? error : 'failed';
  if (code === 'login' && key && key === session) {
    storeSession(null);
    onLost();
  }
  throw new ApiFailure(answer.status, code, details);
}

/** The same request for several windows at once, and again only after `keepMs`. */
export function shared<T>(keepMs: number, load: () => Promise<T>): () => Promise<T> {
  let last: { at: number; answer: Promise<T> } | null = null;
  return () => {
    if (last && performance.now() - last.at < keepMs) return last.answer;
    const answer = load();
    last = { at: performance.now(), answer };
    answer.catch(() => {
      last = null;
    });
    return answer;
  };
}
