'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { auth } from '@/auth';
import { approveSubmission } from '@/app/admin/actions';

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  awayName: z.string().trim().min(2).max(80), awayScore: z.coerce.number().int().min(0).max(150),
  homeName: z.string().trim().min(2).max(80), homeScore: z.coerce.number().int().min(0).max(150),
  round: z.string().trim().max(60).optional(), notes: z.string().trim().max(500).optional(),
});

export type SubmitState = { ok?: boolean; error?: string };

export async function submitScore(_: SubmitState, form: FormData): Promise<SubmitState> {
  const session = await auth();
  if (!session?.user) return { error: 'Sign in to submit a score.' };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Check the date, team names and scores.' };
  const d = parsed.data;
  const sub = await prisma.scoreSubmission.create({
    data: { submitterId: session.user.id, date: new Date(d.date + 'T23:00:00Z'), awayName: d.awayName, homeName: d.homeName, awayScore: d.awayScore, homeScore: d.homeScore, round: d.round || null, notes: d.notes || null },
  });
  if (session.user.role === 'ADMIN') await approveSubmission(sub.id);
  revalidatePath('/submit');
  return { ok: true };
}
