/* Seeds the database from the Dec 1, 2026 snapshot in /data.
   Safe to re-run: every write is an upsert. */
import { PrismaClient, Association, GameStatus, RatingService } from '@prisma/client';
import schools from '../data/schools.json';
import games from '../data/games.json';
import players from '../data/players.json';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { finalAlert, notifyFollowers, scheduledAlert } from '../src/lib/notify';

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

  await seedGames(idBySlug);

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
  await seedBoxScores(idBySlug);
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

function readParts(dir: string): any[] {
  const d = join(__dirname, '../data', dir);
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((x) => x.endsWith('.json')).sort().flatMap((f) => JSON.parse(readFileSync(join(d, f), 'utf8')));
}
const sha = (s: string) => createHash('sha1').update(s).digest('hex');
/** "2026-08-21T19:00" Eastern wall-clock → Date (EDT before Nov 1, EST after; good enough for a football season). */
function etDate(local: string) {
  const d = new Date(local + 'Z');
  const edt = d.getUTCMonth() < 10 || (d.getUTCMonth() === 10 && d.getUTCDate() < 2) ? (d.getUTCMonth() >= 2) : false;
  return new Date(d.getTime() + (edt ? 4 : 5) * 3600_000);
}
const etDay = (d: Date) => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 10);

/* Every game of the season (data/season/games-*.json, from team schedules) plus hand-curated playoff
   info in data/games.json (round names, stream links, small-school brackets). Game ids are stable
   ("m_" + MaxPreps contest id) so game pages, box scores and links survive re-seeding.
   Followers get notified about games that went final or were newly scheduled since the last seed. */
async function seedGames(idBySlug: Map<string, string>) {
  const season = readParts('season').filter((x: any) => x.kind === 'game');
  type Row = { id: string; season: number; date: Date; homeId: string; awayId: string; homeScore: number | null; awayScore: number | null;
    status: GameStatus; round: string | null; overtime: boolean; venue: string | null; streamUrl: string | null; source: string;
    quarter?: number | null; liveUpdatedAt?: Date | null };
  const rows: Row[] = [];
  // Opponents we don't have yet (out-of-state, unranked) become minimal school rows.
  const missing = new Map<string, any>();
  for (const g of season) for (const t of [g.h, g.a]) if (t?.s && t?.n && !idBySlug.has(t.s) && !missing.has(t.s)) missing.set(t.s, t);
  if (missing.size) {
    await prisma.school.createMany({ data: [...missing.values()].map((t) => ({ slug: t.s, name: t.n, city: t.c || '', state: t.st || 'FL', association: 'INDEPENDENT' as Association })), skipDuplicates: true });
    for (const r of await prisma.school.findMany({ where: { slug: { in: [...missing.keys()] } }, select: { id: true, slug: true } })) idBySlug.set(r.slug, r.id);
  }
  // Curated games (playoff round names, stream links) keyed by day + the two schools.
  const curated = new Map<string, any>(); const usedCurated = new Set<any>();
  for (const g of games as any[]) { const k = [etDay(new Date(g.date)), [g.home, g.away].sort().join('|')].join('|'); curated.set(k, g); }
  for (const g of season) {
    const homeId = idBySlug.get(g.h?.s), awayId = idBySlug.get(g.a?.s);
    if (!homeId || !awayId || !/^\d{4}-\d\d-\d\dT/.test(String(g.d))) continue;
    const date = etDate(g.d);
    if (date < new Date('2026-07-01T00:00:00Z') || date > new Date('2027-02-01T00:00:00Z')) continue;
    const cur = curated.get([etDay(date), [g.h.s, g.a.s].sort().join('|')].join('|'));
    if (cur) usedCurated.add(cur);
    const final = g.hs != null && g.as != null;
    rows.push({ id: g.id, season: 2026, date, homeId, awayId, homeScore: final ? g.hs : null, awayScore: final ? g.as : null,
      status: final ? 'FINAL' : 'SCHEDULED', round: cur?.round ?? g.r ?? 'Regular season', overtime: false, venue: null,
      streamUrl: cur?.streamUrl ?? null, source: 'seed' });
  }
  for (const g of games as any[]) {
    if (usedCurated.has(g)) continue;
    const homeId = idBySlug.get(g.home), awayId = idBySlug.get(g.away);
    if (!homeId || !awayId) continue;
    rows.push({ id: 'c_' + sha(`${g.home}|${g.away}|${g.date}|${g.round}`).slice(0, 20), season: g.season, date: new Date(g.date), homeId, awayId,
      homeScore: g.homeScore, awayScore: g.awayScore, status: g.status as GameStatus, round: g.round, overtime: !!g.overtime,
      venue: g.venue ?? null, streamUrl: g.streamUrl ?? null, source: 'seed' });
  }
  // What the database had before, for stream links pasted in the admin and for notifications.
  const before = new Map((await prisma.game.findMany({ where: { source: 'seed' }, select: { id: true, status: true, streamUrl: true, homeScore: true, awayScore: true, quarter: true, overtime: true, liveUpdatedAt: true } })).map((x) => [x.id, x]));
  for (const r of rows) {
    const b = before.get(r.id);
    if (!r.streamUrl && b?.streamUrl) r.streamUrl = b.streamUrl;
    // Keep sideline (live) scoring: it is newer than the weekly snapshot unless MaxPreps already has the final.
    if (b?.liveUpdatedAt) {
      r.liveUpdatedAt = b.liveUpdatedAt;
      if (r.status !== 'FINAL') Object.assign(r, { status: b.status, homeScore: b.homeScore, awayScore: b.awayScore, quarter: b.quarter, overtime: b.overtime });
    }
  }
  // One row per matchup per day (MaxPreps sometimes lists a game twice); keep the one with a score.
  rows.sort((a, b) => (a.status === 'FINAL' ? 0 : 1) - (b.status === 'FINAL' ? 0 : 1));
  const dayKey = new Set<string>();
  const ids = new Set<string>(); const uniq = rows.filter((r) => {
    const k = `${etDay(r.date)}|${[r.homeId, r.awayId].sort().join('|')}`;
    if (ids.has(r.id) || dayKey.has(k)) return false;
    ids.add(r.id); dayKey.add(k); return true;
  });
  await prisma.game.deleteMany({ where: { source: 'seed' } });
  for (let i = 0; i < uniq.length; i += 1000) await prisma.game.createMany({ data: uniq.slice(i, i + 1000) });
  console.log(`games: ${uniq.length} (${season.length} from schedules, ${missing.size} new opponent schools)`);

  // Notifications: only when the previous seed used the same stable ids (skip on the first run).
  if (![...before.keys()].some((id) => ids.has(id))) return;
  const now = Date.now(); let sent = 0;
  const named = await prisma.game.findMany({ where: { id: { in: uniq.map((r) => r.id) } }, include: { home: true, away: true } });
  for (const g of named) {
    const b = before.get(g.id);
    if (g.status === 'FINAL' && (!b || b.status !== 'FINAL') && now - g.date.getTime() < 10 * 86400_000) sent += await notifyFollowers(prisma, [g.homeId, g.awayId], finalAlert(g));
    else if (g.status === 'SCHEDULED' && !b && g.date.getTime() > now) sent += await notifyFollowers(prisma, [g.homeId, g.awayId], scheduledAlert(g));
  }
  console.log(`notifications sent to ${sent} followers`);
}

/* Per-game player stats (data/season/box-*.json): { kind: "box", g: gameId, s: teamSlug,
   p: [[last, firstInitial, jersey, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints, tfl]] }.
   Players resolve to the same ids the roster loader uses. */
async function seedBoxScores(idBySlug: Map<string, string>) {
  const box = readParts('season').filter((x: any) => x.kind === 'box');
  if (!box.length) return;
  const players = await prisma.player.findMany({ select: { id: true, schoolId: true, firstName: true, lastName: true } });
  const all = new Set(players.map((p) => p.id));
  const byKey = new Map(players.filter((p) => !p.id.startsWith('r_')).map((p) => [`${p.schoolId}|${p.lastName.toLowerCase()}|${p.firstName[0]?.toLowerCase()}`, p.id]));
  const gameIds = new Set((await prisma.game.findMany({ where: { id: { startsWith: 'm_' } }, select: { id: true } })).map((g) => g.id));
  const rows: any[] = []; const seen = new Set<string>(); let skipped = 0;
  for (const b of box) {
    const schoolId = idBySlug.get(b.s);
    if (!schoolId || !gameIds.has(b.g)) { skipped += b.p.length; continue; }
    for (const [last, init, jersey, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints, tfl] of b.p) {
      const id = byKey.get(`${schoolId}|${String(last).toLowerCase()}|${String(init).toLowerCase()}`) ?? 'r_' + sha(`${b.s}|${last}|${init}|${jersey}`).slice(0, 22);
      if (!all.has(id) || seen.has(id + b.g)) { skipped++; continue; }
      seen.add(id + b.g);
      rows.push({ playerId: id, gameId: b.g, schoolId, passComp, passAtt, passYds, passTd, passInt, rushAtt, rushYds, rushTd, rec, recYds, recTd, tackles, sacks, ints, tfl });
    }
  }
  await prisma.playerGameStat.deleteMany({});
  for (let i = 0; i < rows.length; i += 1000) await prisma.playerGameStat.createMany({ data: rows.slice(i, i + 1000), skipDuplicates: true });
  console.log(`box scores: ${rows.length} player-game lines (${skipped} unmatched)`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
