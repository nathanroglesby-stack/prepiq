/* Fan points, streaks and badges, from what fans already do on PrepIQ.
   Correct pick 10 · check-in 5 · approved photo 5 · poll vote 2 · chat message 1 (up to 5 per game). */
import { prisma } from '@/lib/db';

export type Fan = {
  userId: string; name: string; points: number; correct: number; picked: number; streak: number; best: number;
  checkIns: number; photos: number; votes: number; chats: number; badges: { icon: string; label: string; hint: string }[];
};

export const BADGES = [
  { icon: '🎯', label: 'Sharp picker', hint: '10 correct picks', test: (f: Fan) => f.correct >= 10 },
  { icon: '🔥', label: 'Hot streak', hint: '5 correct picks in a row', test: (f: Fan) => f.best >= 5 },
  { icon: '🏟️', label: 'Road warrior', hint: 'Checked in at 5 games', test: (f: Fan) => f.checkIns >= 5 },
  { icon: '📣', label: 'Voice of the stands', hint: '50 chat messages', test: (f: Fan) => f.chats >= 50 },
  { icon: '📸', label: 'Sideline photographer', hint: '3 approved photos', test: (f: Fan) => f.photos >= 3 },
  { icon: '🗳️', label: 'Ballot regular', hint: 'Voted in 5 polls', test: (f: Fan) => f.votes >= 5 },
];

/** Public name: the account's display name, never the email address. */
const display = (u: { id: string; name: string | null }) => u.name || `Fan ${u.id.slice(-4).toUpperCase()}`;

/** Scores every active fan, or only activity on one team's games when schoolId is given. */
export async function fanScores(opts: { schoolId?: string; userId?: string } = {}): Promise<Fan[]> {
  const gameFilter = opts.schoolId
    ? (await prisma.game.findMany({ where: { OR: [{ homeId: opts.schoolId }, { awayId: opts.schoolId }] }, select: { id: true } })).map((g) => g.id)
    : null;
  const inGames = gameFilter ? { gameId: { in: gameFilter } } : {};
  const who = opts.userId ? { userId: opts.userId } : {};
  const [picks, checks, chats, photos, votes] = await Promise.all([
    prisma.pick.findMany({ where: { ...inGames, ...who }, select: { userId: true, gameId: true, schoolId: true, createdAt: true } }),
    prisma.checkIn.findMany({ where: { ...inGames, ...who }, select: { userId: true } }),
    prisma.chatMessage.findMany({ where: { ...inGames, ...who, hidden: false }, select: { userId: true, gameId: true } }),
    prisma.photo.findMany({ where: { ...inGames, ...who, approved: true }, select: { userId: true } }),
    opts.schoolId ? Promise.resolve([] as { userId: string }[]) : prisma.pollVote.findMany({ where: who, select: { userId: true } }),
  ]);
  const games = new Map((await prisma.game.findMany({ where: { id: { in: [...new Set(picks.map((p) => p.gameId))] }, status: 'FINAL' }, select: { id: true, homeId: true, awayId: true, homeScore: true, awayScore: true, date: true } })).map((g) => [g.id, g]));
  const fans = new Map<string, Fan>();
  const get = (id: string) => fans.get(id) ?? fans.set(id, { userId: id, name: '', points: 0, correct: 0, picked: 0, streak: 0, best: 0, checkIns: 0, photos: 0, votes: 0, chats: 0, badges: [] }).get(id)!;
  const byUser = new Map<string, { date: number; ok: boolean }[]>();
  for (const p of picks) {
    const g = games.get(p.gameId); if (!g || g.homeScore == null || g.awayScore == null || g.homeScore === g.awayScore) continue;
    const winner = g.homeScore > g.awayScore ? g.homeId : g.awayId;
    const f = get(p.userId); f.picked++;
    const ok = p.schoolId === winner; if (ok) { f.correct++; f.points += 10; }
    (byUser.get(p.userId) ?? byUser.set(p.userId, []).get(p.userId)!).push({ date: g.date.getTime(), ok });
  }
  for (const [id, list] of byUser) {
    const f = get(id); let run = 0;
    for (const x of list.sort((a, b) => a.date - b.date)) { run = x.ok ? run + 1 : 0; f.best = Math.max(f.best, run); }
    f.streak = run;
  }
  for (const c of checks) { const f = get(c.userId); f.checkIns++; f.points += 5; }
  for (const p of photos) { const f = get(p.userId); f.photos++; f.points += 5; }
  for (const v of votes) { const f = get(v.userId); f.votes++; f.points += 2; }
  const perGame = new Map<string, number>();
  for (const c of chats) {
    const f = get(c.userId); f.chats++;
    const k = c.userId + '|' + c.gameId; const n = (perGame.get(k) ?? 0) + 1; perGame.set(k, n);
    if (n <= 5) f.points += 1;
  }
  const users = await prisma.user.findMany({ where: { id: { in: [...fans.keys()] } }, select: { id: true, name: true } });
  for (const u of users) { const f = fans.get(u.id)!; f.name = display(u); f.badges = BADGES.filter((b) => b.test(f)).map(({ icon, label, hint }) => ({ icon, label, hint })); }
  return [...fans.values()].filter((f) => f.name && f.points > 0).sort((a, b) => b.points - a.points || b.correct - a.correct);
}
