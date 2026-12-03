import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON, rankedTeams, rating, recruits, topScorers, upcomingSince } from '@/lib/queries';
import { leaders } from '@/lib/extras';
import { SearchBox } from '@/components/SearchBox';
import { RecentTeams } from '@/components/RecentTeams';
import { playerName, record } from '@/lib/names';
import { periodLabel } from '@/lib/live';
import { SPORTS, SPORT_KEYS, type Sport } from '@/lib/sport';
import LiveRefresh from '@/components/LiveRefresh';
import { TodayScores } from '@/components/TodayScores';
import { PollCard } from '@/components/PollCard';
import { auth } from '@/auth';
import { counties } from '@/lib/queries';

export const revalidate = 60;
const ET = 'America/New_York';
const BLURB: Record<Sport, string> = {
  football: 'State championships Dec 9–12 · FHSAA, Open Division, FIT, SSAA',
  'boys-basketball': 'Regular season · districts start early February',
  'girls-basketball': 'Regular season · districts start early February',
  'boys-soccer': 'Regular season · districts start mid-January',
  'girls-soccer': 'Regular season · districts start mid-January',
};
const LINKS: Record<Sport, [string, string][]> = {
  football: [['/football', 'Scores'], ['/teams', 'Rankings'], ['/playoffs', 'Playoffs'], ['/recruits', 'Recruits']],
  'boys-basketball': [['/basketball/boys', 'Scores'], ['/basketball/boys/teams', 'Rankings'], ['/leaders/boys-basketball', 'Stats'], ['/basketball/boys/playoffs', 'Playoffs']],
  'girls-basketball': [['/basketball/girls', 'Scores'], ['/basketball/girls/teams', 'Rankings'], ['/leaders/girls-basketball', 'Stats'], ['/basketball/girls/playoffs', 'Playoffs']],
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
  const follows = session?.user ? await prisma.follow.findMany({ where: { userId: session.user.id }, include: { school: true }, orderBy: { createdAt: 'asc' }, take: 12 }) : [];
  const myIds = follows.map((f) => f.schoolId);
  const myGames = myIds.length ? await prisma.game.findMany({ where: { season: SEASON, OR: [{ homeId: { in: myIds } }, { awayId: { in: myIds } }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } }) : [];
  const [live, recent, recs, boysScorers, girlsScorers, teamCounts, boysHoops, girlsHoops] = await Promise.all([
    prisma.game.findMany({ where: { status: 'LIVE' }, include: { home: true, away: true }, orderBy: { liveUpdatedAt: 'desc' } }),
    prisma.game.findMany({ where: { season: SEASON, status: 'FINAL', date: { lte: new Date() } }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 12 }),
    recruits({ take: 5 }),
    topScorers('boys-soccer', 5),
    topScorers('girls-soccer', 5),
    prisma.school.groupBy({ by: ['sport'], where: { state: 'FL', seasons: { some: { season: SEASON } } }, _count: { _all: true } }),
    leaders('boys-basketball', 'points', { take: 5, perGame: true }),
    leaders('girls-basketball', 'points', { take: 5, perGame: true }),
  ]);
  const since = upcomingSince();
  const fmt = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(', 12:00 AM', '');
  const teamsIn = (s: Sport) => teamCounts.find((c) => c.sport === s)?._count._all ?? 0;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <h1>Florida high school sports</h1>
        <p style={{ margin: 0 }}>Scores, rankings, rosters and stats for {SPORT_KEYS.reduce((n, s) => n + teamsIn(s), 0).toLocaleString()} Florida varsity teams in football, basketball and soccer.</p>
        <SearchBox big placeholder="Find your team or a player…" />
        <div className="chips">{SPORT_KEYS.map((s) => <Link key={s} className="chip" href={SPORTS[s].home} style={{ background: '#ffffff1a', color: '#fff', fontSize: 16 }}>{SPORTS[s].icon} {SPORTS[s].label}</Link>)}<Link className="chip" href="/gameday" style={{ background: 'var(--orange)', borderColor: 'var(--orange)', color: '#fff', fontSize: 16 }}>📺 Today&apos;s games</Link></div>
        <RecentTeams />
        <form action="/county/go" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="sub" style={{ color: '#D9EADF' }}>Or see everything in your county:</span>
          <select name="c" defaultValue="" style={{ width: 'auto', minWidth: 200 }} aria-label="County"><option value="" disabled>Pick a county…</option>{countyList.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <button className="btn">Go</button>
        </form>
      </div></section>
      {!!follows.length && <section className="band"><div className="wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}><h2>⭐ My teams</h2><Link href="/following">Manage →</Link></div>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>{follows.map(({ school: t }) => {
          const mine = myGames.filter((g) => g.homeId === t.id || g.awayId === t.id);
          const next = mine.find((g) => g.status === 'LIVE') ?? mine.find((g) => g.status === 'SCHEDULED' && g.date >= since);
          const last = [...mine].reverse().find((g) => g.status === 'FINAL');
          const opp = (g: (typeof mine)[number]) => `${g.homeId === t.id ? 'vs' : 'at'} ${(g.homeId === t.id ? g.away : g.home).name}`;
          const res = (g: (typeof mine)[number]) => { const h = g.homeId === t.id; const us = h ? g.homeScore! : g.awayScore!, them = h ? g.awayScore! : g.homeScore!; return `${us > them ? 'W' : us < them ? 'L' : 'T'} ${us}–${them}`; };
          return <div className="card" key={t.id} style={{ padding: 14 }}>
            <Link href={`/teams/${t.slug}`} style={{ textDecoration: 'none' }}><b style={{ fontSize: 18 }}>{SPORTS[t.sport as Sport]?.icon} {t.name}</b></Link>
            {last && <div><Link href={`/games/${last.id}`}><b>{res(last)}</b></Link> <span className="sub">{opp(last)}</span></div>}
            {next ? <div><Link href={`/games/${next.id}`}><b style={{ color: next.status === 'LIVE' ? '#C8102E' : undefined }}>{next.status === 'LIVE' ? '● LIVE' : 'Next'}</b></Link> <span className="sub">{opp(next)}{next.status === 'LIVE' ? '' : ` · ${fmt(next.date)}`}</span></div> : <div className="sub">No upcoming games</div>}
          </div>; })}</div>
      </div></section>}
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
          {([['🏀 Boys basketball scoring leaders', boysHoops, '/leaders/boys-basketball'], ['🏀 Girls basketball scoring leaders', girlsHoops, '/leaders/girls-basketball']] as const).map(([title, list, href]) => !!list.length && (
            <div className="card" key={href}><h2>{title}</h2><table><tbody>{list.map((x, i) => (
              <tr key={x.id}><td className="num" style={{ width: 28 }}>{i + 1}</td><td><Link href={`/players/${x.playerId}`}><b>{playerName(x.player)}</b></Link><div className="sub">{x.player.school?.name}{x.player.position ? ` · ${x.player.position}` : ''}</div></td><td className="r"><b>{(x.points / x.games).toFixed(1)}</b> PPG<div className="sub">{x.games} games</div></td></tr>
            ))}</tbody></table><p><Link href={href}>More →</Link></p></div>
          ))}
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
