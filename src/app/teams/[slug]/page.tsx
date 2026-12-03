import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON, upcomingSince } from '@/lib/queries';
import { height, playerName, record, stars } from '@/lib/names';
import { Watch } from '@/components/Watch';
import { FollowButton } from '@/components/FollowButton';
import { SponsorSpot } from '@/components/Sponsor';
import { appearancesFor } from '@/lib/champions';
import { auth } from '@/auth';
import { canScore, periodLabel } from '@/lib/live';
import LiveRefresh from '@/components/LiveRefresh';
import { SportMarker } from '@/components/SportNav';
import type { PlayerSeasonStat } from '@prisma/client';
import { isBasketball, isSoccer, kindOf, sportLabel, SPORTS, sportOf } from '@/lib/sport';
import { powerHistory } from '@/lib/power';
import { PowerChart } from '@/components/PowerChart';
import { fanScores } from '@/lib/fans';
import { pairSlug } from '@/lib/rivalry';
import { TrackView } from '@/components/RecentTeams';

type Col = [string, (s: PlayerSeasonStat) => string | number];
const STAT_TABLES: { title: string; has: (s: PlayerSeasonStat) => boolean; sort: (s: PlayerSeasonStat) => number; cols: Col[] }[] = [
  { title: 'Passing', has: (s) => s.passAtt > 0, sort: (s) => s.passYds, cols: [['GP', (s) => s.games], ['C/Att', (s) => `${s.passComp}/${s.passAtt}`], ['Yds', (s) => s.passYds], ['TD', (s) => s.passTd], ['Int', (s) => s.passInt]] },
  { title: 'Rushing', has: (s) => s.rushAtt > 0, sort: (s) => s.rushYds, cols: [['GP', (s) => s.games], ['Car', (s) => s.rushAtt], ['Yds', (s) => s.rushYds], ['Avg', (s) => (s.rushYds / s.rushAtt).toFixed(1)], ['TD', (s) => s.rushTd]] },
  { title: 'Receiving', has: (s) => s.rec > 0, sort: (s) => s.recYds, cols: [['GP', (s) => s.games], ['Rec', (s) => s.rec], ['Yds', (s) => s.recYds], ['TD', (s) => s.recTd]] },
  { title: 'Defense', has: (s) => s.tackles > 0 || s.sacks > 0 || s.ints > 0, sort: (s) => s.tackles, cols: [['GP', (s) => s.games], ['Tackles', (s) => s.tackles], ['Sacks', (s) => s.sacks], ['Int', (s) => s.ints]] },
];
const SOCCER_TABLES: typeof STAT_TABLES = [
  { title: 'Scoring', has: (s) => s.goals > 0 || s.assists > 0 || s.shots > 0, sort: (s) => s.points * 100 + s.goals, cols: [['GP', (s) => s.games], ['G', (s) => s.goals], ['A', (s) => s.assists], ['Pts', (s) => s.points], ['Shots', (s) => s.shots || '—'], ['SOG', (s) => s.sog || '—']] },
  { title: 'Goalkeeping', has: (s) => s.saves > 0 || s.goalsAgainst > 0 || s.shutouts > 0, sort: (s) => s.saves, cols: [['GP', (s) => s.games], ['Saves', (s) => s.saves], ['GA', (s) => s.goalsAgainst], ['Save %', (s) => (s.saves + s.goalsAgainst ? (s.saves / (s.saves + s.goalsAgainst)).toFixed(3).replace(/^0/, '') : '—')], ['SO', (s) => s.shutouts]] },
];
const HOOPS_TABLES: typeof STAT_TABLES = [
  { title: 'Scoring', has: (s) => s.points > 0 || s.rebounds > 0 || s.assists > 0, sort: (s) => s.points / Math.max(1, s.games), cols: [['GP', (s) => s.games], ['PPG', (s) => (s.points / Math.max(1, s.games)).toFixed(1)], ['Pts', (s) => s.points], ['3PM', (s) => s.threes || '—'], ['RPG', (s) => (s.rebounds / Math.max(1, s.games)).toFixed(1)], ['APG', (s) => (s.assists / Math.max(1, s.games)).toFixed(1)], ['STL', (s) => s.steals || '—'], ['BLK', (s) => s.blocks || '—']] },
];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = await prisma.school.findUnique({ where: { slug: (await params).slug } });
  return { title: s ? `${s.name} ${sportLabel(s.sport).toLowerCase()}` : 'Team' };
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const school = await prisma.school.findUnique({
    where: { slug: (await params).slug },
    include: {
      seasons: { where: { season: SEASON } },
      players: { include: { stats: { where: { season: SEASON } }, ratings: { where: { service: { in: ['INDUSTRY', 'TOPDRAWER'] } } } } },
    },
  });
  if (!school) notFound();
  const games = await prisma.game.findMany({
    where: { season: SEASON, OR: [{ homeId: school.id }, { awayId: school.id }] },
    include: { home: true, away: true }, orderBy: { date: 'asc' },
  });
  const session = await auth();
  const [followers, mine] = await Promise.all([
    prisma.follow.count({ where: { schoolId: school.id } }),
    session?.user ? prisma.follow.findUnique({ where: { userId_schoolId: { userId: session.user.id, schoolId: school.id } } }) : null,
  ]);
  const since = upcomingSince();
  const soccer = isSoccer(school.sport); const hoops = isBasketball(school.sport); const kind = kindOf(school.sport);
  const siblings = await prisma.school.findMany({ where: { name: school.name, city: school.city, state: 'FL', NOT: { id: school.id } }, select: { slug: true, sport: true } });
  const scorer = await canScore(session?.user?.id, { homeId: school.id, awayId: school.id });
  const anyLive = games.some((g) => g.status === 'LIVE');
  const s = school.seasons[0];
  const finals = games.filter((g) => g.status === 'FINAL');
  const pf = finals.reduce((a, g) => a + (g.homeId === school.id ? g.homeScore! : g.awayScore!), 0);
  const pa = finals.reduce((a, g) => a + (g.homeId === school.id ? g.awayScore! : g.homeScore!), 0);
  const withStats = school.players.filter((p) => p.stats.length);
  const nextGame = games.find((g) => g.status === 'LIVE') ?? games.find((g) => g.status === 'SCHEDULED' && g.date >= since);
  const lastGame = [...games].reverse().find((g) => g.status === 'FINAL');
  const [news, allFinals, sameName] = await Promise.all([
    prisma.announcement.findMany({ where: { schoolId: school.id }, orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.game.findMany({ where: { status: 'FINAL', OR: [{ homeId: school.id }, { awayId: school.id }] }, include: { home: true, away: true } }),
    prisma.school.count({ where: { sport: 'football', state: 'FL', name: school.name } }),
  ]);
  // State title history (football) only when the name is unique among Florida teams.
  const titleGames: ReturnType<typeof appearancesFor> = school.sport === 'football' && sameName === 1 ? appearancesFor(school.name) : [];
  const [power, topFans, events, supporters] = await Promise.all([
    powerHistory(school.sport, school.id),
    fanScores({ schoolId: school.id }),
    prisma.teamEvent.findMany({ where: { schoolId: school.id, start: { gte: new Date(Date.now() - 6 * 3600_000) } }, orderBy: { start: 'asc' }, take: 8 }),
    prisma.sponsor.findMany({ where: { schoolId: school.id, active: true }, orderBy: { createdAt: 'asc' } }),
  ]);
  const ev = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const directions = school.stadiumAddress || school.stadium ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(school.stadiumAddress || `${school.stadium}, ${school.city}, FL`)}` : null;
  const h2h = new Map<string, { slug: string; name: string; w: number; l: number; t: number }>();
  for (const g of allFinals) {
    const home = g.homeId === school.id; const opp = home ? g.away : g.home;
    const us = home ? g.homeScore! : g.awayScore!, them = home ? g.awayScore! : g.homeScore!;
    const r = h2h.get(opp.id) ?? { slug: opp.slug, name: opp.name, w: 0, l: 0, t: 0 };
    if (us > them) r.w++; else if (us < them) r.l++; else r.t++;
    h2h.set(opp.id, r);
  }
  const h2hRows = [...h2h.values()].sort((a, b) => b.w + b.l + b.t - (a.w + a.l + a.t) || a.name.localeCompare(b.name));
  const num = (j: string | null) => { const n = parseInt(j ?? ''); return Number.isNaN(n) ? 999 : n; };
  const roster = [...school.players].sort((a, b) => num(a.jersey) - num(b.jersey));
  const ranked = school.players.filter((p) => p.ratings.length).sort((a, b) => b.ratings[0].rating - a.ratings[0].rating);
  return (
    <>
      <section className="hero band" style={school.colorHex ? { borderBottom: `8px solid ${school.colorHex}` } : undefined}><div className="wrap">
        <p style={{ margin: 0 }}><Link href={SPORTS[sportOf(school.sport)].home} style={{ color: '#fff', fontWeight: 700 }}>{SPORTS[sportOf(school.sport)].icon} {sportLabel(school.sport)}</Link> · {school.city}, FL{school.county ? ` · ${school.county} County` : ''} · {school.district ?? school.classification ?? school.association}{school.headCoach ? ` · Head coach ${school.headCoach}` : ''}</p>
        <h1>{school.name}{school.mascot ? ` ${school.mascot}` : ''}</h1>
        {anyLive && <LiveRefresh />}
        <SportMarker sport={school.sport} />
        {!!siblings.length && <p className="sub" style={{ color: '#D9EADF', margin: 0 }}>Also: {siblings.map((x, i) => <span key={x.slug}>{i ? ' · ' : ''}<Link style={{ color: '#fff' }} href={`/teams/${x.slug}`}>{sportLabel(x.sport)}</Link></span>)} · <Link style={{ color: '#fff' }} href={`/schools/${school.slug}`}>All sports at {school.name}</Link></p>}
        {!!titleGames.filter((t) => t.winner.replace(/^The /, '') === school.name).length && <p style={{ margin: '4px 0' }}>🏆 State champions {titleGames.filter((t) => t.winner.replace(/^The /, '') === school.name).map((t) => `${t.year} (${t.cls})`).join(', ')}</p>}
        <TrackView slug={school.slug} name={school.name} sub={`${SPORTS[sportOf(school.sport)].icon} ${sportLabel(school.sport)} · ${school.city}`} />
        {(nextGame || lastGame) && <p style={{ display: 'flex', gap: 10, flexWrap: 'wrap', maxWidth: 'none' }}>
          {lastGame && (() => { const h = lastGame.homeId === school.id; const us = h ? lastGame.homeScore! : lastGame.awayScore!, them = h ? lastGame.awayScore! : lastGame.homeScore!; return <Link className="nextup" href={`/games/${lastGame.id}`}><span>Last game</span><b>{us > them ? 'W' : us < them ? 'L' : 'T'} {us}–{them}</b><span>{h ? 'vs' : 'at'} {(h ? lastGame.away : lastGame.home).name}</span></Link>; })()}
          {nextGame && <Link className="nextup" href={`/games/${nextGame.id}`} style={nextGame.status === 'LIVE' ? { background: '#C8102E' } : undefined}><span>{nextGame.status === 'LIVE' ? '● Live now' : 'Next game'}</span><b>{nextGame.homeId === school.id ? 'vs' : 'at'} {(nextGame.homeId === school.id ? nextGame.away : nextGame.home).name}</b><span>{nextGame.status === 'LIVE' ? `${nextGame.homeId === school.id ? nextGame.homeScore : nextGame.awayScore}–${nextGame.homeId === school.id ? nextGame.awayScore : nextGame.homeScore}` : nextGame.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(', 12:00 AM', '')}</span></Link>}
        </p>}
        <p><FollowButton schoolId={school.id} following={!!mine} back={`/teams/${school.slug}`} count={followers} />{scorer && <> <Link className="btn ghost" style={{ background: '#fff' }} href={`/coach?team=${school.slug}`}>✏️ Coach tools</Link></>}</p>
        <div className="kpis">{[
          ['Record', record(s)], [kind !== 'football' ? 'PrepIQ rank' : 'State rank', s?.stateRank ? `No. ${s.stateRank}` : '—'],
          ['District', s?.districtRecord ? `${s.districtRecord}${s.districtFinish ? ` (${s.districtFinish})` : ''}` : '—'],
          [soccer ? 'Goals for / against' : 'Points for / against', finals.length ? `${pf} / ${pa}` : '—'],
        ].map(([k, v]) => <div key={k} style={{ background: '#ffffff1a', borderRadius: 12, padding: '12px 16px' }}><div style={{ fontSize: 13, color: '#D9EADF' }}>{k}</div><div className="num" style={{ fontSize: 28 }}>{v}</div></div>)}</div>
      </div></section>
      <nav className="jump" aria-label="On this page">
        <a href="#schedule">📅 Schedule</a>
        {!!withStats.length && <a href="#stats">📊 Stats</a>}
        {!!school.players.length && <a href="#roster">👥 Roster</a>}
        {!!news.length && <a href="#news">📣 News</a>}
        <a href="#power">📈 Power rating</a>
        {(!!h2hRows.length || !!titleGames.length) && <a href="#history">🏆 History</a>}
        <Link href={`/schools/${school.slug}`}>🏫 All sports</Link>
      </nav>
      <section className="band"><div className="wrap"><SponsorSpot sport={school.sport} schoolIds={[school.id]} /></div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card" id="power"><h2>PrepIQ power rating</h2>
          {power.me && power.me.games >= 3 ? <p style={{ marginTop: 0 }}><b className="num" style={{ fontSize: 28 }}>{power.me.rating > 0 ? '+' : ''}{power.me.rating.toFixed(1)}</b> · No. {power.rank} of {power.of} · schedule strength {power.me.sos > 0 ? '+' : ''}{power.me.sos.toFixed(1)}</p> : <p className="sub">Ranked after 3 final scores.</p>}
          <PowerChart points={power.series} />
          <p className="sub"><Link href={`/power/${school.sport}`}>Full power rankings →</Link></p>
        </div>
        <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          {(!!events.length || scorer) && <div className="card"><h2>📅 Team calendar</h2>
            {events.length ? <table><tbody>{events.map((e) => <tr key={e.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{ev(e.start)}</td><td><b>{e.title}</b><div className="sub">{e.kind}{e.location ? ` · ${e.location}` : ''}</div></td></tr>)}</tbody></table> : <p className="sub">No practices or events posted.</p>}
            <p className="sub">Games and events in your calendar app: <a href={`/api/teams/${school.slug}/calendar`}>subscribe</a> (copy the link into Google or Apple Calendar to keep it updated).</p></div>}
          {(school.stadium || school.stadiumAddress) && <div className="card"><h2>🏟️ {school.stadium || 'Home field'}</h2>
            {school.stadiumAddress && <p style={{ margin: 0 }}>{school.stadiumAddress}</p>}
            {school.parkingNote && <p className="sub" style={{ whiteSpace: 'pre-line' }}>Parking: {school.parkingNote}</p>}
            {directions && <p><a className="btn ghost" href={directions} target="_blank" rel="noopener">Directions</a></p>}</div>}
          {(school.donateUrl || !!supporters.length) && <div className="card"><h2>💚 Support {school.name}</h2>
            {school.boosterNote && <p style={{ whiteSpace: 'pre-line' }}>{school.boosterNote}</p>}
            {school.donateUrl && <p><a className="btn" href={school.donateUrl} target="_blank" rel="noopener">Donate to the booster club</a></p>}
            {!!supporters.length && <><h3>Team supporters</h3><div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{supporters.map((sp) => <a key={sp.id} href={sp.url} target="_blank" rel="sponsored noopener" className="sponsor">{sp.imageUrl ? <img src={sp.imageUrl} alt={sp.name} style={{ maxHeight: 36, maxWidth: 140 }} /> : <b>{sp.name}</b>}</a>)}</div></>}
            <p className="sub">Donations go straight to the school&apos;s booster club, not PrepIQ.</p></div>}
          {!!topFans.length && <div className="card"><h2>Top fans</h2><table><tbody>{topFans.slice(0, 5).map((f, i) => <tr key={f.userId}><td className="r num" style={{ width: 30 }}>{i + 1}</td><td><b>{f.name}</b> {f.badges.map((b) => <span key={b.label} title={b.label}>{b.icon}</span>)}</td><td className="r num">{f.points}</td></tr>)}</tbody></table><p className="sub">Points from this team&apos;s games. <Link href="/fans">All fans →</Link></p></div>}
          {scorer && <div className="card"><h2>Media day kit</h2><p className="sub">Schedule poster and roster graphic sized for social media.</p><p><Link className="btn ghost" href={`/teams/${school.slug}/media`}>Open media kit</Link></p></div>}
        </div>
      </div></section>
      {!!news.length && <section className="band"><div className="wrap"><div className="card" id="news"><h2>📣 Team news</h2>{news.map((n) => <div key={n.id} style={{ marginBottom: 12 }}><b>{n.title}</b> <span className="sub">· {n.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</span>{n.body && <p style={{ margin: '4px 0', whiteSpace: 'pre-line' }}>{n.body}</p>}</div>)}</div></div></section>}
      <section className="band"><div className="wrap grid2">
        <div className="card scroll" id="schedule"><h2>{kind !== 'football' ? `${SEASON}-${String(SEASON + 1).slice(2)}` : SEASON} schedule</h2>
          {games.length ? <table><thead><tr><th>Date</th><th>Opponent</th><th className="r">Result</th><th>Round</th><th></th></tr></thead><tbody>
            {games.map((g) => {
              const home = g.homeId === school.id; const opp = home ? g.away : g.home;
              const us = home ? g.homeScore : g.awayScore; const them = home ? g.awayScore : g.homeScore;
              const past = g.status !== 'FINAL' && g.date < since;
              const res = g.status === 'LIVE' ? `LIVE ${us ?? 0}–${them ?? 0} ${periodLabel(g.quarter, school.sport)}` : g.status === 'FINAL' ? `${us! > them! ? 'W' : us! < them! ? 'L' : 'T'} ${us}–${them}${g.overtime ? ' OT' : ''}` : past ? 'No score' : g.date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(/^12:00 AM$/, 'TBA');
              return <tr key={g.id}><td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</td><td>{home ? 'vs' : 'at'} <Link href={`/teams/${opp.slug}`}>{opp.name}</Link></td><td className="r"><Link href={`/games/${g.id}`}><b>{res}</b></Link></td><td className="sub">{g.round}</td><td>{(g.streamUrl || (g.status !== 'FINAL' && !past)) && <Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status === 'LIVE' ? 'SCHEDULED' : g.status} small />} {scorer && g.status !== 'FINAL' && Math.abs(g.date.getTime() - Date.now()) < 3 * 86400_000 && <Link className="watch alt sm" href={`/games/${g.id}/live`}>📋 Keep score</Link>}</td></tr>;
            })}</tbody></table> : <p className="sub">No games on file yet. Coaches can <Link href="/submit">submit scores</Link>.</p>}
        </div>
        <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          {s && (s.topPasser || s.topRusher) && !withStats.length && <div className="card"><h2>Stat leaders</h2><p>Passing: {s.topPasser ? s.topPasser.split('|')[2] + ' TD' : '—'} · Rushing: {s.topRusher ? s.topRusher.split('|')[2] + ' yds/g' : '—'}</p></div>}
          {!!ranked.length && <div className="card"><h2>Recruits</h2><table><tbody>{ranked.map((p) => <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.classYear}</div></td><td className="r">{soccer ? (p.ratings[0].stars ? <span className="stars" title="TopDrawerSoccer">{stars(p.ratings[0].stars)}</span> : <span className="sub">Not rated</span>) : p.ratings[0].rating.toFixed(2)}</td><td className="r">{p.commitment ?? <span className="sub">Uncommitted</span>}</td></tr>)}</tbody></table>{soccer && <p className="sub">Stars and commitments from TopDrawerSoccer.</p>}</div>}
        </div>
      </div></section>
      {!!withStats.length && <section className="band" id="stats"><div className="wrap">
        <h2>{kind !== 'football' ? `${SEASON}-${String(SEASON + 1).slice(2)}` : SEASON} player stats</h2>
        <div className="grid2">
          {(soccer ? SOCCER_TABLES : hoops ? HOOPS_TABLES : STAT_TABLES).map((tb) => {
            const rows = withStats.filter((p) => tb.has(p.stats[0])).sort((a, b) => tb.sort(b.stats[0]) - tb.sort(a.stats[0]));
            if (!rows.length) return null;
            return (<div className="card scroll" key={tb.title}><h3>{tb.title}</h3><table>
              <thead><tr><th>Player</th>{tb.cols.map(([h]) => <th key={h} className="r">{h}</th>)}</tr></thead>
              <tbody>{rows.map((p) => <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.jersey ? `#${p.jersey} · ` : ''}{p.position}</div></td>{tb.cols.map(([h, f]) => <td key={h} className="r">{f(p.stats[0])}</td>)}</tr>)}</tbody>
            </table></div>);
          })}
        </div>
      </div></section>}
      {!!school.players.length && <section className="band" id="roster"><div className="wrap">
        <div className="card scroll"><h2>Roster ({school.players.length})</h2><table>
          <thead><tr><th className="r">#</th><th>Player</th><th>Pos</th><th>Class</th>{!soccer && <><th>Ht</th><th className="r">Wt</th></>}</tr></thead>
          <tbody>{roster.map((p) => <tr key={p.id}><td className="r num">{p.jersey ?? ''}</td><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link></td><td>{p.position ?? ''}</td><td>{p.classYear ?? ''}</td>{!soccer && <><td>{height(p.heightIn)}</td><td className="r">{p.weightLb ?? ''}</td></>}</tr>)}</tbody>
        </table></div>
      </div></section>}
      {(!!h2hRows.length || !!titleGames.length) && <section className="band" id="history"><div className="wrap grid2">
        {!!h2hRows.length && <div className="card scroll"><h2>Record vs opponents</h2><table><tbody>{h2hRows.map((r) => <tr key={r.slug}><td><Link href={`/teams/${r.slug}`}>{r.name}</Link></td><td className="r num">{r.w}-{r.l}{r.t ? `-${r.t}` : ''}</td><td className="r"><Link className="sub" href={`/rivalries/${pairSlug(school.slug, r.slug)}`}>series</Link></td></tr>)}</tbody></table><p className="sub">Every final PrepIQ has on file.</p></div>}
        {!!titleGames.length && <div className="card"><h2>State championship games</h2><table><tbody>{titleGames.map((t) => <tr key={t.year + t.cls}><td className="sub">{t.year} · {t.cls}</td><td>{t.winner.replace(/^The /, '') === school.name ? <b>🏆 Won</b> : 'Lost'} {t.winner.replace(/^The /, '') === school.name ? `vs ${t.loser}` : `to ${t.winner}`}</td><td className="r num">{t.score}</td></tr>)}</tbody></table><p className="sub"><Link href="/champions">All state champions →</Link></p></div>}
      </div></section>}
    </>
  );
}
