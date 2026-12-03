import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON, rankedTeams, rating, recruits, topScorers, upcomingSince } from '@/lib/queries';
import { playerName, record } from '@/lib/names';
import { periodLabel } from '@/lib/live';
import { SPORTS, type Sport } from '@/lib/sport';
import LiveRefresh from '@/components/LiveRefresh';
import { TodayScores } from '@/components/TodayScores';
import { PollCard } from '@/components/PollCard';
import { auth } from '@/auth';
import { counties } from '@/lib/queries';

export const revalidate = 60;
const ET = 'America/New_York';
const SPORT_KEYS: Sport[] = ['football', 'boys-soccer', 'girls-soccer'];
const BLURB: Record<Sport, string> = {
  football: 'State championships Dec 9–12 · FHSAA, Open Division, FIT, SSAA',
  'boys-soccer': 'Regular season · districts start mid-January',
  'girls-soccer': 'Regular season · districts start mid-January',
};
const LINKS: Record<Sport, [string, string][]> = {
  football: [['/football', 'Scores'], ['/teams', 'Rankings'], ['/playoffs', 'Playoffs'], ['/recruits', 'Recruits']],
  'boys-soccer': [['/soccer/boys', 'Scores'], ['/soccer/boys/teams', 'Rankings'], ['/soccer/boys/playoffs', 'Playoffs'], ['/soccer/boys/recruits', 'Recruits']],
  'girls-soccer': [['/soccer/girls', 'Scores'], ['/soccer/girls/teams', 'Rankings'], ['/soccer/girls/playoffs', 'Playoffs'], ['/soccer/girls/recruits', 'Recruits']],
};

export default async function Home() {
  const dayStart = new Date(new Date().toLocaleDateString('en-US', { timeZone: ET }) + ' 00:00 GMT-0500');
  const dayEnd = new Date(dayStart.getTime() + 86400_000);
  const perSport = await Promise.all(SPORT_KEYS.map((sport) => Promise.all([
    rankedTeams({ sport, take: 5 }),
    prisma.game.count({ where: { sport, date: { gte: dayStart, lt: dayEnd } } }),
    prisma.game.count({ where: { sport, status: 'SCHEDULED', date: { gte: upcomingSince(), lt: new Date(Date.now() + 7 * 86400_000) } } }),
  ])));
  const countyList = await counties();
  const session = await auth();
  const polls = await prisma.poll.findMany({ include: { options: { include: { _count: { select: { votes: true } } } } }, orderBy: { createdAt: 'desc' }, take: 10 });
  const openPoll = polls.find((p) => p.closesAt.getTime() > Date.now());
  const potw = polls.find((p) => p.kind === 'POTW' && p.closesAt.getTime() <= Date.now());
  const potwWinner = potw ? [...potw.options].sort((a, b) => b._count.votes - a._count.votes)[0] : null;
  const myVote = openPoll && session?.user ? (await prisma.pollVote.findUnique({ where: { pollId_userId: { pollId: openPoll.id, userId: session.user.id } } }))?.optionId : null;
  const [live, recent, recs, boysScorers, girlsScorers, teamCounts] = await Promise.all([
    prisma.game.findMany({ where: { status: 'LIVE' }, include: { home: true, away: true }, orderBy: { liveUpdatedAt: 'desc' } }),
    prisma.game.findMany({ where: { season: SEASON, status: 'FINAL', date: { lte: new Date() } }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 12 }),
    recruits({ take: 5 }),
    topScorers('boys-soccer', 5),
    topScorers('girls-soccer', 5),
    prisma.school.groupBy({ by: ['sport'], where: { state: 'FL', seasons: { some: { season: SEASON } } }, _count: { _all: true } }),
  ]);
  const teamsIn = (s: Sport) => teamCounts.find((c) => c.sport === s)?._count._all ?? 0;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <h1>Florida high school sports</h1>
        <p>Scores, schedules, rankings, rosters, stats and recruits for {teamsIn('football') + teamsIn('boys-soccer') + teamsIn('girls-soccer')} Florida varsity teams. Pick a sport, or follow your team for live alerts.</p>
        <div className="chips">{SPORT_KEYS.map((s) => <Link key={s} className="chip" href={SPORTS[s].home} style={{ background: '#ffffff1a', color: '#fff', fontSize: 17 }}>{SPORTS[s].icon} {SPORTS[s].label}</Link>)}<Link className="chip" href="/gameday" style={{ background: 'var(--orange)', borderColor: 'var(--orange)', color: '#fff', fontSize: 17 }}>📺 Game day hub</Link></div>
        <form action="/county/go" className="form" style={{ display: 'flex', gap: 10, alignItems: 'end', maxWidth: 520, marginTop: 12 }}>
          <label style={{ flex: 1, color: '#fff' }}>Your county
            <select name="c" defaultValue=""><option value="" disabled>Pick a county…</option>{countyList.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </label>
          <button className="btn">Go</button>
        </form>
      </div></section>
      <TodayScores />
      <section className="band"><div className="wrap" style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div className="card"><h2>🎯 Pick&apos;em</h2><p>Pick this week&apos;s winners and climb the statewide leaderboard.</p><p><Link className="btn" href="/pickem">Make your picks →</Link></p>
          <p className="sub"><Link href="/predictor">Playoff predictor</Link> · <Link href="/fans">Top fans</Link> · <Link href="/power/football">Power rankings</Link> · <Link href="/rivalries">Rivalries</Link> · <Link href="/commits">Commits</Link> · <Link href="/compare">Compare players</Link> · <Link href="/champions">State champions</Link> · <Link href="/polls">Polls</Link></p></div>
        {potwWinner && potwWinner._count.votes > 0 && <div className="card"><h2>⭐ Player of the Week</h2><p style={{ fontSize: 20 }}><b>{potwWinner.playerId ? <Link href={`/players/${potwWinner.playerId}`}>{potwWinner.label}</Link> : potwWinner.label}</b></p><p className="sub">{potw!.question} · fan vote</p></div>}
        {openPoll && <PollCard poll={openPoll} myVote={myVote} signedIn={!!session?.user} />}
      </div></section>

      {!!live.length && <section className="band"><div className="wrap">
        <LiveRefresh />
        <div className="card" style={{ borderTop: '6px solid #C8102E' }}><h2><span style={{ color: '#C8102E' }}>●</span> Live now ({live.length})</h2>
          <div className="grid2">{live.map((g) => (
            <Link key={g.id} href={`/games/${g.id}`} style={{ display: 'block', border: '1px solid var(--line)', borderRadius: 12, padding: 12, textDecoration: 'none', color: 'inherit' }}>
              <div className="sub" style={{ color: '#C8102E', fontWeight: 800 }}>{SPORTS[g.sport as Sport]?.icon} {SPORTS[g.sport as Sport]?.label} · LIVE · {periodLabel(g.quarter, g.sport)}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{g.away.name}</span><span className="num">{g.awayScore}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700 }}><span>{g.home.name}</span><span className="num">{g.homeScore}</span></div>
            </Link>))}</div>
        </div>
      </div></section>}

      <section className="band"><div className="wrap">
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          {SPORT_KEYS.map((s, i) => { const [top, today, week] = perSport[i]; return (
            <div className="card" key={s} style={{ display: 'flex', flexDirection: 'column' }}>
              <Link href={SPORTS[s].home} style={{ textDecoration: 'none', color: 'inherit' }}>
                <h2 style={{ margin: 0 }}>{SPORTS[s].icon} {SPORTS[s].label}</h2>
              </Link>
              <p className="sub" style={{ marginTop: 4 }}>{BLURB[s]}</p>
              <div style={{ display: 'flex', gap: 12, margin: '4px 0 12px' }}>
                {[['Teams', teamsIn(s)], ['Today', today], ['Next 7 days', week]].map(([k, v]) => <div key={k as string} style={{ background: 'var(--bg, #f3f5f2)', borderRadius: 10, padding: '6px 12px', flex: 1 }}><div className="sub" style={{ fontSize: 12 }}>{k}</div><div className="num" style={{ fontSize: 22 }}>{v}</div></div>)}
              </div>
              <h3 style={{ margin: '0 0 4px' }}>Top 5 in Florida</h3>
              <table><tbody>{top.rows.map((t) => (
                <tr key={t.id}><td className="num" style={{ width: 28 }}>{t.stateRank}</td><td><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub">{t.school.city}{t.school.classification ? ` · ${t.school.classification}` : ''}</div></td><td className="r"><b>{record(t)}</b></td></tr>
              ))}</tbody></table>
              <div className="chips" style={{ marginTop: 'auto', paddingTop: 12 }}>{LINKS[s].map(([h, l], j) => <Link key={h} className={j ? 'chip' : 'btn'} href={h}>{l}{j ? '' : ' →'}</Link>)}</div>
            </div>); })}
        </div>
      </div></section>

      <section className="band"><div className="wrap">
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          <div className="card"><h2>🏈 Top football recruits</h2><table><tbody>{recs.map((p, i) => { const r = rating(p, 'INDUSTRY'); return (
            <tr key={p.id}><td className="num" style={{ width: 28 }}>{i + 1}</td><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.school?.name ?? p.schoolName} · {p.classYear}</div></td><td className="r sub">{p.commitment ?? 'Uncommitted'}{r ? <div>{r.rating.toFixed(2)}</div> : null}</td></tr>); })}</tbody></table>
            <p><Link href="/recruits">All recruits →</Link></p></div>
          {([['⚽ Boys soccer goal leaders', boysScorers, '/soccer/boys'], ['⚽ Girls soccer goal leaders', girlsScorers, '/soccer/girls']] as const).map(([title, list, href]) => (
            <div className="card" key={href}><h2>{title}</h2><table><tbody>{list.map((x, i) => (
              <tr key={x.id}><td className="num" style={{ width: 28 }}>{i + 1}</td><td><Link href={`/players/${x.playerId}`}><b>{playerName(x.player)}</b></Link><div className="sub">{x.player.school?.name}{x.player.position ? ` · ${x.player.position}` : ''}</div></td><td className="r"><b>{x.goals}</b> G<div className="sub">{x.assists} A</div></td></tr>
            ))}</tbody></table><p><Link href={href}>More →</Link></p></div>
          ))}
        </div>
      </div></section>

      <section className="band"><div className="wrap">
        <div className="card scroll"><h2>Latest results</h2><table><tbody>{recent.map((g) => (
          <tr key={g.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{SPORTS[g.sport as Sport]?.icon} {g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })}</td>
            <td><Link href={`/games/${g.id}`}>{g.away.name} {g.awayScore}, {g.home.name} {g.homeScore}{g.overtime ? ' (OT)' : ''}</Link></td><td className="sub">{SPORTS[g.sport as Sport]?.label} · {g.round}</td></tr>
        ))}</tbody></table></div>
      </div></section>
    </>
  );
}
