/* PrepIQ power ratings: a simple rating system (SRS) built from final scores.
   rating = average capped margin of victory + average opponent rating, solved iteratively.
   Weekly snapshots (games through each Sunday) give movement arrows and a season chart. */
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { isBasketball, isSoccer } from '@/lib/sport';

type G = { h: string; a: string; hs: number; as: number; t: number };
export type PowerRow = { id: string; rating: number; sos: number; games: number; w: number; l: number; t: number };

export const CAP = (sport: string) => (isSoccer(sport) ? 4 : isBasketball(sport) ? 20 : 28);

function solve(games: G[], cap: number): Map<string, PowerRow> {
  const byTeam = new Map<string, { opp: string; m: number }[]>();
  const rec = new Map<string, { w: number; l: number; t: number }>();
  for (const g of games) {
    const m = Math.max(-cap, Math.min(cap, g.hs - g.as));
    (byTeam.get(g.h) ?? byTeam.set(g.h, []).get(g.h)!).push({ opp: g.a, m });
    (byTeam.get(g.a) ?? byTeam.set(g.a, []).get(g.a)!).push({ opp: g.h, m: -m });
    for (const [id, d] of [[g.h, g.hs - g.as], [g.a, g.as - g.hs]] as const) {
      const r = rec.get(id) ?? { w: 0, l: 0, t: 0 }; if (d > 0) r.w++; else if (d < 0) r.l++; else r.t++; rec.set(id, r);
    }
  }
  let r = new Map<string, number>(); for (const id of byTeam.keys()) r.set(id, 0);
  for (let i = 0; i < 60; i++) {
    const next = new Map<string, number>();
    for (const [id, list] of byTeam) next.set(id, list.reduce((s, x) => s + x.m + (r.get(x.opp) ?? 0), 0) / list.length);
    const mean = [...next.values()].reduce((s, v) => s + v, 0) / Math.max(1, next.size);
    for (const [k, v] of next) next.set(k, v - mean); // keep the average team at 0
    r = next;
  }
  const out = new Map<string, PowerRow>();
  for (const [id, list] of byTeam) {
    const sos = list.reduce((s, x) => s + (r.get(x.opp) ?? 0), 0) / list.length;
    out.set(id, { id, rating: r.get(id)!, sos, games: list.length, ...rec.get(id)! });
  }
  return out;
}

/** Sunday-night cutoffs from the first game through the latest final. */
function weeks(games: G[]) {
  if (!games.length) return [];
  const first = Math.min(...games.map((g) => g.t)), last = Math.max(...games.map((g) => g.t));
  const d = new Date(first); d.setUTCHours(12, 0, 0, 0);
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1);
  const out: number[] = [];
  for (let t = d.getTime() + 12 * 3600_000; t < last + 7 * 86400_000; t += 7 * 86400_000) out.push(t);
  return out;
}

async function compute(sport: string) {
  const rows = await prisma.game.findMany({ where: { sport, season: SEASON, status: 'FINAL', homeScore: { not: null }, awayScore: { not: null } }, select: { homeId: true, awayId: true, homeScore: true, awayScore: true, date: true } });
  const games: G[] = rows.map((g) => ({ h: g.homeId, a: g.awayId, hs: g.homeScore!, as: g.awayScore!, t: g.date.getTime() }));
  const cap = CAP(sport);
  const cut = weeks(games);
  // Teams need 3+ games in a snapshot to be ranked, so early weeks don't swing wildly.
  const snaps = cut.map((t) => { const m = solve(games.filter((g) => g.t <= t), cap); return { t, ranks: rankOf(m), ratings: Object.fromEntries([...m].map(([k, v]) => [k, +v.rating.toFixed(2)])) }; });
  const now = solve(games, cap);
  return { now: [...now.values()], snaps: snaps.map((s) => ({ t: s.t, ranks: s.ranks, ratings: s.ratings })) };
}

function rankOf(m: Map<string, PowerRow>) {
  const list = [...m.values()].filter((x) => x.games >= 3).sort((a, b) => b.rating - a.rating);
  return Object.fromEntries(list.map((x, i) => [x.id, i + 1])) as Record<string, number>;
}

export const powerRatings = unstable_cache(compute, ['power-ratings-v1'], { revalidate: 1800 });

/** One team's rating and rank by week, for the chart on its team page. */
export async function powerHistory(sport: string, schoolId: string) {
  const p = await powerRatings(sport);
  const ranks = (() => { const list = p.now.filter((x) => x.games >= 3).sort((a, b) => b.rating - a.rating); return { pos: list.findIndex((x) => x.id === schoolId) + 1, of: list.length }; })();
  const me = p.now.find((x) => x.id === schoolId) ?? null;
  const series = p.snaps.filter((s) => s.ratings[schoolId] != null).map((s) => ({ t: s.t, rating: s.ratings[schoolId], rank: s.ranks[schoolId] ?? null }));
  return { me, rank: ranks.pos || null, of: ranks.of, series };
}
