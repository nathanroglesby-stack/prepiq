import type { DataProvider, ProviderGame, ProviderTeamSeason } from './types';

/* Template for a licensed sports data feed (for example a MaxPreps/PlayOn partnership,
   or a commercial high school sports data API). Fill in the endpoints and field
   mapping from your provider's documentation. */
const BASE = process.env.DATA_PROVIDER_BASE_URL ?? '';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${process.env.DATA_PROVIDER_API_KEY}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Feed ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export const licensedFeedProvider: DataProvider = {
  id: 'licensed-feed',
  async fetchGames(since) {
    const rows = await get<any[]>(`/games?state=FL&sport=football&since=${since.toISOString()}`);
    return rows.map((r): ProviderGame => ({
      externalId: String(r.id), season: r.season, date: r.start_time, round: r.round, venue: r.venue,
      home: { name: r.home.name, city: r.home.city }, away: { name: r.away.name, city: r.away.city },
      homeScore: r.home_score, awayScore: r.away_score, final: r.status === 'final',
    }));
  },
  async fetchTeamSeasons(season) {
    const rows = await get<any[]>(`/standings?state=FL&sport=football&season=${season}`);
    return rows.map((r): ProviderTeamSeason => ({
      name: r.school.name, city: r.school.city, season, wins: r.wins, losses: r.losses, ties: r.ties,
      classification: r.classification, district: r.district, districtRecord: r.district_record,
      stateRank: r.state_rank, rating: r.rating, headCoach: r.head_coach,
    }));
  },
};
