import { manualProvider } from './manual';
import { licensedFeedProvider } from './licensed-feed';
import type { DataProvider } from './types';

export function getProvider(): DataProvider {
  return process.env.DATA_PROVIDER === 'licensed-feed' ? licensedFeedProvider : manualProvider;
}
export type { DataProvider } from './types';
