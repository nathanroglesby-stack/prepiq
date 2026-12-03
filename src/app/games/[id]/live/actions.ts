'use server';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { notifyFollowers } from '@/lib/notify';
import { canScore, kindsFor, periodLabel, regPeriods } from '@/lib/live';
import { isBasketball, isSoccer, SPORTS, sportOf } from '@/lib/sport';

async function load(gameId: string) {
  const session = await auth();
  const game = await prisma.game.findUniqueOrThrow({ where: { id: gameId }, include: { home: true, away: true } });
  if (!(await canScore(session?.user?.id, game))) throw new Error('Not authorized to keep score for this game');
  return { game, userId: session!.user.id };
}
type G = Awaited<ReturnType<typeof load>>['game'];

function refresh(g: G) {
  revalidatePath('/'); revalidatePath('/football'); revalidatePath(`/games/${g.id}`); revalidatePath(`/games/${g.id}/live`);
  revalidatePath(`/teams/${g.home.slug}`); revalidatePath(`/teams/${g.away.slug}`); revalidatePath('/playoffs'); revalidatePath(SPORTS[sportOf(g.sport)].home); revalidatePath('/gameday');
}
const line = (g: G, hs: number, as: number) => `${g.away.name} ${as}, ${g.home.name} ${hs}`;
const alert = (g: G, title: string, body: string) => notifyFollowers(prisma, [g.homeId, g.awayId], { title, body, url: `/games/${g.id}` });

export async function startGame(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'SCHEDULED') return;
  await prisma.game.update({ where: { id: g.id }, data: { status: 'LIVE', homeScore: 0, awayScore: 0, quarter: 1, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'KICKOFF', homeScore: 0, awayScore: 0, quarter: 1, label: isBasketball(g.sport) ? 'Tip-off' : 'Kickoff', userId } });
  await alert(g, `${SPORTS[sportOf(g.sport)].icon} ${isBasketball(g.sport) ? 'Tip-off' : 'Kickoff'}: ${g.away.name} at ${g.home.name}`, `${g.round ?? 'Game'} is underway${g.streamUrl ? ' · watch live on NFHS Network' : ''}`);
  refresh(g);
}

export async function addScore(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const kind = String(form.get('kind'));
  const k = kindsFor(g.sport)[kind]; if (!k) return;
  const side = String(form.get('side')) === 'home' ? 'home' : 'away';
  const team = side === 'home' ? g.home : g.away;
  // Soccer: optional goal scorer from the team's roster.
  const pid = String(form.get('playerId') ?? '');
  const scorer = pid ? await prisma.player.findFirst({ where: { id: pid, schoolId: team.id } }) : null;
  const who = scorer ? `${scorer.firstName[0]}. ${scorer.lastName}` : null;
  const hs = (g.homeScore ?? 0) + (side === 'home' ? k.points : 0);
  const as = (g.awayScore ?? 0) + (side === 'away' ? k.points : 0);
  await prisma.game.update({ where: { id: g.id }, data: { homeScore: hs, awayScore: as, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'SCORE', kind, schoolId: team.id, points: k.points, homeScore: hs, awayScore: as, quarter: g.quarter ?? 1, label: `${team.name} ${k.label.toLowerCase()}${who ? ` — ${who}` : ''}`, playerId: scorer?.id ?? null, playerName: who, userId } });
  if (k.notify) await alert(g, `${isSoccer(g.sport) ? '⚽ ' : ''}${team.name} ${k.label.toLowerCase()}${who ? ` (${who})` : ''}! ${line(g, hs, as)}`, `${periodLabel(g.quarter, g.sport)} · ${g.round ?? 'Live'}`);
  refresh(g);
}

export async function nextPeriod(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const q = (g.quarter ?? 1) + 1;
  const reg = regPeriods(g.sport); const half = reg / 2 + 1;
  const label = q === half ? 'Halftime' : q <= reg ? `End of ${periodLabel(q - 1, g.sport)}` : q === reg + 1 ? `End of regulation — ${periodLabel(q, g.sport)}` : periodLabel(q, g.sport);
  await prisma.game.update({ where: { id: g.id }, data: { quarter: q, overtime: q > reg, liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'PERIOD', homeScore: g.homeScore ?? 0, awayScore: g.awayScore ?? 0, quarter: q, label, userId } });
  if (q === half) await alert(g, `Halftime: ${line(g, g.homeScore ?? 0, g.awayScore ?? 0)}`, g.round ?? 'Live');
  if (q === reg + 1) await alert(g, `Overtime! ${line(g, g.homeScore ?? 0, g.awayScore ?? 0)}`, g.round ?? 'Live');
  if (isSoccer(g.sport) && q === 5) await alert(g, `Penalty kicks! ${line(g, g.homeScore ?? 0, g.awayScore ?? 0)}`, g.round ?? 'Live');
  refresh(g);
}

export async function endGame(form: FormData) {
  const { game: g, userId } = await load(String(form.get('gameId')));
  if (g.status !== 'LIVE') return;
  const hs = g.homeScore ?? 0, as = g.awayScore ?? 0;
  const ot = (g.quarter ?? 1) > regPeriods(g.sport);
  await prisma.game.update({ where: { id: g.id }, data: { status: 'FINAL', liveUpdatedAt: new Date() } });
  await prisma.gameEvent.create({ data: { gameId: g.id, type: 'FINAL', homeScore: hs, awayScore: as, quarter: g.quarter ?? 1, label: `Final${ot ? ' (OT)' : ''}`, userId } });
  await alert(g, `Final${ot ? ' (OT)' : ''}: ${line(g, hs, as)}`, g.round ?? 'Final score');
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
      status: 'LIVE', homeScore: prev?.homeScore ?? 0, awayScore: prev?.awayScore ?? 0, quarter: prev?.quarter ?? 1, overtime: (prev?.quarter ?? 1) > regPeriods(g.sport), liveUpdatedAt: new Date(),
    } });
  }
  refresh(g);
}
