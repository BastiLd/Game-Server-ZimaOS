// Entry of the data layer: the provider in use and the hook windows read with.
export { getProvider } from './current';
export type { DataProvider } from './provider';
export * from './types';
export { useQuery, type QueryResult } from './useQuery';
