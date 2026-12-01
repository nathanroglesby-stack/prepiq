import type { DataProvider } from './types';

/** Default: no outside feed. Data comes from the seed snapshot and approved score submissions. */
export const manualProvider: DataProvider = {
  id: 'manual',
  async fetchGames() { return []; },
  async fetchTeamSeasons() { return []; },
};
