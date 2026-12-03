/* Queries behind search, stat leaders, top performers, game previews and sponsors. */
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { isBasketball, isSoccer, kindOf } from '@/lib/sport';

export const ET = 'America/New_York';
/** Start of today in Eastern time. */
export function etDayStart(d = new Date()) {
  const day = d.toLocaleDateString('en-CA', { timeZone: ET });
  const offset = new Date(`${day}T12:00:00Z`).toLocaleString('en-US', { timeZone: ET, timeZoneName: 'shortOffset' }).match(/GMT([+-]\d+)/)?.[1] ?? '-5';
  return new Date(`${day}T00:00:00${offset.startsWith('-') ? '-' : '+'}${String(Math.abs(Number(offset))).padStart(2, '0')}:00`);
}

export async function searchAll(q: string) {
  const term = q.trim();
  if (term.length < 2) return { teams: [], players: [] };
  const [teams, players] = await Promise.all([
    prisma.school.findMany({
      where: { state: 'FL', seasons: { some: { season: SEASON } }, OR: [{ name: { contains: term, mode: 'insensitive' } }, { city: { contains: term, mode: 'insensitive' } }, { mascot: { contains: term, mode: 'insensitive' } }] },
      include: { seasons: { where: { season: SEASON } } }, orderBy: [{ name: 'asc' }, { sport: 'asc' }], take: 60,
    }),
    prisma.player.findMany({
      where: { OR: [{ lastName: { contains: term, mode: 'insensitive' } }, { AND: [{ claimed: true }, { displayFirstName: { contains: term.split(' ')[0], mode: 'insensitive' } }] }] },
      include: { school: true }, orderBy: [{ lastName: 'asc' }], take: 60,
    }),
  ]);
  return { teams, players };
}

type Cat = { key: string; label: string; unit: string; field: string; min?: number; perGame?: boolean };
export const LEADER_CATS: Record<string, Cat[]> = {
  football: [
    { key: 'passYds', label: 'Passing yards', unit: 'yds', field: 'passYds' },
    { key: 'passTd', label: 'Passing TDs', unit: 'TD', field: 'passTd' },
    { key: 'rushYds', label: 'Rushing yards', unit: 'yds', field: 'rushYds' },
    { key: 'rushTd', label: 'Rushing TDs', unit: 'TD', field: 'rushTd' },
    { key: 'recYds', label: 'Receiving yards', unit: 'yds', field: 'recYds' },
    { key: 'rec', label: 'Receptions', unit: 'rec', field: 'rec' },
    { key: 'tackles', label: 'Tackles', unit: 'tkl', field: 'tackles' },
    { key: 'sacks', label: 'Sacks', unit: 'sacks', field: 'sacks' },
    { key: 'ints', label: 'Interceptions', unit: 'INT', field: 'ints' },
  ],
  basketball: [
    { key: 'ppg', label: 'Points per game', unit: 'ppg', field: 'points', perGame: true },
    { key: 'points', label: 'Total points', unit: 'pts', field: 'points' },
    { key: 'rpg', label: 'Rebounds per game', unit: 'rpg', field: 'rebounds', perGame: true },
    { key: 'apg', label: 'Assists per game', unit: 'apg', field: 'assists', perGame: true },
    { key: 'threes', label: '3-pointers made', unit: '3PM', field: 'threes' },
    { key: 'steals', label: 'Steals', unit: 'stl', field: 'steals' },
    { key: 'blocks', label: 'Blocks', unit: 'blk', field: 'blocks' },
  ],
  soccer: [
    { key: 'goals', label: 'Goals', unit: 'G', field: 'goals' },
    { key: 'assists', label: 'Assists', unit: 'A', field: 'assists' },
    { key: 'points', label: 'Points', unit: 'pts', field: 'points' },
    { key: 'saves', label: 'Saves', unit: 'saves', field: 'saves' },
    { key: 'shutouts', label: 'Shutouts', unit: 'SO', field: 'shutouts' },
  ],
};

/** Statewide season leaders for one category, optionally within a class or county. */
export async function leaders(sport: string, field: string, opts: { cls?: string; county?: string; take?: number; perGame?: boolean }) {
  const school: any = { sport };
  if (opts.cls) school.classification = opts.cls;
  if (opts.county) school.county = opts.county;
  const rows = await prisma.playerSeasonStat.findMany({
    where: { season: SEASON, [field]: { gt: 0 }, player: { school } } as any,
    include: { player: { include: { school: true } } },
    orderBy: { [field]: 'desc' } as any, take: opts.perGame ? 1500 : 300,
  });
  // Soccer stat books have a few impossible entries (e.g. 80 goals in 5 games); leave those out.
  // Basketball "per game" categories rank by average (min. 3 games); totals rank by total.
  if (isBasketball(sport)) {
    const good = rows.filter((r) => r.games > 0 && r.points <= r.games * 70);
    const avg = (r: (typeof rows)[number]) => (r as any)[field] / r.games;
    return (opts.perGame ? good.filter((r) => r.games >= 3).sort((a, b) => avg(b) - avg(a)) : good).slice(0, opts.take ?? 25);
  }
  const ok = isSoccer(sport) ? rows.filter((r) => r.games > 0 && r.goals <= r.games * 4 && r.assists <= r.games * 4 && r.points <= r.games * 10 && r.saves <= r.games * 40) : rows;
  return ok.slice(0, opts.take ?? 25);
}

/** The latest 7-day window that has games with stats (so the section isn't empty in a quiet week). */
async function windowEnd(sport: string) {
  const last = await prisma.game.findFirst({ where: { sport, status: 'FINAL', date: { lte: new Date() } }, orderBy: { date: 'desc' }, select: { date: true } });
  return last?.date ?? new Date();
}

export async function topPerformers(sport: string) {
  const end = await windowEnd(sport);
  const start = new Date(end.getTime() - 7 * 86400_000);
  const lines = await prisma.playerGameStat.findMany({
    where: { game: { sport, date: { gte: start, lte: new Date(end.getTime() + 86400_000) } } },
    include: { player: true, school: true, game: { include: { home: true, away: true } } },
  });
  const top = (score: (l: (typeof lines)[number]) => number, n = 5) => [...lines].filter((l) => score(l) > 0).sort((a, b) => score(b) - score(a)).slice(0, n);
  const games = await prisma.game.findMany({
    where: { sport, status: 'FINAL', date: { gte: start, lte: new Date(end.getTime() + 86400_000) } },
    include: { home: { include: { seasons: { where: { season: SEASON } } } }, away: { include: { seasons: { where: { season: SEASON } } } } },
  });
  const margin = (g: (typeof games)[number]) => Math.abs((g.homeScore ?? 0) - (g.awayScore ?? 0));
  const upsets = games.map((g) => {
    const hw = (g.homeScore ?? 0) > (g.awayScore ?? 0);
    const w = hw ? g.home : g.away, l = hw ? g.away : g.home;
    const wr = w.seasons[0]?.stateRank ?? 999, lr = l.seasons[0]?.stateRank ?? 999;
    return { g, w, l, wr, lr, gap: g.homeScore === g.awayScore ? 0 : wr - lr };
  }).filter((x) => x.gap >= 25 && x.lr <= 100).sort((a, b) => b.gap - a.gap).slice(0, 5);
  const goalEvents = isSoccer(sport) ? await prisma.gameEvent.findMany({ where: { playerId: { not: null }, createdAt: { gte: start } } }) : [];
  const goalCounts = new Map<string, { name: string; n: number; gameId: string }>();
  for (const e of goalEvents) { const k = `${e.playerId}|${e.gameId}`; const c = goalCounts.get(k) ?? { name: e.playerName ?? '', n: 0, gameId: e.gameId }; c.n++; goalCounts.set(k, c); }
  return {
    start, end,
    passing: top((l) => l.passYds), rushing: top((l) => l.rushYds), receiving: top((l) => l.recYds), defense: top((l) => l.tackles + l.sacks * 2 + l.ints * 3),
    goals: top((l) => l.goals * 2 + l.assists), scoring: top((l) => l.points + (l.rebounds + l.assists) * 0.5), liveGoals: [...goalCounts.entries()].filter(([, c]) => c.n >= 2).map(([k, c]) => ({ playerId: k.split('|')[0], ...c })),
    blowouts: [...games].sort((a, b) => margin(b) - margin(a)).slice(0, 5), upsets,
  };
}

/** Records, ranks, recent form and head-to-head for a game preview. */
export async function gamePreview(g: { id: string; homeId: string; awayId: string; date: Date; sport: string }) {
  const recent = (id: string) => prisma.game.findMany({
    where: { status: 'FINAL', id: { not: g.id }, date: { lt: g.date }, OR: [{ homeId: id }, { awayId: id }] },
    include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 5,
  });
  const [home, away, h2h] = await Promise.all([
    recent(g.homeId), recent(g.awayId),
    prisma.game.findMany({ where: { status: 'FINAL', id: { not: g.id }, OR: [{ homeId: g.homeId, awayId: g.awayId }, { homeId: g.awayId, awayId: g.homeId }] }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 10 }),
  ]);
  return { home, away, h2h };
}

/** A sponsor for this page: team-specific first, then sport-wide, then site-wide. */
export async function sponsorFor(opts: { sport?: string | null; schoolIds?: string[] }) {
  const all = await prisma.sponsor.findMany({ where: { active: true } });
  const team = all.filter((s) => s.schoolId && opts.schoolIds?.includes(s.schoolId));
  const sport = all.filter((s) => !s.schoolId && s.sport && s.sport === opts.sport);
  const site = all.filter((s) => !s.schoolId && !s.sport);
  const pool = team.length ? team : sport.length ? sport : site;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
