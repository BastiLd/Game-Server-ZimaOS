// Reading the log page by page. (Opus 5.6)
import { useCallback, useEffect, useRef, useState } from 'react';
import { live } from '@/i18n/p13/live';
import { ApiFailure, call, pathOf } from './api';
import type { LogPage, LogRow } from './types';

/** Why a request failed, in words for the person in front of it. */
export function reasonOf(error: unknown): string {
  const { code = 'failed', details = {} } = error instanceof ApiFailure ? error : {};
  if (code === 'search') {
    const mistake = live.protocol.mistakes[String(details.key)];
    if (mistake) return mistake(String(details.value ?? ''));
  }
  return live.errors[code] ?? live.errors.failed ?? code;
}

interface LogState {
  key: string;
  rows: LogRow[];
  more: boolean;
  problem: string | null;
}

/**
 * The newest entries for a search in the language of `/vl l`, and older ones on demand. Entries
 * that arrive while somebody reads would shift the pages, so double rows are left out.
 */
export function useLog(query: string | null) {
  const [attempt, setAttempt] = useState(0);
  const key = `${query ?? ''}#${attempt}`;
  const [state, setState] = useState<LogState | null>(null);
  const [adding, setAdding] = useState(false);
  const offset = useRef(0);

  useEffect(() => {
    if (query === null) return undefined;
    let alive = true;
    offset.current = 0;
    call<LogPage>(pathOf('/search', { q: query, offset: 0 })).then(
      (page) => alive && setState({ key, rows: page.rows, more: page.more, problem: null }),
      (error: unknown) => alive && setState({ key, rows: [], more: false, problem: reasonOf(error) }),
    );
    return () => {
      alive = false;
    };
  }, [query, key]);

  const older = useCallback(async (): Promise<void> => {
    if (query === null) return;
    setAdding(true);
    try {
      offset.current += 100;
      const page = await call<LogPage>(pathOf('/search', { q: query, offset: offset.current }));
      setState((now) => {
        if (!now || now.key !== key) return now;
        const known = new Set(now.rows.map((row) => row.table + row.id + row.action));
        const fresh = page.rows.filter((row) => !known.has(row.table + row.id + row.action));
        return { ...now, rows: [...now.rows, ...fresh], more: page.more };
      });
    } catch (error) {
      setState((now) => now && { ...now, problem: reasonOf(error) });
    } finally {
      setAdding(false);
    }
  }, [query, key]);

  return {
    rows: state?.rows ?? [],
    more: state?.more ?? false,
    problem: state?.key === key ? state.problem : null,
    busy: query !== null && state?.key !== key,
    adding,
    older,
    reload: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
