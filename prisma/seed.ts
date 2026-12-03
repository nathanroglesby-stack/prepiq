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
  // Coach-entered box scores live on games the seed rebuilds; save them and put them back at the end.
  const coachStats = await prisma.playerGameStat.findMany({ where: { source: 'coach' } });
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
  await seedSoccer();
  await seedBasketball();
  if (coachStats.length) {
    const games = new Set((await prisma.game.findMany({ where: { id: { in: [...new Set(coachStats.map((x) => x.gameId))] } }, select: { id: true } })).map((x) => x.id));
    const keep = coachStats.filter((x) => games.has(x.gameId)).map(({ id, ...rest }) => rest);
    await prisma.playerGameStat.deleteMany({ where: { source: 'coach' } });
    if (keep.length) await prisma.playerGameStat.createMany({ data: keep, skipDuplicates: true });
    console.log(`coach box scores kept: ${keep.length}`);
  }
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
  const before = new Map((await prisma.game.findMany({ where: { source: 'seed' }, select: { id: true, status: true, streamUrl: true, ticketUrl: true, homeScore: true, awayScore: true, quarter: true, overtime: true, liveUpdatedAt: true } })).map((x) => [x.id, x]));
  for (const r of rows) {
    const b = before.get(r.id);
    if (!r.streamUrl && b?.streamUrl) r.streamUrl = b.streamUrl;
    if (b?.ticketUrl) (r as any).ticketUrl = b.ticketUrl;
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
  await prisma.playerGameStat.deleteMany({ where: { source: 'seed' } });
  for (let i = 0; i < rows.length; i += 1000) await prisma.playerGameStat.createMany({ data: rows.slice(i, i + 1000), skipDuplicates: true });
  console.log(`box scores: ${rows.length} player-game lines (${skipped} unmatched)`);
}

/* Boys and girls soccer (data/soccer/part-*.json, from MaxPreps team schedules, rosters and season stats).
   Items: {kind:'team'|'opp'|'roster'|'game', sp:'boys-soccer'|'girls-soccer', u: MaxPreps team path, ...}.
   Each program is its own School row (sport set), so follows, alerts and coach scorekeeping are per program.
   Roster rows keep only the first initial (privacy). PrepIQ rank = goal margin (capped at 5) adjusted for schedule. */
async function seedSoccer() {
  const items = readParts('soccer');
  if (!items.length) return;
  const SEASON = 2026;
  // Slugs: "<school-mascot>-boys-soccer", with the city added when two Florida schools share a name.
  const segs = (u: string) => u.split('/').filter(Boolean);
  const base = (u: string) => { const x = segs(u); return x[0] === 'fl' ? x[2] : `${x[2]}-${x[0]}`; };
  const count = new Map<string, Set<string>>();
  for (const it of items) if (it.kind === 'team' || it.kind === 'opp') { const k = `${it.sp}|${base(it.u)}`; count.set(k, (count.get(k) ?? new Set()).add(it.u)); }
  const slugOf = (sp: string, u: string) => { const b = base(u); return (count.get(`${sp}|${b}`)?.size ?? 1) > 1 ? `${b}-${segs(u)[1]}-${sp}` : `${b}-${sp}`; };
  // County from the football school in the same city.
  const countyByCity = new Map<string, string>();
  for (const r of await prisma.school.findMany({ where: { sport: 'football', county: { not: null } }, select: { city: true, county: true } })) countyByCity.set(r.city.toLowerCase(), r.county!);
  const district = (lg: string | null) => { if (!lg) return null; const m = lg.match(/(\d)A\b.*?\bD(?:istrict)?\s*D?(\d+)/i); return m ? `${m[1]}A District ${m[2]}` : lg; };
  const assoc = (a: string | null): Association => (/High School Athletic/i.test(a ?? '') ? 'FHSAA' : /Sunshine State/i.test(a ?? '') ? 'SSAA' : 'INDEPENDENT');
  const idOf = new Map<string, string>(); // `${sp}|${u}` -> school id
  const teams = items.filter((x) => x.kind === 'team');
  for (const t of teams) {
    const slug = slugOf(t.sp, t.u);
    const data = { sport: t.sp, name: t.n ?? slug, city: t.c || '', county: countyByCity.get((t.c || '').toLowerCase()) ?? null, mascot: t.m ?? null,
      colorHex: t.col ? `#${t.col}` : null, association: assoc(t.assoc), classification: t.cls ?? null, district: district(t.lg) };
    const row = await prisma.school.upsert({ where: { slug }, update: data, create: { slug, ...data } });
    idOf.set(`${t.sp}|${t.u}`, row.id);
  }
  const opps = items.filter((x) => x.kind === 'opp');
  if (opps.length) {
    await prisma.school.createMany({ data: opps.map((o) => ({ slug: slugOf(o.sp, o.u), sport: o.sp, name: o.n || 'Opponent', city: o.c || '', state: o.st || 'FL', association: 'INDEPENDENT' as Association })), skipDuplicates: true });
    const rows = await prisma.school.findMany({ where: { slug: { in: opps.map((o) => slugOf(o.sp, o.u)) } }, select: { id: true, slug: true } });
    const bySlug = new Map(rows.map((r) => [r.slug, r.id]));
    for (const o of opps) { const id = bySlug.get(slugOf(o.sp, o.u)); if (id) idOf.set(`${o.sp}|${o.u}`, id); }
  }
  // Games (stable ids "s_" + MaxPreps contest id); keep stream links and live sideline scoring.
  type Row = { id: string; sport: string; season: number; date: Date; homeId: string; awayId: string; homeScore: number | null; awayScore: number | null;
    status: GameStatus; round: string; overtime: boolean; streamUrl: string | null; source: string; quarter?: number | null; liveUpdatedAt?: Date | null };
  const rows: Row[] = []; const ids = new Set<string>(); const dayKey = new Set<string>();
  for (const g of items.filter((x) => x.kind === 'game')) {
    const homeId = idOf.get(`${g.sp}|${g.h}`), awayId = idOf.get(`${g.sp}|${g.a}`);
    if (!homeId || !awayId || homeId === awayId || ids.has(g.id)) continue;
    const date = etDate(g.d);
    const k = `${etDay(date)}|${[homeId, awayId].sort().join('|')}`;
    if (dayKey.has(k)) continue;
    ids.add(g.id); dayKey.add(k);
    const fin = g.hs != null && g.as != null;
    rows.push({ id: g.id, sport: g.sp, season: SEASON, date, homeId, awayId, homeScore: fin ? g.hs : null, awayScore: fin ? g.as : null,
      status: fin ? 'FINAL' : 'SCHEDULED', round: 'Regular season', overtime: false, streamUrl: null, source: 'seed-soccer' });
  }
  // Playoff rounds (data/soccer-rounds.json): [gameId, round] or [sport, 'YYYY-MM-DD', homeName, awayName, round],
  // round like "7A Regional Quarterfinal" or "4A District 9 Semifinal". Filled from FHSAA brackets when they post.
  const roundsFile = join(__dirname, '../data/soccer-rounds.json');
  if (existsSync(roundsFile)) {
    const rounds = JSON.parse(readFileSync(roundsFile, 'utf8')) as string[][];
    const names = new Map((await prisma.school.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.homeId, r.awayId]))] } }, select: { id: true, name: true } })).map((x) => [x.id, x.name.toLowerCase()]));
    const byId = new Map(rows.map((r) => [r.id, r]));
    let tagged = 0;
    for (const x of rounds) {
      if (x.length === 2) { const r = byId.get(x[0]); if (r) { r.round = x[1]; tagged++; } continue; }
      const [sp, day, home, away, round] = x;
      const hit = rows.filter((r) => r.sport === sp && etDay(r.date) === day && [home, away].every((n) => [names.get(r.homeId), names.get(r.awayId)].some((m) => m && (m.includes(n.toLowerCase()) || n.toLowerCase().includes(m)))));
      if (hit.length === 1) { hit[0].round = round; tagged++; }
    }
    console.log(`soccer playoff rounds tagged: ${tagged} of ${rounds.length}`);
  }
  const before = new Map((await prisma.game.findMany({ where: { source: 'seed-soccer' }, select: { id: true, status: true, streamUrl: true, ticketUrl: true, homeScore: true, awayScore: true, quarter: true, overtime: true, liveUpdatedAt: true } })).map((x) => [x.id, x]));
  for (const r of rows) {
    const b = before.get(r.id);
    if (b?.streamUrl) r.streamUrl = b.streamUrl;
    if (b?.ticketUrl) (r as any).ticketUrl = b.ticketUrl;
    if (b?.liveUpdatedAt) {
      r.liveUpdatedAt = b.liveUpdatedAt;
      if (r.status !== 'FINAL') Object.assign(r, { status: b.status, homeScore: b.homeScore, awayScore: b.awayScore, quarter: b.quarter, overtime: b.overtime });
    }
  }
  await prisma.game.deleteMany({ where: { source: 'seed-soccer' } });
  for (let i = 0; i < rows.length; i += 1000) await prisma.game.createMany({ data: rows.slice(i, i + 1000) });
  console.log(`soccer: ${teams.length} teams, ${opps.length} out-of-state opponents, ${rows.length} matches`);

  // Records and PrepIQ rating (simple rating system on capped goal margin).
  const finals = rows.filter((r) => r.status === 'FINAL' && r.homeScore != null);
  const rec = new Map<string, { w: number; l: number; t: number; games: [string, number][] }>();
  const R = (id: string) => rec.get(id) ?? (rec.set(id, { w: 0, l: 0, t: 0, games: [] }), rec.get(id)!);
  for (const g of finals) {
    const m = Math.max(-5, Math.min(5, g.homeScore! - g.awayScore!));
    const h = R(g.homeId), a = R(g.awayId);
    h.games.push([g.awayId, m]); a.games.push([g.homeId, -m]);
    if (m > 0) { h.w++; a.l++; } else if (m < 0) { a.w++; h.l++; } else { h.t++; a.t++; }
  }
  let rating = new Map<string, number>([...rec.keys()].map((k) => [k, 0]));
  for (let it = 0; it < 40; it++) {
    const next = new Map<string, number>();
    for (const [id, r] of rec) next.set(id, r.games.reduce((s, [opp, m]) => s + m + (rating.get(opp) ?? 0), 0) / r.games.length);
    const mean = [...next.values()].reduce((a, b) => a + b, 0) / Math.max(1, next.size);
    rating = new Map([...next].map(([k, v]) => [k, v - mean]));
  }
  const teamByid = new Map(teams.map((t) => [idOf.get(`${t.sp}|${t.u}`)!, t]));
  for (const sp of ['boys-soccer', 'girls-soccer']) {
    const ranked = [...teamByid.entries()].filter(([id, t]) => t.sp === sp && (rec.get(id)?.games.length ?? 0) >= 2)
      .sort((a, b) => (rating.get(b[0]) ?? 0) - (rating.get(a[0]) ?? 0));
    const rankOf = new Map(ranked.map(([id], i) => [id, i + 1]));
    for (const [id, t] of teamByid) {
      if (t.sp !== sp) continue;
      const r = rec.get(id);
      const v = { wins: r?.w ?? 0, losses: r?.l ?? 0, ties: r?.t ?? 0, districtRecord: t.drec ?? null, districtFinish: t.dfin ?? null,
        stateRank: rankOf.get(id) ?? null, rating: rating.has(id) ? Math.round(rating.get(id)! * 100) / 100 : null, topPasser: null as string | null, topRusher: null, source: 'maxpreps-soccer' };
      await prisma.teamSeason.upsert({ where: { schoolId_season: { schoolId: id, season: SEASON } }, update: v, create: { schoolId: id, season: SEASON, ...v } });
    }
  }

  // Rosters + season stats. Stats: [gp, goals, assists, points, shots, sog, goalsAgainst, saves, shutouts].
  const players: any[] = []; const stats: any[] = []; const pids = new Set<string>(); const top = new Map<string, [string, number]>(); const keeper = new Map<string, [string, number]>();
  for (const r of items.filter((x) => x.kind === 'roster')) {
    const schoolId = idOf.get(`${r.sp}|${r.u}`); if (!schoolId) continue;
    for (const [init, last, grade, jersey, pos, st] of r.p) {
      const id = 's_' + sha(`${r.sp}|${r.u}|${last}|${init}|${jersey}`).slice(0, 22);
      if (pids.has(id)) continue; pids.add(id);
      players.push({ id, sport: r.sp, firstName: String(init || '?'), lastName: String(last), schoolId, schoolName: null, position: pos || null,
        classYear: grade && grade >= 6 && grade <= 12 ? 2039 - Number(grade) : null, jersey: jersey || null });
      if (Array.isArray(st)) {
        const [games, goals, assists, points, shots, sog, goalsAgainst, saves, shutouts] = st;
        // Skip obviously mis-keyed stat lines (more than 5 goals or assists per game played).
        if (goals > Math.max(games, 1) * 5 || assists > Math.max(games, 1) * 5) continue;
        stats.push({ playerId: id, season: SEASON, games, goals, assists, points: points || goals * 2 + assists, shots, sog, goalsAgainst, saves, shutouts });
        const cls = grade ? ({ 9: 'Fr', 10: 'So', 11: 'Jr', 12: 'Sr' } as Record<number, string>)[grade] ?? '' : '';
        if (goals > (top.get(schoolId)?.[1] ?? 0)) top.set(schoolId, [`${init}. ${last}|${cls}|${goals}`, goals]);
        if (saves > (keeper.get(schoolId)?.[1] ?? 0)) keeper.set(schoolId, [`${init}. ${last}|${cls}|${saves}`, saves]);
      }
    }
  }
  for (let i = 0; i < players.length; i += 1000) await prisma.player.createMany({ data: players.slice(i, i + 1000), skipDuplicates: true });
  await prisma.playerSeasonStat.deleteMany({ where: { season: SEASON, playerId: { startsWith: 's_' } } });
  for (let i = 0; i < stats.length; i += 1000) await prisma.playerSeasonStat.createMany({ data: stats.slice(i, i + 1000), skipDuplicates: true });
  for (const [schoolId, [s]] of top) await prisma.teamSeason.update({ where: { schoolId_season: { schoolId, season: SEASON } }, data: { topPasser: s } }).catch(() => {});
  for (const [schoolId, [s]] of keeper) await prisma.teamSeason.update({ where: { schoolId_season: { schoolId, season: SEASON } }, data: { topRusher: s } }).catch(() => {});
  for (const sp of ['boys-soccer', 'girls-soccer']) await prisma.player.updateMany({ where: { id: { startsWith: 's_' }, school: { sport: sp } }, data: { sport: sp } });
  await seedSoccerRecruits();
  console.log(`soccer rosters: ${players.length} players, ${stats.length} stat lines`);

  // Alerts: new finals / newly scheduled matches since the last seed (skip on the first soccer seed).
  if (![...before.keys()].some((id) => ids.has(id))) return;
  const now = Date.now(); let sent = 0;
  const changed = rows.filter((r) => { const b = before.get(r.id);
    return (r.status === 'FINAL' && b?.status !== 'FINAL' && !b?.liveUpdatedAt && now - r.date.getTime() < 4 * 86400_000) || (r.status === 'SCHEDULED' && !b && r.date.getTime() > now); });
  const named = await prisma.game.findMany({ where: { id: { in: changed.map((r) => r.id) } }, include: { home: true, away: true } });
  for (const g of named) sent += await notifyFollowers(prisma, [g.homeId, g.awayId], g.status === 'FINAL' ? finalAlert(g) : scheduledAlert(g));
  console.log(`soccer notifications sent to ${sent} followers`);
}

/* Boys and girls basketball (data/basketball/part-*.json, from MaxPreps team schedules, rosters and season stats).
   Items: {kind:'team'|'opp'|'roster'|'game', sp:'boys-basketball'|'girls-basketball', u: MaxPreps team path, ...}.
   Roster rows: [firstInitial, last, grade, jersey, positions, heightIn, weight, stats|0] with
   stats = [gp, points, rebounds, assists, steals, blocks, threes]. Only first initials are stored (privacy).
   PrepIQ rank = point margin (capped at 20) adjusted for schedule. Playoff rounds: data/basketball-rounds.json
   ([gameId, round] or [sport, 'YYYY-MM-DD', homeName, awayName, round]). */
async function seedBasketball() {
  const items = readParts('basketball');
  if (!items.length) return;
  const SEASON = 2026; const SPORTS = ['boys-basketball', 'girls-basketball'];
  const segs = (u: string) => u.split('/').filter(Boolean);
  const base = (u: string) => { const x = segs(u); return x[0] === 'fl' ? x[2] : `${x[2]}-${x[0]}`; };
  const count = new Map<string, Set<string>>();
  for (const it of items) if (it.kind === 'team' || it.kind === 'opp') { const k = `${it.sp}|${base(it.u)}`; count.set(k, (count.get(k) ?? new Set()).add(it.u)); }
  const slugOf = (sp: string, u: string) => { const b = base(u); return (count.get(`${sp}|${b}`)?.size ?? 1) > 1 ? `${b}-${segs(u)[1]}-${sp}` : `${b}-${sp}`; };
  const countyByCity = new Map<string, string>();
  for (const r of await prisma.school.findMany({ where: { sport: 'football', county: { not: null } }, select: { city: true, county: true } })) countyByCity.set(r.city.toLowerCase(), r.county!);
  const district = (lg: string | null) => { if (!lg) return null; const m = lg.match(/(\d)A\b.*?\bD(?:istrict)?\s*D?(\d+)/i); return m ? `${m[1]}A District ${m[2]}` : lg; };
  const assoc = (a: string | null): Association => (/High School Athletic/i.test(a ?? '') ? 'FHSAA' : /Sunshine State/i.test(a ?? '') ? 'SSAA' : 'INDEPENDENT');
  const idOf = new Map<string, string>();
  const teams = items.filter((x) => x.kind === 'team');
  for (const t of teams) {
    const slug = slugOf(t.sp, t.u);
    const data = { sport: t.sp, name: t.n ?? slug, city: t.c || '', county: countyByCity.get((t.c || '').toLowerCase()) ?? null, mascot: t.m ?? null,
      colorHex: t.col ? `#${t.col}` : null, association: assoc(t.assoc), classification: t.cls ?? null, district: district(t.lg) };
    const row = await prisma.school.upsert({ where: { slug }, update: data, create: { slug, ...data } });
    idOf.set(`${t.sp}|${t.u}`, row.id);
  }
  const opps = items.filter((x) => x.kind === 'opp' && !idOf.has(`${x.sp}|${x.u}`));
  if (opps.length) {
    await prisma.school.createMany({ data: opps.map((o) => ({ slug: slugOf(o.sp, o.u), sport: o.sp, name: o.n || 'Opponent', city: o.c || '', state: o.st || 'FL', association: 'INDEPENDENT' as Association })), skipDuplicates: true });
    const rows = await prisma.school.findMany({ where: { slug: { in: opps.map((o) => slugOf(o.sp, o.u)) } }, select: { id: true, slug: true } });
    const bySlug = new Map(rows.map((r) => [r.slug, r.id]));
    for (const o of opps) { const id = bySlug.get(slugOf(o.sp, o.u)); if (id) idOf.set(`${o.sp}|${o.u}`, id); }
  }
  type Row = { id: string; sport: string; season: number; date: Date; homeId: string; awayId: string; homeScore: number | null; awayScore: number | null;
    status: GameStatus; round: string; overtime: boolean; streamUrl: string | null; source: string; quarter?: number | null; liveUpdatedAt?: Date | null };
  const rows: Row[] = []; const ids = new Set<string>(); const dayKey = new Set<string>();
  for (const g of items.filter((x) => x.kind === 'game')) {
    const homeId = idOf.get(`${g.sp}|${g.h}`), awayId = idOf.get(`${g.sp}|${g.a}`);
    if (!homeId || !awayId || homeId === awayId || ids.has(g.id)) continue;
    const date = etDate(g.d);
    const k = `${etDay(date)}|${[homeId, awayId].sort().join('|')}`;
    if (dayKey.has(k)) continue;
    ids.add(g.id); dayKey.add(k);
    const fin = g.hs != null && g.as != null;
    rows.push({ id: g.id, sport: g.sp, season: SEASON, date, homeId, awayId, homeScore: fin ? g.hs : null, awayScore: fin ? g.as : null,
      status: fin ? 'FINAL' : 'SCHEDULED', round: 'Regular season', overtime: false, streamUrl: null, source: 'seed-basketball' });
  }
  const roundsFile = join(__dirname, '../data/basketball-rounds.json');
  if (existsSync(roundsFile)) {
    const rounds = JSON.parse(readFileSync(roundsFile, 'utf8')) as string[][];
    const names = new Map((await prisma.school.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.homeId, r.awayId]))] } }, select: { id: true, name: true } })).map((x) => [x.id, x.name.toLowerCase()]));
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const x of rounds) {
      if (x.length === 2) { const r = byId.get(x[0]); if (r) r.round = x[1]; continue; }
      const [sp, day, home, away, round] = x;
      const hit = rows.filter((r) => r.sport === sp && etDay(r.date) === day && [home, away].every((n) => [names.get(r.homeId), names.get(r.awayId)].some((m) => m && (m.includes(n.toLowerCase()) || n.toLowerCase().includes(m)))));
      if (hit.length === 1) hit[0].round = round;
    }
  }
  const before = new Map((await prisma.game.findMany({ where: { source: 'seed-basketball' }, select: { id: true, status: true, streamUrl: true, ticketUrl: true, homeScore: true, awayScore: true, quarter: true, overtime: true, liveUpdatedAt: true } })).map((x) => [x.id, x]));
  for (const r of rows) {
    const b = before.get(r.id);
    if (b?.streamUrl) r.streamUrl = b.streamUrl;
    if (b?.ticketUrl) (r as any).ticketUrl = b.ticketUrl;
    if (b?.liveUpdatedAt) {
      r.liveUpdatedAt = b.liveUpdatedAt;
      if (r.status !== 'FINAL') Object.assign(r, { status: b.status, homeScore: b.homeScore, awayScore: b.awayScore, quarter: b.quarter, overtime: b.overtime });
    }
  }
  await prisma.game.deleteMany({ where: { source: 'seed-basketball' } });
  for (let i = 0; i < rows.length; i += 1000) await prisma.game.createMany({ data: rows.slice(i, i + 1000) });
  console.log(`basketball: ${teams.length} teams, ${opps.length} out-of-state opponents, ${rows.length} games`);

  // Records and PrepIQ rating.
  const finals = rows.filter((r) => r.status === 'FINAL' && r.homeScore != null);
  const rec = new Map<string, { w: number; l: number; t: number; games: [string, number][] }>();
  const R = (id: string) => rec.get(id) ?? (rec.set(id, { w: 0, l: 0, t: 0, games: [] }), rec.get(id)!);
  for (const g of finals) {
    const m = Math.max(-20, Math.min(20, g.homeScore! - g.awayScore!));
    const h = R(g.homeId), a = R(g.awayId);
    h.games.push([g.awayId, m]); a.games.push([g.homeId, -m]);
    if (m > 0) { h.w++; a.l++; } else if (m < 0) { a.w++; h.l++; } else { h.t++; a.t++; }
  }
  let rating = new Map<string, number>([...rec.keys()].map((k) => [k, 0]));
  for (let it = 0; it < 40; it++) {
    const next = new Map<string, number>();
    for (const [id, r] of rec) next.set(id, r.games.reduce((s, [opp, m]) => s + m + (rating.get(opp) ?? 0), 0) / r.games.length);
    const mean = [...next.values()].reduce((a, b) => a + b, 0) / Math.max(1, next.size);
    rating = new Map([...next].map(([k, v]) => [k, v - mean]));
  }
  const teamById = new Map(teams.map((t) => [idOf.get(`${t.sp}|${t.u}`)!, t]));
  const place = (x: any) => { const n = parseInt(String(x ?? '')); return n > 0 && n < 50 ? `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}` : null; };
  for (const sp of SPORTS) {
    const ranked = [...teamById.entries()].filter(([id, t]) => t.sp === sp && (rec.get(id)?.games.length ?? 0) >= 2)
      .sort((a, b) => (rating.get(b[0]) ?? 0) - (rating.get(a[0]) ?? 0));
    const rankOf = new Map(ranked.map(([id], i) => [id, i + 1]));
    for (const [id, t] of teamById) {
      if (t.sp !== sp) continue;
      const r = rec.get(id);
      const v = { wins: r?.w ?? 0, losses: r?.l ?? 0, ties: r?.t ?? 0, districtRecord: t.drec && t.drec !== '0-0' ? t.drec : null, districtFinish: place(t.dfin),
        stateRank: rankOf.get(id) ?? null, rating: rating.has(id) ? Math.round(rating.get(id)! * 100) / 100 : null, topPasser: null as string | null, topRusher: null as string | null, source: 'maxpreps-basketball' };
      await prisma.teamSeason.upsert({ where: { schoolId_season: { schoolId: id, season: SEASON } }, update: v, create: { schoolId: id, season: SEASON, ...v } });
    }
  }

  // Rosters + season stats.
  const players: any[] = []; const stats: any[] = []; const pids = new Set<string>(); const top = new Map<string, [string, number]>(); const boards = new Map<string, [string, number]>();
  for (const r of items.filter((x) => x.kind === 'roster')) {
    const schoolId = idOf.get(`${r.sp}|${r.u}`); if (!schoolId) continue;
    for (const [init, last, grade, jersey, pos, heightIn, weight, st] of r.p) {
      if (!last) continue;
      const id = 'b_' + sha(`${r.sp}|${r.u}|${last}|${init}|${jersey}`).slice(0, 22);
      if (pids.has(id)) continue; pids.add(id);
      players.push({ id, sport: r.sp, firstName: String(init || '?'), lastName: String(last), schoolId, schoolName: null, position: pos || null,
        classYear: grade && grade >= 6 && grade <= 12 ? 2039 - Number(grade) : null, jersey: jersey || null, heightIn: heightIn || null, weightLb: weight && weight >= 80 && weight <= 400 ? Number(weight) : null });
      if (Array.isArray(st)) {
        const [games, points, rebounds, assists, steals, blocks, threes] = st.map((x: any) => Math.round(Number(x) || 0));
        if (!games || points > games * 70) continue; // skip mis-keyed lines
        stats.push({ playerId: id, season: SEASON, games, points, rebounds, assists, steals, blocks, threes });
        const cls = grade ? ({ 9: 'Fr', 10: 'So', 11: 'Jr', 12: 'Sr' } as Record<number, string>)[grade] ?? '' : '';
        const ppg = points / games, rpg = rebounds / games;
        if (ppg > (top.get(schoolId)?.[1] ?? 0)) top.set(schoolId, [`${init}. ${last}|${cls}|${ppg.toFixed(1)}`, ppg]);
        if (rpg > (boards.get(schoolId)?.[1] ?? 0)) boards.set(schoolId, [`${init}. ${last}|${cls}|${rpg.toFixed(1)}`, rpg]);
      }
    }
  }
  for (let i = 0; i < players.length; i += 1000) await prisma.player.createMany({ data: players.slice(i, i + 1000), skipDuplicates: true });
  await prisma.playerSeasonStat.deleteMany({ where: { season: SEASON, playerId: { startsWith: 'b_' } } });
  for (let i = 0; i < stats.length; i += 1000) await prisma.playerSeasonStat.createMany({ data: stats.slice(i, i + 1000), skipDuplicates: true });
  for (const [schoolId, [s]] of top) await prisma.teamSeason.update({ where: { schoolId_season: { schoolId, season: SEASON } }, data: { topPasser: s } }).catch(() => {});
  for (const [schoolId, [s]] of boards) await prisma.teamSeason.update({ where: { schoolId_season: { schoolId, season: SEASON } }, data: { topRusher: s } }).catch(() => {});
  console.log(`basketball rosters: ${players.length} players, ${stats.length} stat lines`);

  // Alerts: new finals / newly scheduled games since the last seed (skip on the first basketball seed).
  if (![...before.keys()].some((id) => ids.has(id))) return;
  const now = Date.now(); let sent = 0;
  const changed = rows.filter((r) => { const b = before.get(r.id);
    return (r.status === 'FINAL' && b?.status !== 'FINAL' && !b?.liveUpdatedAt && now - r.date.getTime() < 4 * 86400_000) || (r.status === 'SCHEDULED' && !b && r.date.getTime() > now); });
  const named = await prisma.game.findMany({ where: { id: { in: changed.map((r) => r.id) } }, include: { home: true, away: true } });
  for (const g of named) sent += await notifyFollowers(prisma, [g.homeId, g.awayId], g.status === 'FINAL' ? finalAlert(g) : scheduledAlert(g));
  console.log(`basketball notifications sent to ${sent} followers`);
}

/* Soccer recruits (data/soccer-recruits.json, from TopDrawerSoccer's public player search and profiles):
   [sport, gradYear, firstInitial, lastName, club, position, stars, commitment, highSchool].
   Matched to a PrepIQ roster player when the school + name (or, with no school listed, the name alone) is unique;
   otherwise kept as a recruit listed with their high school or club. Only first initials are stored. */
async function seedSoccerRecruits() {
  const file = join(__dirname, '../data/soccer-recruits.json');
  if (!existsSync(file)) return;
  const list = JSON.parse(readFileSync(file, 'utf8')) as [string, number, string, string, string, string, number, string, string][];
  const norm = (x: string) => x.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\b(high school|high|school|hs|the|academy|prep(aratory)?|senior|sr)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const schools = await prisma.school.findMany({ where: { sport: { in: ['boys-soccer', 'girls-soccer'] }, state: 'FL' }, select: { id: true, name: true, sport: true, city: true } });
  const roster = await prisma.player.findMany({ where: { id: { startsWith: 's_' } }, select: { id: true, schoolId: true, firstName: true, lastName: true, classYear: true, sport: true } });
  // Reset previous recruit data.
  await prisma.recruitRating.deleteMany({ where: { service: 'TOPDRAWER' } });
  await prisma.player.deleteMany({ where: { id: { startsWith: 't_' } } });
  await prisma.player.updateMany({ where: { id: { startsWith: 's_' }, commitment: { not: null } }, data: { commitment: null, commitStatus: null } });
  const rank = new Map<string, number>(); // state rank within sport + class: stars, then committed first
  const sorted = [...list].sort((a, b) => b[6] - a[6] || (b[7] ? 1 : 0) - (a[7] ? 1 : 0) || a[3].localeCompare(b[3]));
  const counter = new Map<string, number>();
  for (const r of sorted) { if (!r[6]) continue; const k = `${r[0]}|${r[1]}`; const n = (counter.get(k) ?? 0) + 1; counter.set(k, n); rank.set(r.join('|'), n); }
  let linked = 0, created = 0;
  for (const r of list) {
    const [sp, y, init, last, club, pos, stars, commit, hs] = r;
    if (!stars && !commit) continue; // unrated and uncommitted: not a recruit listing
    const hsIds = hs ? schools.filter((x) => x.sport === sp && (norm(x.name) === norm(hs) || (norm(hs).length > 4 && norm(x.name).length > 4 && (norm(x.name).includes(norm(hs)) || norm(hs).includes(norm(x.name)))))).map((x) => x.id) : [];
    const cands = roster.filter((p) => p.sport === sp && p.lastName.toLowerCase() === last.toLowerCase() && p.firstName[0]?.toLowerCase() === init.toLowerCase() && (!p.classYear || p.classYear === y));
    const inHs = cands.filter((p) => p.schoolId && hsIds.includes(p.schoolId));
    const match = inHs.length === 1 ? inHs[0] : !hs && cands.length === 1 ? cands[0] : null;
    const commitStatus = commit ? 'Committed' : 'Uncommitted';
    let playerId: string;
    if (match) {
      playerId = match.id; linked++;
      await prisma.player.update({ where: { id: match.id }, data: { commitment: commit || null, commitStatus, classYear: y } });
    } else {
      playerId = 't_' + sha(r.join('|')).slice(0, 22); created++;
      await prisma.player.create({ data: { id: playerId, sport: sp, firstName: init, lastName: last, classYear: y, position: pos || null,
        schoolId: hsIds.length === 1 ? hsIds[0] : null, schoolName: hs || club || null, commitment: commit || null, commitStatus } });
    }
    await prisma.recruitRating.upsert({ where: { playerId_service: { playerId, service: 'TOPDRAWER' } },
      update: { rating: stars, stars: stars || null, stateRank: rank.get(r.join('|')) ?? null }, create: { playerId, service: 'TOPDRAWER', rating: stars, stars: stars || null, stateRank: rank.get(r.join('|')) ?? null } });
  }
  console.log(`soccer recruits: ${list.length} (${linked} linked to rosters, ${created} added)`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
