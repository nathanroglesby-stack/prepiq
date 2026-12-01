import { prisma } from './db';
import type { RatingService } from '@prisma/client';

export const SEASON = Number(process.env.CURRENT_SEASON ?? 2026);
export const PLAYOFF_ROUNDS = /regional|state|final|semifinal|quarterfinal|league/i;

export async function rankedTeams(opts: { cls?: string; county?: string; q?: string; take?: number; skip?: number }) {
  const where: any = { season: SEASON, school: {} };
  if (opts.cls === 'SSAA') where.school.association = 'SSAA';
  else if (opts.cls === 'Independent') where.school.association = 'INDEPENDENT';
  else if (opts.cls) where.school.classification = opts.cls;
  if (opts.county) where.school.county = opts.county;
  if (opts.q) where.school.OR = [
    { name: { contains: opts.q, mode: 'insensitive' } },
    { city: { contains: opts.q, mode: 'insensitive' } },
    { headCoach: { contains: opts.q, mode: 'insensitive' } },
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

export async function recruits(opts: { cls?: number; q?: string; sort?: RatingService; take?: number }) {
  const sort = opts.sort ?? 'INDUSTRY';
  const players = await prisma.player.findMany({
    where: {
      ratings: { some: { service: sort } },
      ...(opts.cls ? { classYear: opts.cls } : {}),
      ...(opts.q ? { OR: [
        { lastName: { contains: opts.q, mode: 'insensitive' } }, { firstName: { contains: opts.q, mode: 'insensitive' } },
        { schoolName: { contains: opts.q, mode: 'insensitive' } }, { position: { contains: opts.q, mode: 'insensitive' } },
        { commitment: { contains: opts.q, mode: 'insensitive' } },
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
