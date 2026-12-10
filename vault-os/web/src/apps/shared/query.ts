import type { QueryState } from '@/data/useQuery';

/** The state of a window that waits for several queries: the worst one wins. */
export function combineStates(...states: QueryState[]): QueryState {
  if (states.includes('error')) return 'error';
  if (states.includes('loading')) return 'loading';
  if (states.includes('empty')) return 'empty';
  return 'ready';
}
