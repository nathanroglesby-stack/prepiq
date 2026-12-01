import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON, rankedTeams } from '@/lib/queries';
import { record } from '@/lib/names';

export const revalidate = 300;

export default async function Home() {
  const [upcoming, recent, top] = await Promise.all([
    prisma.game.findMany({ where: { season: SEASON, status: 'SCHEDULED' }, include: { home: { include: { seasons: { where: { season: SEASON } } } }, away: { include: { seasons: { where: { season: SEASON } } } } }, orderBy: { date: 'asc' }, take: 4 }),
    prisma.game.findMany({ where: { season: SEASON, status: 'FINAL' }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 8 }),
    rankedTeams({ take: 10 }),
  ]);
  const feature = upcoming[0];
  const last = recent[0];
  return (
    <>
      <section className="hero band"><div className="wrap grid2" style={{ alignItems: 'center' }}>
        <div>
          <h1>Florida high school football, every Friday</h1>
          <p>Scores, state rankings, playoff brackets, team pages and recruiting ratings for {SEASON}.</p>
          <p><Link className="btn" href="/teams">State rankings</Link> <Link className="btn ghost" href="/playoffs">Playoffs</Link></p>
        </div>
        <div className="board" aria-label="Scoreboard">
          {last && (<>
            <div className="lab">FINAL · {last.round?.toUpperCase()} · {last.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).toUpperCase()}</div>
            <div className="row"><span>{last.away.name}</span><span className="sc">{last.awayScore}</span></div>
            <div className="row"><span>{last.home.name}</span><span className="sc">{last.homeScore}</span></div>
          </>)}
          {feature && (<>
            <div className="lab" style={{ marginTop: 16 }}>NEXT · {feature.round?.toUpperCase()} · {feature.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).toUpperCase()}</div>
            <div className="row"><span>{feature.away.name} <small>{record(feature.away.seasons[0])}</small></span><span className="sc">–</span></div>
            <div className="row" style={{ border: 0 }}><span>{feature.home.name} <small>{record(feature.home.seasons[0])}</small></span><span className="sc">–</span></div>
          </>)}
        </div>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card"><h2>Coming up</h2>
          {upcoming.length ? upcoming.map((g) => (
            <p key={g.id}><b>{g.away.name} at {g.home.name}</b><br /><span className="sub">{g.round} · {g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}{g.venue ? ` · ${g.venue}` : ''}</span></p>
          )) : <p className="sub">No games scheduled.</p>}
        </div>
        <div className="card"><h2>Florida top 10</h2>
          <table><tbody>{top.rows.map((t) => (
            <tr key={t.id}><td className="num" style={{ fontSize: 22 }}>{t.stateRank}</td><td><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub">{t.school.city} · {t.school.classification ?? t.school.association}</div></td><td className="r"><b>{record(t)}</b></td></tr>
          ))}</tbody></table>
          <p><Link href="/teams">All teams →</Link></p>
        </div>
        <div className="card"><h2>Latest finals</h2>
          <table><tbody>{recent.map((g) => (
            <tr key={g.id}><td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</td><td>{g.away.name} {g.awayScore}<br />{g.home.name} {g.homeScore}{g.overtime ? ' (OT)' : ''}</td><td className="sub">{g.round}</td></tr>
          ))}</tbody></table>
        </div>
      </div></section>
    </>
  );
}
