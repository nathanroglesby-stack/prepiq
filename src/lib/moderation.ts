/* Chat and photo moderation: built-in word filter plus words an admin adds, and temporary bans. */
import { prisma } from '@/lib/db';

const BASE = /\b(fuck|shit|bitch|cunt|nigg|fag|retard|whore|slut)\w*/i;

export async function blocked(text: string) {
  if (BASE.test(text)) return true;
  const words = await prisma.bannedWord.findMany({ select: { word: true } });
  const t = text.toLowerCase();
  return words.some(({ word }) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(t));
}

/** Date the user's ban ends, or null when they're free to post. */
export async function bannedUntil(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { bannedUntil: true } });
  return u?.bannedUntil && u.bannedUntil > new Date() ? u.bannedUntil : null;
}
