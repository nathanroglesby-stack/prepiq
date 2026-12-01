/* Pulls new games and standings from the configured provider.
   Schedule it with Vercel Cron (see vercel.json); protected by CRON_SECRET. */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getProvider } from '@/lib/providers';

const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function schoolId(name: string, city: string) {
  const slug = slugify(`${name}-${city}`);
  const row = await prisma.school.upsert({ where: { slug }, update: {}, create: { slug, name, city } });
  return row.id;
}

export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const provider = getProvider();
  const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 7);
  const games = await provider.fetchGames(since);
  let upserts = 0;
  for (const g of games) {
    const source = `${provider.id}:${g.externalId}`;
    const data = {
      season: g.season, date: new Date(g.date), round: g.round ?? null, venue: g.venue ?? null,
      homeId: await schoolId(g.home.name, g.home.city), awayId: await schoolId(g.away.name, g.away.city),
      homeScore: g.homeScore ?? null, awayScore: g.awayScore ?? null, status: g.final ? 'FINAL' as const : 'SCHEDULED' as const,
    };
    const existing = await prisma.game.findFirst({ where: { source } });
    if (existing) await prisma.game.update({ where: { id: existing.id }, data });
    else await prisma.game.create({ data: { ...data, source } });
    upserts++;
  }
  const season = new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const standings = await provider.fetchTeamSeasons(season);
  for (const t of standings) {
    const id = await schoolId(t.name, t.city);
    if (t.headCoach || t.classification || t.district) {
      await prisma.school.update({ where: { id }, data: { headCoach: t.headCoach, classification: t.classification, district: t.district } });
    }
    const v = { wins: t.wins, losses: t.losses, ties: t.ties ?? 0, districtRecord: t.districtRecord, stateRank: t.stateRank, rating: t.rating, source: provider.id };
    await prisma.teamSeason.upsert({ where: { schoolId_season: { schoolId: id, season } }, update: v, create: { schoolId: id, season, ...v } });
  }
  return NextResponse.json({ provider: provider.id, games: upserts, standings: standings.length });
}
