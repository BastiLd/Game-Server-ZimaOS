'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getProvider } from './current';
import type { DataProvider } from './provider';

export type QueryState = 'loading' | 'ready' | 'empty' | 'error';

export interface QueryResult<T> {
  /** Data state for AppFrame: loading until the first answer, then ready, empty or error. */
  state: QueryState;
  /** Last answer; stays visible while a changed query is still on its way. */
  data: T | null;
  /** True while a request is running (also for a refresh that keeps the old data). */
  busy: boolean;
  reload: () => void;
}

interface Stored<T> {
  key: string;
  data: T | null;
  failed: boolean;
}

/**
 * Loads data from the provider. `key` names the query: when it changes, the query runs
 * again. `isEmpty` decides whether an answer counts as the empty state.
 */
export function useQuery<T>(
  key: string,
  load: (provider: DataProvider) => Promise<T>,
  isEmpty?: (value: T) => boolean,
): QueryResult<T> {
  const [stored, setStored] = useState<Stored<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const token = `${key}#${attempt}`;
  useEffect(() => {
    let alive = true;
    loadRef.current(getProvider()).then(
      (data) => {
        if (!alive) return;
        setStored({ key, data, failed: false });
        setDone(token);
      },
      () => {
        if (!alive) return;
        setStored((previous) => ({ key, data: previous?.data ?? null, failed: true }));
        setDone(token);
      },
    );
    return () => {
      alive = false;
    };
  }, [key, token]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const busy = done !== token;
  let state: QueryState = 'loading';
  if (stored) {
    if (stored.failed) state = busy ? 'loading' : 'error';
    else if (stored.data === null || isEmpty?.(stored.data)) {
      // (Opus 5.6) "Nothing found" for another key says nothing about this one.
      if (stored.key !== key) state = 'loading';
      else state = stored.data === null ? 'ready' : 'empty';
    } else state = 'ready';
  }
  return { state, data: stored?.data ?? null, busy, reload };
}
