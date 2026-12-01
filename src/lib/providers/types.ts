/* A DataProvider turns an outside source into PrepIQ records.
   Use only sources you have a license or written permission to use. */
export type ProviderGame = {
  externalId: string; season: number; date: string; round?: string; venue?: string;
  home: { name: string; city: string }; away: { name: string; city: string };
  homeScore?: number | null; awayScore?: number | null; final: boolean;
};
export type ProviderTeamSeason = {
  name: string; city: string; season: number; wins: number; losses: number; ties?: number;
  classification?: string; district?: string; districtRecord?: string; stateRank?: number; rating?: number; headCoach?: string;
};
export interface DataProvider {
  readonly id: string;
  fetchGames(since: Date): Promise<ProviderGame[]>;
  fetchTeamSeasons(season: number): Promise<ProviderTeamSeason[]>;
}
