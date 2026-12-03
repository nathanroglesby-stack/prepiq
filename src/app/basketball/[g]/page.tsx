import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON, rankedTeams, upcomingSince } from '@/lib/queries';
import { leaders } from '@/lib/extras';
import { playerName } from '@/lib/names';
import { record } from '@/lib/names';
import { periodLabel } from '@/lib/live';
import { basketballSport } from '@/lib/sport';
import { Watch } from '@/components/Watch';
import LiveRefresh from '@/components/LiveRefresh';
import { GenderTabs } from '@/components/GenderTabs';
import { TopPerformers } from '@/components/TopPerformers';
import { SponsorSpot } from '@/components/Sponsor';

export const revalidate = 60;
const ET = 'America/New_York';
const dayKey = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: ET });
const time = (d: Date) => { const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ET }); return t === '12:00 AM' ? 'TBA' : t; };

export async function generateMetadata({ params }: { params: Promise<{ g: string }> }) {
  const { g } = await params;
  return { title: `Florida ${g} basketball scores` };
}

export default async function BasketballHome({ params }: { params: Promise<{ g: string }> }) {
  const { g } = await params;
  const sport = basketballSport(g);
  if (!sport) notFound();
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  const weekOut = new Date(Date.now() + 7 * 86400_000);
  const [liveNow, upcoming, recent, top, playoff, scorers] = await Promise.all([
    prisma.game.findMany({ where: { sport, status: 'LIVE' }, include: { home: true, away: true }, orderBy: { liveUpdatedAt: 'desc' } }),
    prisma.game.findMany({ where: { sport, status: 'SCHEDULED', date: { gte: upcomingSince(), lte: weekOut } }, include: { home: withSeason, away: withSeason }, orderBy: { date: 'asc' } }),
    prisma.game.findMany({ where: { sport, status: 'FINAL' }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 40 }),
    rankedTeams({ sport, take: 25 }),
    prisma.game.count({ where: { sport, NOT: { round: 'Regular season' } } }),
    leaders(sport, 'points', { take: 15, perGame: true }),
  ]);
  const rankOf = (x: (typeof upcoming)[number]) => (x.home.seasons[0]?.stateRank ?? 999) + (x.away.seasons[0]?.stateRank ?? 999);
  const days = new Map<string, typeof upcoming>();
  for (const x of upcoming) { const k = dayKey(x.date); days.set(k, [...(days.get(k) ?? []), x]); }
  const finalsByDay = new Map<string, typeof recent>();
  for (const x of recent) { const k = dayKey(x.date); finalsByDay.set(k, [...(finalsByDay.get(k) ?? []), x]); }
  const label = g === 'boys' ? 'Boys' : 'Girls';
  return (
    <>
      <section className="hero band"><div className="wrap">
        <h1>Florida high school {g} basketball</h1>
        <p>Scores, schedules, rosters, player stats and PrepIQ rankings for every Florida {g} varsity basketball team, {SEASON}-{String(SEASON + 1).slice(2)} season. Follow a team for score alerts.</p>
      </div></section>
      <section className="band"><div className="wrap">
        <GenderTabs base="/basketball" g={g} sub="" icon="🏀" />
        {!playoff && <p className="sub">FHSAA district tournaments start in early February and the state playoffs run through early March; brackets will show here as they are set.</p>}
      </div></section>
      {!!liveNow.length && <section className="band"><div className="wrap">
        <LiveRefresh />
        <div className="card" style={{ borderTop: '6px solid #C8102E' }}><h2><span style={{ color: '#C8102E' }}>●</span> Live now ({liveNow.length})</h2>
          <div className="grid2">{liveNow.map((x) => (
            <Link key={x.id} href={`/games/${x.id}`} style={{ display: 'block', border: '1px solid var(--line)', borderRadius: 12, padding: 12, textDecoration: 'none', color: 'inherit' }}>
              <div className="sub" style={{ color: '#C8102E', fontWeight: 800 }}>LIVE · {periodLabel(x.quarter, sport)}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{x.away.name}</span><span className="num">{x.awayScore}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{x.home.name}</span><span className="num">{x.homeScore}</span></div>
            </Link>))}</div>
        </div>
      </div></section>}
      <section className="band"><div className="wrap grid2">
        <div className="card scroll"><h2>Coming up this week ({upcoming.length} games)</h2>
          {upcoming.length ? [...days].map(([day, gs]) => (
            <div key={day}><h3 style={{ marginBottom: 4 }}>{day}</h3>
              <table><tbody>{[...gs].sort((a, b) => a.date.getTime() - b.date.getTime() || rankOf(a) - rankOf(b)).map((x) => (
                <tr key={x.id}>
                  <td className="sub" style={{ whiteSpace: 'nowrap' }}>{time(x.date)}</td>
                  <td><Link href={`/teams/${x.away.slug}`}>{x.away.name}</Link> <small className="sub">{record(x.away.seasons[0])}</small> at <Link href={`/teams/${x.home.slug}`}><b>{x.home.name}</b></Link> <small className="sub">{record(x.home.seasons[0])}</small></td>
                  <td className="r"><Link href={`/games/${x.id}`} className="sub">Game</Link>{x.streamUrl && <> <Watch streamUrl={x.streamUrl} homeName={x.home.name} status={x.status} small /></>}</td>
                </tr>))}</tbody></table>
            </div>
          )) : <p className="sub">No games scheduled in the next 7 days.</p>}
        </div>
        <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          <div className="card"><h2>{label} top 25</h2>
            <table><tbody>{top.rows.map((t) => (
              <tr key={t.id}><td className="num" style={{ fontSize: 20 }}>{t.stateRank}</td><td><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub">{t.school.city} · {t.school.classification ?? 'Independent'}</div></td><td className="r"><b>{record(t)}</b></td></tr>
            ))}</tbody></table>
            <p><Link href={`/basketball/${g}/teams`}>All {top.total} teams →</Link></p>
            <p className="sub">PrepIQ rank comes from results this season: point margin (capped at 20) adjusted for strength of schedule.</p>
          </div>
          <div className="card scroll"><h2>Scoring leaders</h2><table>
            <thead><tr><th>#</th><th>Player</th><th className="r">PPG</th><th className="r">RPG</th><th className="r">GP</th></tr></thead>
            <tbody>{scorers.map((s, i) => <tr key={s.id}><td className="num">{i + 1}</td><td><Link href={`/players/${s.playerId}`}><b>{playerName(s.player)}</b></Link><div className="sub">{s.player.school ? <Link href={`/teams/${s.player.school.slug}`}>{s.player.school.name}</Link> : ''}{s.player.position ? ` · ${s.player.position}` : ''}</div></td><td className="r"><b>{(s.points / s.games).toFixed(1)}</b></td><td className="r">{(s.rebounds / s.games).toFixed(1)}</td><td className="r">{s.games}</td></tr>)}</tbody>
          </table><p className="sub">Minimum 3 games, from each team&apos;s MaxPreps stat book; some teams don&apos;t enter stats. <Link href={`/leaders/${sport}`}>All stat leaders →</Link></p></div>
          <div className="card scroll"><h2>Latest results</h2>
            {[...finalsByDay].map(([day, gs]) => <div key={day}><h3 style={{ marginBottom: 4 }}>{day}</h3><table><tbody>{gs.map((x) => (
              <tr key={x.id}><td><Link href={`/games/${x.id}`}>{x.away.name} {x.awayScore}, {x.home.name} {x.homeScore}{x.overtime ? ' (OT)' : ''}</Link></td></tr>
            ))}</tbody></table></div>)}
          </div>
        </div>
      </div></section>
      <TopPerformers sport={sport} />
      <section className="band"><div className="wrap"><SponsorSpot sport={sport} /></div></section>
    </>
  );
}
