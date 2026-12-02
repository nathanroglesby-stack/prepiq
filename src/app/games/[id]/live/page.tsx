import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { SCORE_KINDS, canScore, periodLabel } from '@/lib/live';
import { addScore, endGame, nextPeriod, startGame, undoLast } from './actions';

export const metadata = { title: 'Keep score' };
export const dynamic = 'force-dynamic';

const big = { padding: '18px 10px', fontSize: 18, fontWeight: 800, width: '100%', minHeight: 60 } as const;

export default async function KeepScore({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/login?next=/games/${id}/live`);
  const g = await prisma.game.findUnique({ where: { id }, include: { home: true, away: true } });
  if (!g) notFound();
  if (!(await canScore(session.user.id, g))) {
    return <section className="band"><div className="wrap"><div className="card"><h1 style={{ fontSize: 32 }}>Keep score</h1>
      <p>Only site admins and coaches of {g.away.name} or {g.home.name} can keep score for this game. Ask the site admin to set your account to <b>Coach</b> for your school (Admin → Users).</p>
      <p><Link href={`/games/${g.id}`}>← Back to the game</Link></p></div></div></section>;
  }
  const events = await prisma.gameEvent.findMany({ where: { gameId: g.id }, orderBy: { createdAt: 'desc' }, take: 12 });
  const live = g.status === 'LIVE';
  const hidden = <input type="hidden" name="gameId" value={g.id} />;
  const q = g.quarter ?? 1;
  const nextLabel = q === 1 ? 'End Q1' : q === 2 ? 'Halftime' : q === 3 ? 'End Q3' : q === 4 ? 'Go to overtime' : `Next OT period`;
  const team = (side: 'away' | 'home') => {
    const t = side === 'home' ? g.home : g.away;
    return (
      <div className="card" style={{ borderTop: `6px solid ${t.colorHex ?? 'var(--line)'}` }}>
        <h2 style={{ marginBottom: 4 }}>{t.name}</h2>
        <div className="num" style={{ fontSize: 56, fontWeight: 800 }}>{side === 'home' ? g.homeScore ?? 0 : g.awayScore ?? 0}</div>
        {live && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {(Object.keys(SCORE_KINDS) as (keyof typeof SCORE_KINDS)[]).map((k) => (
            <form action={addScore} key={k}>{hidden}<input type="hidden" name="side" value={side} /><input type="hidden" name="kind" value={k} />
              <button className={k === 'TD' ? 'btn' : 'btn ghost'} style={big}>{SCORE_KINDS[k].label} +{SCORE_KINDS[k].points}</button></form>
          ))}
        </div>}
      </div>);
  };
  return (
    <section className="band"><div className="wrap" style={{ maxWidth: 900 }}>
      <p className="sub" style={{ margin: 0 }}><Link href={`/games/${g.id}`}>← Game page</Link> · {g.round ?? 'Game'}</p>
      <h1 style={{ fontSize: 34, margin: '6px 0' }}>Keep score: {g.away.name} at {g.home.name}</h1>
      <p style={{ fontSize: 20 }}><b>{g.status === 'SCHEDULED' ? 'Not started' : g.status === 'FINAL' ? 'Final' : `LIVE · ${periodLabel(q)}`}</b>
        <span className="sub"> · followers of both teams get an alert for kickoff, touchdowns, field goals, safeties, 2-point tries, halftime and the final</span></p>
      {g.status === 'SCHEDULED' && <form action={startGame}>{hidden}<button className="btn" style={big}>▶ Start game (kickoff)</button></form>}
      {g.status !== 'SCHEDULED' && <div className="grid2">{team('away')}{team('home')}</div>}
      {live && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
        <form action={nextPeriod}>{hidden}<button className="btn ghost" style={big}>⏱ {nextLabel}</button></form>
        <form action={endGame}>{hidden}<button className="btn" style={{ ...big, background: '#222' }}>■ End game (final)</button></form>
      </div>}
      {!!events.length && <div style={{ marginTop: 16 }}><form action={undoLast}>{hidden}<button className="btn ghost">↩ Undo last entry: {events[0].label}</button></form></div>}
      {!!events.length && <div className="card" style={{ marginTop: 16 }}><h3>Log</h3><table><tbody>{events.map((e) => (
        <tr key={e.id}><td className="sub">{periodLabel(e.quarter)}</td><td>{e.label}</td><td className="r num">{g.away.name.split(' ')[0]} {e.awayScore} – {e.homeScore} {g.home.name.split(' ')[0]}</td></tr>
      ))}</tbody></table></div>}
    </div></section>
  );
}
