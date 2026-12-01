/* Seeds the database from the Dec 1, 2026 snapshot in /data.
   Safe to re-run: every write is an upsert. */
import { PrismaClient, Association, GameStatus, RatingService } from '@prisma/client';
import schools from '../data/schools.json';
import games from '../data/games.json';
import players from '../data/players.json';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

  // Keep stream links an admin pasted in, across re-seeds.
  const kept = new Map((await prisma.game.findMany({ where: { source: 'seed', streamUrl: { not: null } }, select: { homeId: true, awayId: true, round: true, streamUrl: true } }))
    .map((x) => [`${x.homeId}|${x.awayId}|${x.round}`, x.streamUrl]));
  await prisma.game.deleteMany({ where: { source: 'seed' } });
  for (const g of games) {
    await prisma.game.create({
      data: {
        season: g.season, date: new Date(g.date), homeId: idBySlug.get(g.home)!, awayId: idBySlug.get(g.away)!,
        homeScore: g.homeScore, awayScore: g.awayScore, status: g.status as GameStatus, round: g.round,
        overtime: g.overtime, venue: g.venue, streamUrl: (g as any).streamUrl ?? kept.get(`${idBySlug.get(g.home)}|${idBySlug.get(g.away)}|${g.round}`) ?? null, source: 'seed',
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
  await seedRosters(idBySlug);
}

/* Full team rosters and season stats (data/rosters/*.json).
   Each file is an array of { s: schoolSlug, n: schoolName, p: [[first, last, grade, jersey, heightIn, weightLb, position, stats|0]] }
   where stats = [gp, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints, tfl].
   Player ids are stable hashes, so profile links and claims survive re-seeding. */
async function seedRosters(idBySlug: Map<string, string>) {
  const dir = join(__dirname, '../data/rosters');
  if (!existsSync(dir)) return;
  const SEASON = 2026;
  const schoolRows = await prisma.school.findMany({ select: { id: true, name: true } });
  const byName = new Map<string, string | null>();
  for (const r of schoolRows) byName.set(r.name.toLowerCase(), byName.has(r.name.toLowerCase()) ? null : r.id);
  const existing = await prisma.player.findMany({ where: { NOT: { id: { startsWith: 'r_' } } }, select: { id: true, schoolId: true, firstName: true, lastName: true, stats: { select: { season: true } } } });
  const known = new Map(existing.map((p) => [`${p.schoolId}|${p.lastName.toLowerCase()}|${p.firstName[0]?.toLowerCase()}`, p]));
  const playerRows: any[] = []; const statRows: any[] = []; const fills: { id: string; data: any }[] = []; let teams = 0, unmatched = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    for (const t of JSON.parse(readFileSync(join(dir, f), 'utf8')) as { s: string; n: string; p: any[] }[]) {
      const schoolId = idBySlug.get(t.s) ?? byName.get(t.n.toLowerCase()) ?? null;
      if (!schoolId) { unmatched++; continue; }
      teams++;
      for (const [first, last, grade, jersey, heightIn, weightLb, position, st] of t.p) {
        if (!last) continue;
        const key = `${schoolId}|${String(last).toLowerCase()}|${String(first)[0]?.toLowerCase()}`;
        const match = known.get(key);
        const id = match ? match.id : 'r_' + createHash('sha1').update(`${t.s}|${last}|${first}|${jersey}`).digest('hex').slice(0, 22);
        if (match) {
          fills.push({ id, data: { jersey: jersey || undefined, heightIn: heightIn || undefined, weightLb: weightLb || undefined } });
        } else {
          playerRows.push({ id, firstName: String(first), lastName: String(last), schoolId, schoolName: t.n, position: position || null,
            classYear: grade ? 2039 - Number(grade) : null, jersey: jersey || null, heightIn: heightIn || null, weightLb: weightLb || null });
        }
        if (Array.isArray(st) && !(match && match.stats.some((x) => x.season === SEASON))) {
          const [games, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints] = st;
          statRows.push({ playerId: id, season: SEASON, games, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints });
        }
      }
    }
  }
  const ids = new Set<string>(); const uniqPlayers = playerRows.filter((p) => !ids.has(p.id) && ids.add(p.id));
  const sids = new Set<string>(); const uniqStats = statRows.filter((s) => !sids.has(s.playerId) && sids.add(s.playerId));
  for (let i = 0; i < uniqPlayers.length; i += 1000) await prisma.player.createMany({ data: uniqPlayers.slice(i, i + 1000), skipDuplicates: true });
  for (const f of fills) await prisma.player.update({ where: { id: f.id }, data: f.data });
  await prisma.playerSeasonStat.deleteMany({ where: { season: SEASON, playerId: { startsWith: 'r_' } } });
  for (let i = 0; i < uniqStats.length; i += 1000) await prisma.playerSeasonStat.createMany({ data: uniqStats.slice(i, i + 1000), skipDuplicates: true });
  console.log(`rosters: ${teams} teams, ${uniqPlayers.length} players, ${uniqStats.length} stat lines, ${unmatched} unmatched teams`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
