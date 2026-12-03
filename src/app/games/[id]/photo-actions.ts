'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth, requireRole } from '@/auth';
import { prisma } from '@/lib/db';
import { bannedUntil, blocked } from '@/lib/moderation';

/** Fans upload game photos (stored in Vercel Blob); an admin approves them before they show. */
export async function uploadPhoto(form: FormData) {
  const session = await auth();
  const gameId = String(form.get('gameId'));
  if (!session?.user) redirect(`/login?next=/games/${gameId}`);
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  if (await bannedUntil(session.user.id)) return;
  const caption = String(form.get('caption') ?? '').trim().slice(0, 140);
  if (caption && (await blocked(caption))) return;
  const file = form.get('photo');
  if (!(file instanceof File) || !file.size || file.size > 4 * 1024 * 1024 || !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return;
  const { put } = await import('@vercel/blob');
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const blob = await put(`games/${gameId}/${Date.now()}.${ext}`, file, { access: 'public', addRandomSuffix: true, contentType: file.type });
  const admin = session.user.role === 'ADMIN';
  await prisma.photo.create({ data: { gameId, userId: session.user.id, url: blob.url, caption: caption || null, approved: admin } });
  revalidatePath(`/games/${gameId}`); revalidatePath('/admin');
}

export async function reviewPhoto(form: FormData) {
  await requireRole('ADMIN');
  const id = String(form.get('photoId'));
  const p = await prisma.photo.findUnique({ where: { id } });
  if (!p) return;
  if (form.get('approve') === '1') await prisma.photo.update({ where: { id }, data: { approved: true } });
  else {
    await prisma.photo.delete({ where: { id } });
    if (process.env.BLOB_READ_WRITE_TOKEN) { const { del } = await import('@vercel/blob'); await del(p.url).catch(() => {}); }
  }
  revalidatePath(`/games/${p.gameId}`); revalidatePath('/admin');
}
