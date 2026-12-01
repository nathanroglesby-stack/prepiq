'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { auth } from '@/auth';

export async function toggleFollow(form: FormData) {
  const session = await auth();
  const schoolId = String(form.get('schoolId'));
  const back = String(form.get('back') || '/');
  if (!session?.user) redirect(`/login?next=${encodeURIComponent(back)}`);
  const key = { userId_schoolId: { userId: session.user.id, schoolId } };
  const existing = await prisma.follow.findUnique({ where: key });
  if (existing) await prisma.follow.delete({ where: key });
  else await prisma.follow.create({ data: { userId: session.user.id, schoolId } });
  revalidatePath(back); revalidatePath('/following');
}

export async function markAllRead() {
  const session = await auth();
  if (!session?.user) return;
  await prisma.notification.updateMany({ where: { userId: session.user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath('/notifications');
}
