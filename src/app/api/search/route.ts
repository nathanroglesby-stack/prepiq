import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { playerName } from '@/lib/names';
import { SPORTS, sportOf } from '@/lib/sport';

/* Instant search for the header box: up to 8 teams and 6 players as you type. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim();
  if (q.length < 2) return NextResponse.json({ teams: [], players: [] });
  const words = q.split(/\s+/);
  const [teams, players] = await Promise.all([
    prisma.school.findMany({
      where: { state: 'FL', seasons: { some: { season: SEASON } }, AND: words.map((w) => ({ OR: [{ name: { contains: w, mode: 'insensitive' as const } }, { city: { contains: w, mode: 'insensitive' as const } }, { mascot: { contains: w, mode: 'insensitive' as const } }] })) },
      select: { slug: true, name: true, city: true, sport: true, mascot: true, seasons: { where: { season: SEASON }, select: { wins: true, losses: true, ties: true, stateRank: true } } },
      take: 40,
    }),
    prisma.player.findMany({
      where: { lastName: { startsWith: words[words.length - 1], mode: 'insensitive' } },
      include: { school: { select: { name: true, sport: true } } }, take: 6, orderBy: [{ classYear: 'asc' }],
    }),
  ]);
  // Exact/starting name matches first, then ranked teams.
  const lq = q.toLowerCase();
  const score = (t: (typeof teams)[number]) => (t.name.toLowerCase() === lq ? 0 : t.name.toLowerCase().startsWith(lq) ? 1 : 2) * 10000 + (t.seasons[0]?.stateRank ?? 9999);
  return NextResponse.json({
    teams: teams.sort((a, b) => score(a) - score(b)).slice(0, 8).map((t) => {
      const s = t.seasons[0];
      return { href: `/teams/${t.slug}`, name: `${t.name}${t.mascot ? ` ${t.mascot}` : ''}`, sub: `${SPORTS[sportOf(t.sport)].icon} ${SPORTS[sportOf(t.sport)].label} · ${t.city}${s ? ` · ${s.wins}-${s.losses}${s.ties ? `-${s.ties}` : ''}` : ''}` };
    }),
    players: players.map((p) => ({ href: `/players/${p.id}`, name: playerName(p), sub: `${p.school ? `${SPORTS[sportOf(p.school.sport)].icon} ${p.school.name}` : p.schoolName ?? ''}${p.position ? ` · ${p.position}` : ''}${p.classYear ? ` · ${p.classYear}` : ''}` })),
  }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
