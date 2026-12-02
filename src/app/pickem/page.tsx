import Link from 'next/link';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { SEASON, upcomingSince } from '@/lib/queries';
import { record } from '@/lib/names';
import { ET } from '@/lib/extras';
import { SPORTS, type Sport } from '@/lib/sport';
import { savePick } from './actions';

export const metadata = { title: "Pick'em" };
export const dynamic = 'force-dynamic';
const KEYS: Sport[] = ['football', 'boys-soccer', 'girls-soccer'];

export default async function Pickem({ searchParams }: { searchParams: Promise<{ sport?: string }> }) {
  const sp = await searchParams;
  const sport: Sport = KEYS.includes(sp.sport as Sport) ? (sp.sport as Sport) : 'football';
  const session = await auth();
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  // Football: every upcoming game. Soccer has hundreds a week, so only games with a top-50 team.
  const games = (await prisma.game.findMany({
    where: { sport, status: { in: ['SCHEDULED', 'LIVE'] }, date: { gte: upcomingSince(), lte: new Date(Date.now() + 7 * 86400_000) } },
    include: { home: withSeason, away: withSeason }, orderBy: { date: 'asc' }, take: 800,
  })).filter((g) => sport === 'football' || Math.min(g.home.seasons[0]?.stateRank ?? 999, g.away.seasons[0]?.stateRank ?? 999) <= 50).slice(0, 40);
  const mine = session?.user ? await prisma.pick.findMany({ where: { userId: session.user.id, gameId: { in: games.map((g) => g.id) } } }) : [];
  // Leaderboard: every pick on a final game, all sports.
  const picks = await prisma.pick.findMany({ include: { user: { select: { name: true, email: true } } } });
  const finals = new Map((await prisma.game.findMany({ where: { id: { in: [...new Set(picks.map((p) => p.gameId))] }, status: 'FINAL' }, select: { id: true, homeId: true, awayId: true, homeScore: true, awayScore: true, date: true } })).map((g) => [g.id, g]));
  const weekAgo = Date.now() - 7 * 86400_000;
  const board = new Map<string, { name: string; right: number; total: number; week: number }>();
  for (const p of picks) {
    const g = finals.get(p.gameId); if (!g || g.homeScore === g.awayScore) continue;
    const winner = g.homeScore! > g.awayScore! ? g.homeId : g.awayId;
    const b = board.get(p.userId) ?? { name: p.user.name || p.user.email.split('@')[0], right: 0, total: 0, week: 0 };
    b.total++; if (p.schoolId === winner) { b.right++; if (g.date.getTime() > weekAgo) b.week++; }
    board.set(p.userId, b);
  }
  const leaders = [...board.values()].sort((a, b) => b.right - a.right || a.total - b.total).slice(0, 25);
  const when = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(', 12:00 AM', '');
  return (
    <section className="band"><div className="wrap">
      <h1>Pick&apos;em</h1>
      <p className="sub">Pick the winner of each game before kickoff. One point per correct pick; the leaderboard counts every sport all season.</p>
      <div className="chips">{KEYS.map((k) => <Link key={k} className="chip" aria-current={k === sport} href={`/pickem?sport=${k}`}>{SPORTS[k].icon} {SPORTS[k].label}</Link>)}</div>
      <div className="grid2">
        <div className="card scroll"><h2>This week ({games.length})</h2>
          {!session?.user && <p><Link className="btn" href="/login?next=/pickem">Sign in to play</Link></p>}
          <table><tbody>{games.map((g) => { const pick = mine.find((m) => m.gameId === g.id)?.schoolId; const locked = g.status !== 'SCHEDULED' || g.date.getTime() <= Date.now(); return (
            <tr key={g.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{when(g.date)}<div>{g.round}</div></td>
              <td>{[g.away, g.home].map((t) => (
                <form key={t.id} action={savePick} style={{ margin: '4px 0' }}>
                  <input type="hidden" name="gameId" value={g.id} /><input type="hidden" name="schoolId" value={t.id} /><input type="hidden" name="back" value={`/pickem?sport=${sport}`} />
                  <button className={pick === t.id ? 'btn' : 'btn ghost'} disabled={locked || !session?.user} style={{ width: '100%', textAlign: 'left' }}>{pick === t.id ? '✓ ' : ''}{t.id === g.home.id ? '🏠 ' : ''}{t.name} <span className="sub">{record(t.seasons[0])}{t.seasons[0]?.stateRank ? ` · No. ${t.seasons[0].stateRank}` : ''}</span></button>
                </form>))}</td>
              <td className="r"><Link className="sub" href={`/games/${g.id}`}>Preview</Link></td></tr>); })}</tbody></table>
          {!games.length && <p className="sub">No games to pick this week in this sport.</p>}
        </div>
        <div className="card"><h2>Leaderboard</h2>
          {leaders.length ? <table><thead><tr><th>#</th><th>Player</th><th className="r">Correct</th><th className="r">This week</th></tr></thead><tbody>
            {leaders.map((l, i) => <tr key={i}><td className="num">{i + 1}</td><td>{l.name}</td><td className="r"><b>{l.right}</b>/{l.total}</td><td className="r">{l.week}</td></tr>)}
          </tbody></table> : <p className="sub">Standings start once picked games go final.</p>}
        </div>
      </div>
    </div></section>
  );
}
