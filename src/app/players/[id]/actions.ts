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
  await prisma.player.update({ where: { id: playerId }, data: {
    displayFirstName: v.displayFirstName || null, bio: v.bio || null, gpa: v.gpa || null, highlightUrl: v.highlightUrl || null, contactEmail: v.contactEmail || null,
    showFullName: form.get('showFullName') === 'on',
  } });
  revalidatePath(`/players/${playerId}`);
}
