/* Seeds the database from the Dec 1, 2026 snapshot in /data.
   Safe to re-run: every write is an upsert. */
import { PrismaClient, Association, GameStatus, RatingService } from '@prisma/client';
import schools from '../data/schools.json';
import games from '../data/games.json';
import players from '../data/players.json';

const prisma = new PrismaClient();

type SeedSchool = (typeof schools)[number] & { season?: any; county?: string; mascot?: string };
type SeedPlayer = {
  firstName: string; lastName: string; classYear: number; position?: string; jersey?: string;
  heightIn?: number; weightLb?: number; schoolSlug?: string | null; schoolName?: string;
  commitment?: string | null; commitStatus?: string;
  ratings?: Partial<Record<RatingService, { rating: number; stars?: number | null; stateRank?: number | null; natRank?: number | null }>>;
  stats?: Record<string, number>;
};

async function main() {
  const idBySlug = new Map<string, string>();
  for (const s of schools as SeedSchool[]) {
    const data = {
      name: s.name, city: s.city, county: s.county ?? null, mascot: s.mascot ?? null,
      colorHex: s.colorHex ?? null, association: (s.association ?? 'FHSAA') as Association,
      classification: s.classification ?? null, district: s.district ?? null, headCoach: s.headCoach ?? null,
    };
    const row = await prisma.school.upsert({ where: { slug: s.slug }, update: data, create: { slug: s.slug, ...data } });
    idBySlug.set(s.slug, row.id);
    if (s.season) {
      const { season, ...rest } = s.season;
      await prisma.teamSeason.upsert({
        where: { schoolId_season: { schoolId: row.id, season } },
        update: rest, create: { schoolId: row.id, season, ...rest },
      });
    }
  }
  console.log(`schools: ${idBySlug.size}`);

  await prisma.game.deleteMany({ where: { source: 'seed' } });
  for (const g of games) {
    await prisma.game.create({
      data: {
        season: g.season, date: new Date(g.date), homeId: idBySlug.get(g.home)!, awayId: idBySlug.get(g.away)!,
        homeScore: g.homeScore, awayScore: g.awayScore, status: g.status as GameStatus, round: g.round,
        overtime: g.overtime, venue: g.venue, source: 'seed',
      },
    });
  }
  console.log(`games: ${games.length}`);

  let n = 0;
  for (const p of players as SeedPlayer[]) {
    const schoolId = p.schoolSlug ? idBySlug.get(p.schoolSlug) ?? null : null;
    const existing = await prisma.player.findFirst({ where: { firstName: p.firstName, lastName: p.lastName, classYear: p.classYear } });
    const data = {
      firstName: p.firstName, lastName: p.lastName, classYear: p.classYear, position: p.position ?? null,
      jersey: p.jersey ?? null, heightIn: p.heightIn ?? null, weightLb: p.weightLb ?? null, schoolId,
      schoolName: p.schoolName ?? null, commitment: p.commitment ?? null, commitStatus: p.commitStatus ?? null,
    };
    const row = existing
      ? await prisma.player.update({ where: { id: existing.id }, data })
      : await prisma.player.create({ data });
    for (const [service, r] of Object.entries(p.ratings ?? {})) {
      if (!r) continue;
      const v = { rating: r.rating, stars: r.stars ?? null, stateRank: r.stateRank ?? null, natRank: r.natRank ?? null };
      await prisma.recruitRating.upsert({
        where: { playerId_service: { playerId: row.id, service: service as RatingService } },
        update: v, create: { playerId: row.id, service: service as RatingService, ...v },
      });
    }
    if (p.stats) {
      const { season, ...s } = p.stats as any;
      await prisma.playerSeasonStat.upsert({
        where: { playerId_season: { playerId: row.id, season } }, update: s, create: { playerId: row.id, season, ...s },
      });
    }
    n++;
  }
  console.log(`players: ${n}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
