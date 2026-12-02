'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

/** Save (or change) a pick until kickoff. */
export async function savePick(form: FormData) {
  const session = await auth();
  const back = String(form.get('back') || '/pickem');
  if (!session?.user) redirect(`/login?next=${encodeURIComponent(back)}`);
  const gameId = String(form.get('gameId')), schoolId = String(form.get('schoolId'));
  const g = await prisma.game.findUnique({ where: { id: gameId } });
  if (!g || g.status !== 'SCHEDULED' || g.date.getTime() <= Date.now() || ![g.homeId, g.awayId].includes(schoolId)) return;
  await prisma.pick.upsert({ where: { userId_gameId: { userId: session.user.id, gameId } }, update: { schoolId }, create: { userId: session.user.id, gameId, schoolId } });
  revalidatePath('/pickem');
}
