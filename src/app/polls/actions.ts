'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth, requireRole } from '@/auth';
import { prisma } from '@/lib/db';
import { topPerformers } from '@/lib/extras';
import { playerName } from '@/lib/names';

export async function vote(form: FormData) {
  const session = await auth();
  if (!session?.user) redirect('/login?next=/polls');
  const pollId = String(form.get('pollId')), optionId = String(form.get('optionId'));
  const poll = await prisma.poll.findUnique({ where: { id: pollId }, include: { options: true } });
  if (!poll || poll.closesAt.getTime() < Date.now() || !poll.options.some((o) => o.id === optionId)) return;
  await prisma.pollVote.upsert({ where: { pollId_userId: { pollId, userId: session.user.id } }, update: { optionId }, create: { pollId, optionId, userId: session.user.id } });
  revalidatePath('/polls'); revalidatePath('/');
}

export async function createPoll(form: FormData) {
  await requireRole('ADMIN');
  const question = String(form.get('question') ?? '').trim();
  const options = String(form.get('options') ?? '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const days = Math.min(30, Math.max(1, Number(form.get('days')) || 7));
  if (!question || options.length < 2) return;
  await prisma.poll.create({ data: { question, kind: 'POLL', sport: String(form.get('sport') || '') || null, closesAt: new Date(Date.now() + days * 86400_000), options: { create: options.map((label) => ({ label })) } } });
  revalidatePath('/polls'); revalidatePath('/admin'); revalidatePath('/');
}

/** Player of the Week ballot built from this week's top performers. */
export async function createPotw(form: FormData) {
  await requireRole('ADMIN');
  const sport = String(form.get('sport') || 'football');
  const t = await topPerformers(sport);
  const lines = sport === 'football' ? [...t.passing.slice(0, 2), ...t.rushing.slice(0, 2), ...t.receiving.slice(0, 2), ...t.defense.slice(0, 2)] : t.goals.slice(0, 6);
  const seen = new Set<string>(); const opts: { label: string; playerId: string }[] = [];
  for (const l of lines) {
    if (seen.has(l.playerId)) continue; seen.add(l.playerId);
    const stat = sport === 'football' ? (l.passYds ? `${l.passYds} pass yds, ${l.passTd} TD` : l.rushYds ? `${l.rushYds} rush yds, ${l.rushTd} TD` : l.recYds ? `${l.recYds} rec yds, ${l.recTd} TD` : `${l.tackles} tackles${l.sacks ? `, ${l.sacks} sacks` : ''}`) : `${l.goals} G, ${l.assists} A`;
    opts.push({ label: `${playerName(l.player)} (${l.school.name}) — ${stat}`, playerId: l.playerId });
  }
  if (opts.length < 2) return;
  await prisma.poll.create({ data: { question: `Player of the Week (${sport === 'football' ? 'football' : sport.replace('-', ' ')})`, kind: 'POTW', sport, closesAt: new Date(Date.now() + 5 * 86400_000), options: { create: opts } } });
  revalidatePath('/polls'); revalidatePath('/admin'); revalidatePath('/');
}

export async function closePoll(id: string) {
  await requireRole('ADMIN');
  await prisma.poll.update({ where: { id }, data: { closesAt: new Date() } });
  revalidatePath('/polls'); revalidatePath('/admin'); revalidatePath('/');
}
