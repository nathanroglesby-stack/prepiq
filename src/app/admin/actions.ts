'use server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireRole } from '@/auth';

const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function findOrCreateSchool(name: string) {
  const matches = await prisma.school.findMany({ where: { name: { equals: name, mode: 'insensitive' } } });
  if (matches.length === 1) return matches[0].id;
  const slug = slugify(name) + (matches.length ? '-' + Date.now().toString(36) : '');
  return (await prisma.school.create({ data: { slug, name, city: '' } })).id;
}

async function addResult(schoolId: string, season: number, won: boolean, tied: boolean) {
  await prisma.teamSeason.upsert({
    where: { schoolId_season: { schoolId, season } },
    update: tied ? { ties: { increment: 1 } } : won ? { wins: { increment: 1 } } : { losses: { increment: 1 } },
    create: { schoolId, season, wins: won && !tied ? 1 : 0, losses: !won && !tied ? 1 : 0, ties: tied ? 1 : 0, source: 'submissions' },
  });
}

export async function approveSubmission(id: string) {
  const admin = await requireRole('ADMIN');
  const s = await prisma.scoreSubmission.findUniqueOrThrow({ where: { id } });
  if (s.status === 'APPROVED') return;
  const homeId = await findOrCreateSchool(s.homeName);
  const awayId = await findOrCreateSchool(s.awayName);
  const season = s.date.getUTCMonth() >= 6 ? s.date.getUTCFullYear() : s.date.getUTCFullYear() - 1;
  const game = await prisma.game.create({ data: { season, date: s.date, homeId, awayId, homeScore: s.homeScore, awayScore: s.awayScore, status: 'FINAL', round: s.round, source: 'submission' } });
  const tie = s.homeScore === s.awayScore;
  await addResult(homeId, season, s.homeScore > s.awayScore, tie);
  await addResult(awayId, season, s.awayScore > s.homeScore, tie);
  await prisma.scoreSubmission.update({ where: { id }, data: { status: 'APPROVED', reviewerId: admin.id, reviewedAt: new Date(), gameId: game.id } });
  revalidatePath('/'); revalidatePath('/admin');
}

export async function rejectSubmission(id: string) {
  const admin = await requireRole('ADMIN');
  await prisma.scoreSubmission.update({ where: { id }, data: { status: 'REJECTED', reviewerId: admin.id, reviewedAt: new Date() } });
  revalidatePath('/admin');
}

export async function setUserRole(form: FormData) {
  await requireRole('ADMIN');
  const role = String(form.get('role')) as 'FAN' | 'COACH' | 'ADMIN';
  const schoolId = String(form.get('schoolId') || '') || null;
  await prisma.user.update({ where: { id: String(form.get('userId')) }, data: { role, schoolId } });
  revalidatePath('/admin');
}

export async function setPlayerPrivacy(form: FormData) {
  await requireRole('ADMIN');
  await prisma.player.update({ where: { id: String(form.get('playerId')) }, data: { claimed: form.get('claimed') === 'on', showFullName: form.get('showFullName') === 'on' } });
  revalidatePath('/admin');
}

export async function setStreamUrl(form: FormData) {
  await requireRole('ADMIN');
  const raw = String(form.get('streamUrl') ?? '').trim();
  let streamUrl: string | null = null;
  if (raw) {
    const u = new URL(raw); // throws on garbage
    if (u.protocol !== 'https:') throw new Error('Use an https link');
    streamUrl = u.toString();
  }
  await prisma.game.update({ where: { id: String(form.get('gameId')) }, data: { streamUrl } });
  revalidatePath('/'); revalidatePath('/playoffs'); revalidatePath('/admin');
}

export async function approveClaim(id: string) {
  await requireRole('ADMIN');
  const c = await prisma.claimRequest.update({ where: { id }, data: { status: 'APPROVED' } });
  await prisma.player.update({ where: { id: c.playerId }, data: { claimed: true, claimedById: c.userId } });
  await prisma.notification.create({ data: { userId: c.userId, title: 'Profile claim approved', body: 'You can now edit the player profile.', url: `/players/${c.playerId}` } });
  revalidatePath('/admin'); revalidatePath(`/players/${c.playerId}`);
}

export async function rejectClaim(id: string) {
  await requireRole('ADMIN');
  await prisma.claimRequest.update({ where: { id }, data: { status: 'REJECTED' } });
  revalidatePath('/admin');
}

export async function addSponsor(form: FormData) {
  await requireRole('ADMIN');
  const name = String(form.get('name') ?? '').trim();
  let url = String(form.get('url') ?? '').trim();
  if (!name || !url) return;
  if (!/^https?:\/\//.test(url)) url = 'https://' + url;
  const imageUrl = String(form.get('imageUrl') ?? '').trim();
  await prisma.sponsor.create({ data: {
    name, url, tagline: String(form.get('tagline') ?? '').trim() || null, imageUrl: /^https:\/\//.test(imageUrl) ? imageUrl : null,
    sport: String(form.get('sport') ?? '') || null, schoolId: String(form.get('schoolId') ?? '') || null,
  } });
  revalidatePath('/admin');
}

export async function toggleSponsor(id: string) {
  await requireRole('ADMIN');
  const s = await prisma.sponsor.findUniqueOrThrow({ where: { id } });
  await prisma.sponsor.update({ where: { id }, data: { active: !s.active } });
  revalidatePath('/admin');
}

export async function deleteSponsor(id: string) {
  await requireRole('ADMIN');
  await prisma.sponsor.delete({ where: { id } });
  revalidatePath('/admin');
}

/* Moderation: reports from fans, word filter, temporary bans. */
export async function resolveReport(form: FormData) {
  await requireRole('ADMIN');
  const r = await prisma.report.findUnique({ where: { id: String(form.get('reportId')) } });
  if (!r) return;
  const act = String(form.get('act'));
  let author: string | null = null;
  if (r.kind === 'chat') {
    const m = await prisma.chatMessage.findUnique({ where: { id: r.targetId } });
    author = m?.userId ?? null;
    if (m && (act === 'remove' || act === 'ban')) await prisma.chatMessage.update({ where: { id: m.id }, data: { hidden: true } });
  } else {
    const p = await prisma.photo.findUnique({ where: { id: r.targetId } });
    author = p?.userId ?? null;
    if (p && (act === 'remove' || act === 'ban')) {
      await prisma.photo.delete({ where: { id: p.id } });
      if (process.env.BLOB_READ_WRITE_TOKEN) { const { del } = await import('@vercel/blob'); await del(p.url).catch(() => {}); }
    }
  }
  if (act === 'ban' && author) await prisma.user.update({ where: { id: author }, data: { bannedUntil: new Date(Date.now() + 7 * 86400_000) } });
  // Close every open report about the same item.
  await prisma.report.updateMany({ where: { targetId: r.targetId, status: 'OPEN' }, data: { status: 'DONE' } });
  revalidatePath('/admin');
}

export async function addBannedWord(form: FormData) {
  await requireRole('ADMIN');
  const word = String(form.get('word') ?? '').trim().toLowerCase().slice(0, 40);
  if (word.length >= 2) await prisma.bannedWord.upsert({ where: { word }, update: {}, create: { word } });
  revalidatePath('/admin');
}

export async function removeBannedWord(form: FormData) {
  await requireRole('ADMIN');
  await prisma.bannedWord.deleteMany({ where: { word: String(form.get('word')) } });
  revalidatePath('/admin');
}

export async function setBan(form: FormData) {
  await requireRole('ADMIN');
  const days = Number(form.get('days'));
  await prisma.user.update({ where: { id: String(form.get('userId')) }, data: { bannedUntil: days > 0 ? new Date(Date.now() + days * 86400_000) : null } });
  revalidatePath('/admin');
}
