// The provider in use. The prototype always answers from the MockProvider (PLAN 4).
import { MockProvider } from './mock/MockProvider';
import type { DataProvider } from './provider';

let current: DataProvider | null = null;

export function getProvider(): DataProvider {
  current ??= new MockProvider();
  return current;
}
