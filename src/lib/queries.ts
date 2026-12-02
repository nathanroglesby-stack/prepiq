import { prisma } from './db';
import type { RatingService } from '@prisma/client';

export const SEASON = Number(process.env.CURRENT_SEASON ?? 2026);
/** Games scheduled before this moment with no score are treated as "no score reported", not upcoming. */
export const upcomingSince = () => new Date(Date.now() - 6 * 3600_000);
export const PLAYOFF_ROUNDS = /^(?!regular season$|district$)./i;

/* Playoff brackets, in the order the site lists them. A game's round is "<division> <stage>",
   e.g. "3A State Semifinal" or "Open Division Week 2". */
export const DIVISIONS = ['6A', '5A', '4A', '3A', '2A', '1A', 'Open Division', 'FIT 6A-4A', 'FIT 3A-1A', 'Independent League 1', 'Independent League 2', 'SSAA'];
export function splitRound(round: string | null | undefined): { division: string; stage: string } {
  const r = round ?? '';
  const division = [...DIVISIONS].sort((a, b) => b.length - a.length).find((d) => r.startsWith(d + ' ')) ?? '';
  return { division, stage: division ? r.slice(division.length + 1) : r };
}

export async function counties(): Promise<string[]> {
  const rows = await prisma.school.findMany({ where: { county: { not: null }, sport: 'football' }, select: { county: true }, distinct: ['county'], orderBy: { county: 'asc' } });
  return rows.map((r) => r.county as string);
}

export async function rankedTeams(opts: { cls?: string; county?: string; q?: string; take?: number; skip?: number; sport?: string; district?: string }) {
  const where: any = { season: SEASON, school: { sport: opts.sport ?? 'football' } };
  if (opts.district) where.school.district = opts.district;
  if (opts.cls === 'SSAA') where.school.association = 'SSAA';
  else if (opts.cls === 'Independent') where.school.association = 'INDEPENDENT';
  else if (opts.cls) where.school.classification = opts.cls;
  if (opts.county) where.school.county = opts.county;
  if (opts.q) where.school.OR = [
    { name: { contains: opts.q, mode: 'insensitive' as const } },
    { city: { contains: opts.q, mode: 'insensitive' as const } },
    { headCoach: { contains: opts.q, mode: 'insensitive' as const } },
  ];
  const [rows, total] = await Promise.all([
    prisma.teamSeason.findMany({
      where, include: { school: true },
      orderBy: [{ stateRank: { sort: 'asc', nulls: 'last' } }, { wins: 'desc' }],
      take: opts.take ?? 50, skip: opts.skip ?? 0,
    }),
    prisma.teamSeason.count({ where }),
  ]);
  return { rows, total };
}

export async function recruits(opts: { cls?: number; q?: string; sort?: RatingService; take?: number; county?: string }) {
  const sort = opts.sort ?? 'INDUSTRY';
  const players = await prisma.player.findMany({
    where: {
      ratings: { some: { service: sort } },
      ...(opts.cls ? { classYear: opts.cls } : {}),
      ...(opts.county ? { school: { county: opts.county } } : {}),
      ...(opts.q ? { OR: [
        { lastName: { contains: opts.q, mode: 'insensitive' as const } }, { firstName: { contains: opts.q, mode: 'insensitive' as const } },
        { schoolName: { contains: opts.q, mode: 'insensitive' as const } }, { position: { contains: opts.q, mode: 'insensitive' as const } },
        { commitment: { contains: opts.q, mode: 'insensitive' as const } },
      ] } : {}),
    },
    include: { ratings: true, school: true },
    take: 500,
  });
  const val = (p: (typeof players)[number]) => p.ratings.find((r) => r.service === sort)?.rating ?? -1;
  return players.sort((a, b) => val(b) - val(a)).slice(0, opts.take ?? 100);
}

export const rating = (p: { ratings: { service: RatingService; rating: number; stars: number | null; stateRank: number | null; natRank: number | null }[] }, s: RatingService) =>
  p.ratings.find((r) => r.service === s) ?? null;

/** Soccer goal leaders for a sport (season stats from the team stat books). */
export async function topScorers(sport: string, take = 10) {
  const rows = await prisma.playerSeasonStat.findMany({
    where: { season: SEASON, goals: { gt: 0 }, games: { gt: 0 }, player: { school: { sport } } },
    include: { player: { include: { school: true } } },
    orderBy: [{ goals: 'desc' }, { assists: 'desc' }], take: 400,
  });
  // Some teams key in impossible totals (e.g. 80 goals in 5 games); leave those out of leaderboards.
  return rows.filter((r) => r.goals <= r.games * 4 && r.assists <= r.games * 4).slice(0, take);
}
