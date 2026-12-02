import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { record } from '@/lib/names';
import { SEASON, upcomingSince } from '@/lib/queries';
import { Watch } from '@/components/Watch';
import { BoxTables } from '@/components/BoxTables';
import LiveRefresh from '@/components/LiveRefresh';
import { SportMarker } from '@/components/SportNav';
import { auth } from '@/auth';
import { canScore, periodLabel } from '@/lib/live';
import { isSoccer, sportLabel, SPORTS, sportOf } from '@/lib/sport';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const g = await prisma.game.findUnique({ where: { id: (await params).id }, include: { home: true, away: true } });
  return { title: g ? `${g.away.name} at ${g.home.name}` : 'Game' };
}

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  const g = await prisma.game.findUnique({
    where: { id: (await params).id },
    include: { home: withSeason, away: withSeason, playerStats: { include: { player: true } } },
  });
  if (!g) notFound();
  const session = await auth();
  const [events, scorer] = await Promise.all([
    prisma.gameEvent.findMany({ where: { gameId: g.id }, orderBy: { createdAt: 'asc' } }),
    canScore(session?.user?.id, g),
  ]);
  const live = g.status === 'LIVE';
  const soccer = isSoccer(g.sport);
  const fin = g.status === 'FINAL' || g.status === 'LIVE';
  const when = g.date.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const side = (t: typeof g.home, score: number | null, won: boolean) => (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <Link href={`/teams/${t.slug}`} style={{ color: '#fff' }}><h2 style={{ margin: 0 }}>{t.name}</h2></Link>
      <div className="sub" style={{ color: '#D9EADF' }}>{t.city}{t.state && t.state !== 'FL' ? `, ${t.state}` : ''} · {record(t.seasons[0])}</div>
      <div className="num" style={{ fontSize: 64, fontWeight: won ? 800 : 500, opacity: fin && !won ? 0.7 : 1 }}>{fin ? score : '–'}</div>
    </div>);
  const homeWon = fin && g.homeScore! > g.awayScore!; const awayWon = fin && g.awayScore! > g.homeScore!;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0, textAlign: 'center' }}><Link href={SPORTS[sportOf(g.sport)].home} style={{ color: '#fff' }}>{sportLabel(g.sport)}</Link> · {live ? <span style={{ background: '#C8102E', color: '#fff', borderRadius: 6, padding: '2px 8px', fontWeight: 800 }}>● LIVE · {periodLabel(g.quarter, g.sport)}</span> : g.status === 'FINAL' ? 'FINAL' : g.date < upcomingSince() ? 'NO SCORE REPORTED' : 'UPCOMING'} · {g.round ?? 'Game'} · {when}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12 }}>
          {side(g.away, g.awayScore, awayWon)}<div className="num" style={{ fontSize: 28 }}>at</div>{side(g.home, g.homeScore, homeWon)}
        </div>
        {(g.status === 'FINAL' ? !!g.streamUrl : live || g.date >= upcomingSince()) && <p style={{ textAlign: 'center' }}><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={live ? 'SCHEDULED' : g.status} /></p>}
        {scorer && g.status !== 'FINAL' && <p style={{ textAlign: 'center' }}><Link className="btn" href={`/games/${g.id}/live`}>📋 Keep score from the sideline</Link></p>}
        {live && <LiveRefresh />}
        <SportMarker sport={g.sport} />
      </div></section>
      {!!events.length && <section className="band"><div className="wrap"><div className="card"><h2>Scoring summary</h2><table><tbody>
        {events.filter((e) => e.type !== 'KICKOFF').map((e) => <tr key={e.id}><td className="sub" style={{ width: 50 }}>{periodLabel(e.quarter, g.sport)}</td><td>{e.type === 'SCORE' ? <b>{e.label}</b> : <i>{e.label}</i>}</td><td className="r num">{g.away.name} {e.awayScore} – {g.home.name} {e.homeScore}</td></tr>)}
      </tbody></table><p className="sub">Kept live from the sideline by the team&apos;s scorekeeper.</p></div></div></section>}
      {soccer && !events.length && <section className="band"><div className="wrap"><div className="card"><p className="sub" style={{ margin: 0 }}>Goal scorers show here when the match is scored live from the sideline on PrepIQ. Season goal and assist totals are on each team page.</p></div></div></section>}
      {!soccer && <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => (
          <div className="card" key={t.id}><h2>{t.name} box score</h2>
            <BoxTables lines={g.playerStats.filter((l) => l.schoolId === t.id)} />
          </div>
        ))}
      </div></section>}
    </>
  );
}
