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
