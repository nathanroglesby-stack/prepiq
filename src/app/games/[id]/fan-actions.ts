'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

/** "I'm here": open from 3 hours before kickoff until 5 hours after. Honor system. */
export async function checkIn(form: FormData) {
  const gameId = String(form.get('gameId'));
  const session = await auth();
  if (!session?.user) redirect(`/login?next=/games/${gameId}`);
  const g = await prisma.game.findUnique({ where: { id: gameId } });
  if (!g) return;
  const dt = Date.now() - g.date.getTime();
  if (dt < -3 * 3600_000 || dt > 5 * 3600_000) return;
  await prisma.checkIn.upsert({ where: { userId_gameId: { userId: session.user.id, gameId } }, update: {}, create: { userId: session.user.id, gameId } });
  revalidatePath(`/games/${gameId}`);
}

/** Report a chat message or photo to the admins. */
export async function reportItem(form: FormData) {
  const session = await auth();
  const gameId = String(form.get('gameId') ?? '');
  if (!session?.user) redirect(`/login?next=/games/${gameId}`);
  const kind = form.get('kind') === 'photo' ? 'photo' : 'chat';
  const targetId = String(form.get('targetId') ?? '');
  if (!targetId) return;
  const open = await prisma.report.findFirst({ where: { userId: session.user.id, targetId, status: 'OPEN' } });
  if (!open) await prisma.report.create({ data: { userId: session.user.id, kind, targetId, reason: String(form.get('reason') ?? '').slice(0, 200) || null } });
  revalidatePath('/admin');
}
