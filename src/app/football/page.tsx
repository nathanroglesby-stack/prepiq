import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON, rankedTeams, rating, recruits, splitRound, upcomingSince } from '@/lib/queries';
import { playerName } from '@/lib/names';
import { CommitTag } from '@/components/Rating';
import { TopPerformers } from '@/components/TopPerformers';
import { SponsorSpot } from '@/components/Sponsor';
import { record } from '@/lib/names';
import { Watch } from '@/components/Watch';
import LiveRefresh from '@/components/LiveRefresh';
import { periodLabel } from '@/lib/live';

export const revalidate = 60;

const ET = 'America/New_York';
const dayKey = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: ET });
const time = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ET });

export const metadata = { title: 'Florida high school football' };

export default async function FootballHome() {
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  const [liveNow, upcoming, recent, top, recs] = await Promise.all([
    prisma.game.findMany({ where: { status: 'LIVE', sport: 'football' }, include: { home: true, away: true }, orderBy: { liveUpdatedAt: 'desc' } }),
    prisma.game.findMany({ where: { sport: 'football', season: SEASON, status: 'SCHEDULED', date: { gte: upcomingSince() } }, include: { home: withSeason, away: withSeason }, orderBy: [{ date: 'asc' }, { round: 'asc' }] }),
    prisma.game.findMany({ where: { sport: 'football', season: SEASON, status: 'FINAL' }, include: { home: true, away: true }, orderBy: [{ date: 'desc' }, { round: 'asc' }], take: 24 }),
    rankedTeams({ take: 10 }),
    recruits({ take: 10 }),
  ]);
  // Feature the upcoming game between the two best-ranked teams.
  const rankOf = (g: (typeof upcoming)[number]) => (g.home.seasons[0]?.stateRank ?? 999) + (g.away.seasons[0]?.stateRank ?? 999);
  const feature = [...upcoming].sort((a, b) => rankOf(a) - rankOf(b))[0];
  const last = recent[0];
  const days = new Map<string, typeof upcoming>();
  for (const g of upcoming) { const k = dayKey(g.date); days.set(k, [...(days.get(k) ?? []), g]); }
  return (
    <>
      <section className="hero band"><div className="wrap grid2" style={{ alignItems: 'center' }}>
        <div>
          <h1>Florida high school football, every Friday</h1>
          <p>Scores, state rankings, playoff brackets, team pages and recruiting ratings for all {SEASON} Florida teams, in every county and classification.</p>
          <p><Link className="btn" href="/teams">State rankings</Link> <Link className="btn ghost" href="/playoffs">Playoffs</Link></p>
        </div>
        <div className="board" aria-label="Scoreboard">
          {last && (<>
            <div className="lab">FINAL · {last.round?.toUpperCase()} · {last.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET }).toUpperCase()}</div>
            <div className="row"><span>{last.away.name}</span><span className="sc">{last.awayScore}</span></div>
            <div className="row"><span>{last.home.name}</span><span className="sc">{last.homeScore}</span></div>
          </>)}
          {feature && (<>
            <div className="lab" style={{ marginTop: 16 }}>GAME OF THE WEEK · {feature.round?.toUpperCase()} · {feature.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).toUpperCase()}</div>
            <div className="row"><span>{feature.away.name} <small>{record(feature.away.seasons[0])}</small></span><span className="sc">–</span></div>
            <div className="row" style={{ border: 0 }}><span>{feature.home.name} <small>{record(feature.home.seasons[0])}</small></span><span className="sc">–</span></div>
          </>)}
        </div>
      </div></section>
      {!!liveNow.length && <section className="band"><div className="wrap">
        <LiveRefresh />
        <div className="card" style={{ borderTop: '6px solid #C8102E' }}><h2><span style={{ color: '#C8102E' }}>●</span> Live now ({liveNow.length})</h2>
          <div className="grid2">{liveNow.map((g) => (
            <Link key={g.id} href={`/games/${g.id}`} style={{ display: 'block', border: '1px solid var(--line)', borderRadius: 12, padding: 12, textDecoration: 'none', color: 'inherit' }}>
              <div className="sub" style={{ color: '#C8102E', fontWeight: 800 }}>LIVE · {periodLabel(g.quarter)} · {g.round ?? 'Game'}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{g.away.name}</span><span className="num">{g.awayScore}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{g.home.name}</span><span className="num">{g.homeScore}</span></div>
            </Link>))}</div>
        </div>
      </div></section>}
      <section className="band"><div className="wrap">
        <div className="card"><h2>Coming up in Florida ({upcoming.length} games)</h2>
          {upcoming.length ? [...days].map(([day, gs]) => (
            <div key={day}><h3 style={{ marginBottom: 4 }}>{day}</h3>
              <div className="scroll"><table><tbody>{gs.map((g) => {
                const { division, stage } = splitRound(g.round);
                return (<tr key={g.id}>
                  <td className="sub" style={{ whiteSpace: 'nowrap' }}>{time(g.date)}</td>
                  <td><Link href={`/teams/${g.away.slug}`}>{g.away.name}</Link> <small className="sub">{record(g.away.seasons[0])}</small> at <Link href={`/teams/${g.home.slug}`}><b>{g.home.name}</b></Link> <small className="sub">{record(g.home.seasons[0])}</small><div className="sub">{g.home.city}{g.home.county ? `, ${g.home.county} County` : ''}</div></td>
                  <td><Link href={`/playoffs?division=${encodeURIComponent(division)}`}>{division}</Link><div className="sub">{stage}</div></td>
                  <td className="r"><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status} /></td>
                </tr>);
              })}</tbody></table></div>
            </div>
          )) : <p className="sub">No games scheduled.</p>}
        </div>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card"><h2>Florida top 10</h2>
          <table><tbody>{top.rows.map((t) => (
            <tr key={t.id}><td className="num" style={{ fontSize: 22 }}>{t.stateRank}</td><td><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub">{t.school.city} · {t.school.classification ?? t.school.association}</div></td><td className="r"><b>{record(t)}</b></td></tr>
          ))}</tbody></table>
          <p><Link href="/teams">All {top.total} ranked teams →</Link></p>
        </div>
        <div className="card scroll"><h2>Latest finals</h2>
          <table><tbody>{recent.map((g) => (
            <tr key={g.id}><td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })}</td><td>{g.away.name} {g.awayScore}<br />{g.home.name} {g.homeScore}{g.overtime ? ' (OT)' : ''}</td><td className="sub">{g.round}</td></tr>
          ))}</tbody></table>
          <p><Link href="/playoffs">All playoff results →</Link></p>
        </div>
      </div></section>
      <section className="band"><div className="wrap">
        <div className="card scroll"><h2>Florida&apos;s top 10 recruits</h2>
          <table><tbody>{recs.map((p, i) => { const r = rating(p, 'INDUSTRY'); return (
            <tr key={p.id}><td className="num" style={{ fontSize: 20 }}>{i + 1}</td>
              <td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name}</Link> : p.schoolName} · Class of {p.classYear}</div></td>
              <td className="r">{r ? r.rating.toFixed(2) : ''}</td><td className="r"><CommitTag commitment={p.commitment} status={p.commitStatus} /></td></tr>); })}</tbody></table>
          <p><Link href="/recruits">Full recruiting rankings →</Link></p>
        </div>
      </div></section>
      <TopPerformers sport="football" />
      <section className="band"><div className="wrap"><SponsorSpot sport="football" /></div></section>
    </>
  );
}
