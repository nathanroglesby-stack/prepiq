'use server';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { finalAlert, notifyFollowers, scheduledAlert } from '@/lib/notify';
import { isBasketball, isSoccer } from '@/lib/sport';

/** Coaches manage only their own school's team; admins can manage any team. */
async function manager(schoolId: string) {
  const s = await auth();
  if (!s?.user) throw new Error('Sign in first');
  const u = await prisma.user.findUnique({ where: { id: s.user.id } });
  if (!u || !(u.role === 'ADMIN' || (u.role === 'COACH' && u.schoolId === schoolId))) throw new Error('Not authorized for this team');
  const school = await prisma.school.findUniqueOrThrow({ where: { id: schoolId } });
  return { user: u, school };
}
const refresh = (slug: string, gameId?: string) => {
  revalidatePath('/coach'); revalidatePath(`/teams/${slug}`); revalidatePath('/'); revalidatePath('/football'); revalidatePath('/soccer/boys'); revalidatePath('/soccer/girls'); revalidatePath('/basketball/boys'); revalidatePath('/basketball/girls');
  if (gameId) revalidatePath(`/games/${gameId}`);
};
/** "2027-01-14" + "19:00" in Florida (Eastern) time. */
function etDate(day: string, time: string) {
  const noon = new Date(`${day}T12:00:00Z`);
  const off = noon.toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' }).match(/GMT([+-]\d+)/)?.[1] ?? '-5';
  const n = Math.abs(Number(off));
  return new Date(`${day}T${time || '19:00'}:00${Number(off) < 0 ? '-' : '+'}${String(n).padStart(2, '0')}:00`);
}

export async function addPlayer(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const firstName = String(form.get('firstName') ?? '').trim(), lastName = String(form.get('lastName') ?? '').trim();
  if (!firstName || !lastName) return;
  await prisma.player.create({ data: {
    id: 'c_' + randomUUID().replace(/-/g, '').slice(0, 22), sport: school.sport, schoolId, firstName, lastName,
    jersey: String(form.get('jersey') ?? '').trim() || null, position: String(form.get('position') ?? '').trim() || null,
    classYear: Number(form.get('classYear')) || null,
  } });
  refresh(school.slug);
}

export async function updatePlayer(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const id = String(form.get('playerId'));
  const p = await prisma.player.findUnique({ where: { id } });
  if (!p || p.schoolId !== schoolId) return;
  if (form.get('remove') === '1') {
    if (id.startsWith('c_')) await prisma.player.delete({ where: { id } });
  } else {
    await prisma.player.update({ where: { id }, data: { jersey: String(form.get('jersey') ?? '').trim() || null, position: String(form.get('position') ?? '').trim() || null, classYear: Number(form.get('classYear')) || null } });
  }
  refresh(school.slug);
}

export async function addGame(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const oppId = String(form.get('opponentId'));
  const day = String(form.get('date') ?? '');
  if (!oppId || !/^\d{4}-\d\d-\d\d$/.test(day)) return;
  const home = form.get('homeAway') !== 'away';
  const g = await prisma.game.create({ data: {
    sport: school.sport, season: SEASON, date: etDate(day, String(form.get('time') ?? '')), homeId: home ? schoolId : oppId, awayId: home ? oppId : schoolId,
    round: String(form.get('round') ?? '').trim() || 'Regular season', source: 'coach', venue: String(form.get('venue') ?? '').trim() || null,
  }, include: { home: true, away: true } });
  if (g.date.getTime() > Date.now()) await notifyFollowers(prisma, [g.homeId, g.awayId], scheduledAlert(g));
  refresh(school.slug, g.id);
}

export async function deleteGame(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const g = await prisma.game.findUnique({ where: { id: String(form.get('gameId')) } });
  if (g && g.source === 'coach' && (g.homeId === schoolId || g.awayId === schoolId)) await prisma.game.delete({ where: { id: g.id } });
  refresh(school.slug);
}

export async function saveFinal(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school, user } = await manager(schoolId);
  const g = await prisma.game.findUnique({ where: { id: String(form.get('gameId')) }, include: { home: true, away: true } });
  if (!g || (g.homeId !== schoolId && g.awayId !== schoolId)) return;
  const hs = Number(form.get('homeScore')), as = Number(form.get('awayScore'));
  if (!Number.isFinite(hs) || !Number.isFinite(as) || hs < 0 || as < 0) return;
  const was = g.status;
  const u = await prisma.game.update({ where: { id: g.id }, data: { homeScore: hs, awayScore: as, status: 'FINAL', overtime: form.get('overtime') === 'on', liveUpdatedAt: new Date() }, include: { home: true, away: true } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'FINAL', homeScore: hs, awayScore: as, quarter: g.quarter ?? 1, label: `Final entered by ${school.name} coach`, userId: user.id } });
  if (was !== 'FINAL') await notifyFollowers(prisma, [g.homeId, g.awayId], finalAlert(u));
  refresh(school.slug, g.id);
}

const FOOTBALL = ['passComp', 'passAtt', 'passYds', 'passTd', 'passInt', 'rushAtt', 'rushYds', 'rushTd', 'rec', 'recYds', 'recTd', 'tackles', 'sacks', 'ints'] as const;
const SOCCER = ['goals', 'assists', 'saves'] as const;
const HOOPS = ['points', 'threes', 'rebounds', 'assists', 'steals', 'blocks'] as const;

export async function saveBox(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const g = await prisma.game.findUnique({ where: { id: String(form.get('gameId')) } });
  if (!g || (g.homeId !== schoolId && g.awayId !== schoolId)) return;
  const fields: readonly string[] = isSoccer(school.sport) ? SOCCER : isBasketball(school.sport) ? HOOPS : FOOTBALL;
  const roster = await prisma.player.findMany({ where: { schoolId }, select: { id: true } });
  for (const { id } of roster) {
    const v: Record<string, number> = {};
    for (const f of fields) { const n = Number(form.get(`${id}:${f}`) || 0); if (Number.isFinite(n) && n > 0) v[f] = n; }
    const existing = await prisma.playerGameStat.findUnique({ where: { playerId_gameId: { playerId: id, gameId: g.id } } });
    if (!Object.keys(v).length) { if (existing?.source === 'coach') await prisma.playerGameStat.delete({ where: { id: existing.id } }); continue; }
    const data = Object.fromEntries(fields.map((f) => [f, v[f] ?? 0]));
    await prisma.playerGameStat.upsert({ where: { playerId_gameId: { playerId: id, gameId: g.id } }, update: { ...data, source: 'coach' }, create: { playerId: id, gameId: g.id, schoolId, source: 'coach', ...data } });
  }
  refresh(school.slug, g.id);
}

export async function postAnnouncement(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school, user } = await manager(schoolId);
  const title = String(form.get('title') ?? '').trim().slice(0, 120), body = String(form.get('body') ?? '').trim().slice(0, 2000);
  if (!title) return;
  await prisma.announcement.create({ data: { schoolId, userId: user.id, title, body } });
  await notifyFollowers(prisma, [schoolId], { title: `${school.name}: ${title}`, body: body.slice(0, 120), url: `/teams/${school.slug}` });
  refresh(school.slug);
}

export async function deleteAnnouncement(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  await prisma.announcement.deleteMany({ where: { id: String(form.get('id')), schoolId } });
  refresh(school.slug);
}

export async function setTicket(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const g = await prisma.game.findUnique({ where: { id: String(form.get('gameId')) } });
  if (!g || (g.homeId !== schoolId && g.awayId !== schoolId)) return;
  const raw = String(form.get('ticketUrl') ?? '').trim();
  await prisma.game.update({ where: { id: g.id }, data: { ticketUrl: /^https:\/\//.test(raw) ? raw : null } });
  refresh(school.slug, g.id);
}

const clean = (v: FormDataEntryValue | null, n: number) => String(v ?? '').trim().slice(0, n) || null;
const httpsOrNull = (v: FormDataEntryValue | null) => { const s = String(v ?? '').trim(); return /^https:\/\/\S+$/.test(s) ? s.slice(0, 400) : null; };

/** Per-game notes from this team's coach: availability (no medical details) and a highlight video. */
export async function saveGameNote(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const g = await prisma.game.findUnique({ where: { id: String(form.get('gameId')) } });
  if (!g || (g.homeId !== schoolId && g.awayId !== schoolId)) return;
  const data = { availability: clean(form.get('availability'), 600), highlightUrl: httpsOrNull(form.get('highlightUrl')) };
  await prisma.gameNote.upsert({ where: { gameId_schoolId: { gameId: g.id, schoolId } }, update: data, create: { gameId: g.id, schoolId, ...data } });
  refresh(school.slug, g.id);
}

export async function addEvent(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  const title = clean(form.get('title'), 120); const day = String(form.get('date') ?? '');
  if (!title || !/^\d{4}-\d\d-\d\d$/.test(day)) return;
  const start = etDate(day, String(form.get('time') ?? '') || '15:30');
  const endTime = String(form.get('endTime') ?? '');
  const kind = ['Practice', 'Event', 'Meeting', 'Fundraiser'].includes(String(form.get('kind'))) ? String(form.get('kind')) : 'Event';
  await prisma.teamEvent.create({ data: { schoolId, title, kind, start, end: endTime ? etDate(day, endTime) : null, location: clean(form.get('location'), 160) } });
  refresh(school.slug);
}

export async function deleteEvent(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  await prisma.teamEvent.deleteMany({ where: { id: String(form.get('id')), schoolId } });
  refresh(school.slug);
}

/** Booster club link and note, and home stadium details for the team page. */
export async function saveTeamInfo(form: FormData) {
  const schoolId = String(form.get('schoolId'));
  const { school } = await manager(schoolId);
  await prisma.school.update({ where: { id: schoolId }, data: {
    donateUrl: httpsOrNull(form.get('donateUrl')), boosterNote: clean(form.get('boosterNote'), 600),
    stadium: clean(form.get('stadium'), 120), stadiumAddress: clean(form.get('stadiumAddress'), 200), parkingNote: clean(form.get('parkingNote'), 400),
  } });
  refresh(school.slug);
}
