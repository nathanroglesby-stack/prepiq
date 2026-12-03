'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

/** A signed-in player or parent asks to manage this profile; an admin approves it. */
export async function requestClaim(form: FormData) {
  const session = await auth();
  const playerId = String(form.get('playerId'));
  if (!session?.user) redirect(`/login?next=/players/${playerId}`);
  const relation = form.get('relation') === 'Parent/guardian' ? 'Parent/guardian' : 'Player';
  const note = String(form.get('note') ?? '').slice(0, 500) || null;
  const open = await prisma.claimRequest.findFirst({ where: { playerId, userId: session.user.id, status: 'PENDING' } });
  if (!open) await prisma.claimRequest.create({ data: { playerId, userId: session.user.id, relation, note } });
  revalidatePath(`/players/${playerId}`); revalidatePath('/admin');
}

const profile = z.object({
  displayFirstName: z.string().trim().max(40).optional(),
  bio: z.string().trim().max(600).optional(),
  gpa: z.string().trim().max(10).optional(),
  highlightUrl: z.string().trim().max(300).optional().refine((v) => !v || /^https:\/\//.test(v), 'Highlight link must start with https://'),
  contactEmail: z.string().trim().max(120).optional().refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Enter a valid email'),
});

/** The verified owner (or an admin) edits what the profile shows. */
export async function updateProfile(form: FormData) {
  const session = await auth();
  const playerId = String(form.get('playerId'));
  const p = await prisma.player.findUnique({ where: { id: playerId } });
  if (!session?.user || !p || (p.claimedById !== session.user.id && session.user.role !== 'ADMIN')) throw new Error('Not authorized');
  const v = profile.parse(Object.fromEntries(['displayFirstName', 'bio', 'gpa', 'highlightUrl', 'contactEmail'].map((k) => [k, String(form.get(k) ?? '')])));
  const n = (k: string, lo: number, hi: number) => { const x = Number(form.get(k)); return Number.isFinite(x) && x >= lo && x <= hi && String(form.get(k) ?? '').trim() !== '' ? x : null; };
  const heightIn = n('heightFt', 4, 7) != null ? n('heightFt', 4, 7)! * 12 + (n('heightIn', 0, 11.5) ?? 0) : p.heightIn;
  const meas = { fortyYard: n('fortyYard', 3.8, 8), shuttle: n('shuttle', 3.5, 7), vertical: n('vertical', 10, 50), heightIn, weightLb: n('weightLb', 80, 400) ?? p.weightLb };
  const changed = meas.fortyYard !== p.fortyYard || meas.shuttle !== p.shuttle || meas.vertical !== p.vertical || meas.heightIn !== p.heightIn || meas.weightLb !== p.weightLb;
  await prisma.player.update({ where: { id: playerId }, data: {
    displayFirstName: v.displayFirstName || null, bio: v.bio || null, gpa: v.gpa || null, highlightUrl: v.highlightUrl || null, contactEmail: v.contactEmail || null,
    showFullName: form.get('showFullName') === 'on', ...meas,
    // Edited numbers need a coach to verify them again.
    ...(changed ? { measurablesVerified: false } : {}),
  } });
  revalidatePath(`/players/${playerId}`);
}

/** Coach of the player's team (or admin): verify measurables, and record a commitment or signing. */
export async function staffUpdate(form: FormData) {
  const session = await auth();
  const playerId = String(form.get('playerId'));
  const p = await prisma.player.findUnique({ where: { id: playerId } });
  if (!session?.user || !p) throw new Error('Not authorized');
  const me = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!me || !(me.role === 'ADMIN' || (me.role === 'COACH' && me.schoolId && me.schoolId === p.schoolId))) throw new Error('Not authorized');
  const college = String(form.get('commitment') ?? '').trim().slice(0, 80);
  const status = String(form.get('commitStatus') ?? '');
  await prisma.player.update({ where: { id: playerId }, data: {
    measurablesVerified: form.get('verified') === 'on',
    commitment: college || null,
    commitStatus: college ? (['Committed', 'Signed', 'Decommitted'].includes(status) ? status : 'Committed') : p.commitStatus === 'Signed' ? null : p.commitStatus,
  } });
  revalidatePath(`/players/${playerId}`); revalidatePath('/commits');
}

async function staffFor(playerId: string) {
  const session = await auth();
  const p = await prisma.player.findUnique({ where: { id: playerId } });
  if (!session?.user || !p) throw new Error('Not authorized');
  const me = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!me || !(me.role === 'ADMIN' || (me.role === 'COACH' && me.schoolId && me.schoolId === p.schoolId))) throw new Error('Not authorized');
  return p;
}

/** Coach or admin records a scholarship offer. */
export async function addOffer(form: FormData) {
  const p = await staffFor(String(form.get('playerId')));
  const college = String(form.get('college') ?? '').trim().slice(0, 80);
  const day = String(form.get('date') ?? '');
  if (!college) return;
  const offeredAt = /^\d{4}-\d\d-\d\d$/.test(day) ? new Date(`${day}T17:00:00Z`) : new Date();
  await prisma.offer.upsert({ where: { playerId_college: { playerId: p.id, college } }, update: { offeredAt }, create: { playerId: p.id, college, offeredAt } });
  revalidatePath(`/players/${p.id}`); revalidatePath('/commits');
}

export async function removeOffer(form: FormData) {
  const p = await staffFor(String(form.get('playerId')));
  await prisma.offer.deleteMany({ where: { id: String(form.get('offerId')), playerId: p.id } });
  revalidatePath(`/players/${p.id}`);
}
