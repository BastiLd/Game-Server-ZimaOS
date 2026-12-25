// The provider in use: the invented case in the preview (PLAN 4), the plugin on a real server.
import { LIVE } from '@/config/live';
import { ApiProvider } from '@/live/ApiProvider';
import { MockProvider } from './mock/MockProvider';
import type { DataProvider } from './provider';

let current: DataProvider | null = null;

export function getProvider(): DataProvider {
  current ??= LIVE ? new ApiProvider() : new MockProvider();
  return current;
}
