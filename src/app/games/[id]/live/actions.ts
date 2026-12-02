'use server';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { notifyFollowers } from '@/lib/notify';
import { SCORE_KINDS, type ScoreKind, canScore, periodLabel } from '@/lib/live';

async function load(gameId: string) {
  const session = await auth();
  const game = await prisma.game.findUniqueOrThrow({ where: { id: gameId }, include: { home: true, away: true } });
  if (!(await canScore(session?.user?.id, game))) throw new Error('Not authorized to keep score for this game');
  return { game, userId: session!.user.id };
}
type G = Awaited<ReturnType<typeof load>>['game'];

function refresh(g: G) {
  revalidatePath('/'); revalidatePath(`/games/${g.id}`); revalidatePath(`/games/${g.id}/live`);
  revalidatePath(`/teams/${g.home.slug}`); revalidatePath(`/teams/${g.away.slug}`); revalidatePath('/playoffs');
}
const line = (g: G, hs: number, as: number) => `${g.away.name} ${as}, ${g.home.name} ${hs}`;
const alert = (g: G, title: string, body: string) => notifyFollowers(prisma, [g.homeId, g.awayId], { title, body, url: `/games/${g.id}` });

export async function startGame(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'SCHEDULED') return;
  await prisma.game.update({ where: { id: g.id }, data: { status: 'LIVE', homeScore: 0, awayScore: 0, quarter: 1, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'KICKOFF', homeScore: 0, awayScore: 0, quarter: 1, label: 'Kickoff', userId } });
  await alert(g, `🏈 Kickoff: ${g.away.name} at ${g.home.name}`, `${g.round ?? 'Game'} is underway${g.streamUrl ? ' · watch live on NFHS Network' : ''}`);
  refresh(g);
}

export async function addScore(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const kind = String(form.get('kind')) as ScoreKind;
  const k = SCORE_KINDS[kind]; if (!k) return;
  const side = String(form.get('side')) === 'home' ? 'home' : 'away';
  const team = side === 'home' ? g.home : g.away;
  const hs = (g.homeScore ?? 0) + (side === 'home' ? k.points : 0);
  const as = (g.awayScore ?? 0) + (side === 'away' ? k.points : 0);
  await prisma.game.update({ where: { id: g.id }, data: { homeScore: hs, awayScore: as, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'SCORE', kind, schoolId: team.id, points: k.points, homeScore: hs, awayScore: as, quarter: g.quarter ?? 1, label: `${team.name} ${k.label.toLowerCase()}`, userId } });
  if (k.notify) await alert(g, `${team.name} ${k.label.toLowerCase()}! ${line(g, hs, as)}`, `${periodLabel(g.quarter)} · ${g.round ?? 'Live'}`);
  refresh(g);
}

export async function nextPeriod(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const q = (g.quarter ?? 1) + 1;
  const label = q === 3 ? 'Halftime' : q <= 4 ? `End of ${periodLabel(q - 1)}` : `End of regulation — ${periodLabel(q)}`;
  await prisma.game.update({ where: { id: g.id }, data: { quarter: q, overtime: q > 4, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'PERIOD', homeScore: g.homeScore ?? 0, awayScore: g.awayScore ?? 0, quarter: q, label, userId } });
  if (q === 3) await alert(g, `Halftime: ${line(g, g.homeScore ?? 0, g.awayScore ?? 0)}`, g.round ?? 'Live');
  if (q === 5) await alert(g, `Overtime! ${line(g, g.homeScore ?? 0, g.awayScore ?? 0)}`, g.round ?? 'Live');
  refresh(g);
}

export async function endGame(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const hs = g.homeScore ?? 0, as = g.awayScore ?? 0;
  await prisma.game.update({ where: { id: g.id }, data: { status: 'FINAL', liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'FINAL', homeScore: hs, awayScore: as, quarter: g.quarter ?? 4, label: `Final${(g.quarter ?? 4) > 4 ? ' (OT)' : ''}`, userId } });
  await alert(g, `Final${(g.quarter ?? 4) > 4 ? ' (OT)' : ''}: ${line(g, hs, as)}`, g.round ?? 'Final score');
  refresh(g);
}

/** Removes the most recent entry and puts the game back the way it was before it. No alert is sent. */
export async function undoLast(form: FormData) {
  const { game: g } = await load(String(form.get('gameId')));
  const events = await prisma.gameEvent.findMany({ where: { gameId: g.id }, orderBy: { createdAt: 'desc' }, take: 2 });
  if (!events.length) return;
  const [last, prev] = events;
  await prisma.gameEvent.delete({ where: { id: last.id } });
  if (last.type === 'KICKOFF') {
    await prisma.game.update({ where: { id: g.id }, data: { status: 'SCHEDULED', homeScore: null, awayScore: null, quarter: null } });
  } else {
    await prisma.game.update({ where: { id: g.id }, data: {
      status: 'LIVE', homeScore: prev?.homeScore ?? 0, awayScore: prev?.awayScore ?? 0, quarter: prev?.quarter ?? 1, overtime: (prev?.quarter ?? 1) > 4, liveUpdatedAt: new Date(),
    } });
  }
  refresh(g);
}
