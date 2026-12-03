/* Rivalry pages: every meeting PrepIQ has on file between two programs, plus state title games. */
import { prisma } from '@/lib/db';
import { FOOTBALL_TITLES } from '@/lib/champions';

export const pairSlug = (a: string, b: string) => [a, b].sort().join('--vs--');
export const splitPair = (p: string) => { const [a, b] = decodeURIComponent(p).split('--vs--'); return a && b ? [a, b] as const : null; };

const norm = (s: string) => s.toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '');

export async function rivalry(slugA: string, slugB: string) {
  const [a, b] = await Promise.all([prisma.school.findUnique({ where: { slug: slugA } }), prisma.school.findUnique({ where: { slug: slugB } })]);
  if (!a || !b) return null;
  const games = await prisma.game.findMany({
    where: { status: 'FINAL', OR: [{ homeId: a.id, awayId: b.id }, { homeId: b.id, awayId: a.id }] },
    include: { home: true, away: true }, orderBy: { date: 'desc' },
  });
  const scoreFor = (g: (typeof games)[number], id: string) => (g.homeId === id ? g.homeScore! : g.awayScore!);
  let aw = 0, bw = 0, t = 0, apts = 0, bpts = 0;
  for (const g of games) { const x = scoreFor(g, a.id), y = scoreFor(g, b.id); apts += x; bpts += y; if (x > y) aw++; else if (y > x) bw++; else t++; }
  const biggest = [...games].sort((p, q) => Math.abs(q.homeScore! - q.awayScore!) - Math.abs(p.homeScore! - p.awayScore!)).slice(0, 5);
  // State title games between the two (football; matched by school name, so only when both names are unique).
  const titles = a.sport === 'football' && b.sport === 'football'
    ? FOOTBALL_TITLES.filter((r) => { const n = [norm(r.winner), norm(r.loser)]; return n.includes(norm(a.name)) && n.includes(norm(b.name)); })
    : [];
  let streak = { who: '', n: 0 };
  for (const g of games) { const x = scoreFor(g, a.id), y = scoreFor(g, b.id); const w = x > y ? a.name : y > x ? b.name : ''; if (!streak.n) streak = { who: w, n: w ? 1 : 0 }; else if (w === streak.who) streak.n++; else break; }
  const upcoming = await prisma.game.findFirst({ where: { status: { not: 'FINAL' }, date: { gte: new Date(Date.now() - 6 * 3600_000) }, OR: [{ homeId: a.id, awayId: b.id }, { homeId: b.id, awayId: a.id }] }, orderBy: { date: 'asc' } });
  return { a, b, games, last10: games.slice(0, 10), biggest, aw, bw, t, apts, bpts, titles, streak, upcoming };
}

/** Matchups worth a rivalry page: teams that met more than once, and games between two ranked teams. */
export async function featuredRivalries(sport: string) {
  const games = await prisma.game.findMany({ where: { sport, status: 'FINAL' }, include: { home: { include: { seasons: true } }, away: { include: { seasons: true } } } });
  const pairs = new Map<string, { a: typeof games[number]['home']; b: typeof games[number]['away']; n: number; best: number }>();
  for (const g of games) {
    const k = pairSlug(g.home.slug, g.away.slug);
    const rank = (s: typeof g.home) => Math.min(...s.seasons.map((x) => x.stateRank ?? 999), 999);
    const p = pairs.get(k) ?? { a: g.home, b: g.away, n: 0, best: rank(g.home) + rank(g.away) };
    p.n++; pairs.set(k, p);
  }
  const list = [...pairs.entries()].map(([slug, p]) => ({ slug, ...p }));
  return {
    repeat: list.filter((p) => p.n > 1).sort((x, y) => y.n - x.n || x.best - y.best).slice(0, 30),
    ranked: list.filter((p) => p.n === 1 && p.best <= 60).sort((x, y) => x.best - y.best).slice(0, 30),
  };
}
