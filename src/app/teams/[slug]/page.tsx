import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { playerName, record } from '@/lib/names';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = await prisma.school.findUnique({ where: { slug: (await params).slug } });
  return { title: s ? `${s.name} football` : 'Team' };
}

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const school = await prisma.school.findUnique({
    where: { slug: (await params).slug },
    include: {
      seasons: { where: { season: SEASON } },
      players: { include: { stats: { where: { season: SEASON } }, ratings: { where: { service: 'INDUSTRY' } } } },
    },
  });
  if (!school) notFound();
  const games = await prisma.game.findMany({
    where: { season: SEASON, OR: [{ homeId: school.id }, { awayId: school.id }] },
    include: { home: true, away: true }, orderBy: { date: 'asc' },
  });
  const s = school.seasons[0];
  const finals = games.filter((g) => g.status === 'FINAL');
  const pf = finals.reduce((a, g) => a + (g.homeId === school.id ? g.homeScore! : g.awayScore!), 0);
  const pa = finals.reduce((a, g) => a + (g.homeId === school.id ? g.awayScore! : g.homeScore!), 0);
  const withStats = school.players.filter((p) => p.stats.length);
  const ranked = school.players.filter((p) => p.ratings.length).sort((a, b) => b.ratings[0].rating - a.ratings[0].rating);
  return (
    <>
      <section className="hero band" style={school.colorHex ? { borderBottom: `8px solid ${school.colorHex}` } : undefined}><div className="wrap">
        <p style={{ margin: 0 }}>{school.city}, FL{school.county ? ` · ${school.county} County` : ''} · {school.district ?? school.classification ?? school.association}{school.headCoach ? ` · Head coach ${school.headCoach}` : ''}</p>
        <h1>{school.name}{school.mascot ? ` ${school.mascot}` : ''}</h1>
        <div className="kpis">{[
          ['Record', record(s)], ['State rank', s?.stateRank ? `No. ${s.stateRank}` : '—'],
          ['District', s?.districtRecord ? `${s.districtRecord}${s.districtFinish ? ` (${s.districtFinish})` : ''}` : '—'],
          ['Points for / against', finals.length ? `${pf} / ${pa}` : '—'],
        ].map(([k, v]) => <div key={k} style={{ background: '#ffffff1a', borderRadius: 12, padding: '12px 16px' }}><div style={{ fontSize: 13, color: '#D9EADF' }}>{k}</div><div className="num" style={{ fontSize: 28 }}>{v}</div></div>)}</div>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card scroll"><h2>{SEASON} schedule</h2>
          {games.length ? <table><thead><tr><th>Date</th><th>Opponent</th><th className="r">Result</th><th>Round</th></tr></thead><tbody>
            {games.map((g) => {
              const home = g.homeId === school.id; const opp = home ? g.away : g.home;
              const us = home ? g.homeScore : g.awayScore; const them = home ? g.awayScore : g.homeScore;
              const res = g.status === 'FINAL' ? `${us! > them! ? 'W' : us! < them! ? 'L' : 'T'} ${us}–${them}${g.overtime ? ' OT' : ''}` : g.date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
              return <tr key={g.id}><td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</td><td>{home ? 'vs' : 'at'} <Link href={`/teams/${opp.slug}`}>{opp.name}</Link></td><td className="r"><b>{res}</b></td><td className="sub">{g.round}</td></tr>;
            })}</tbody></table> : <p className="sub">No games on file yet. Coaches can <Link href="/submit">submit scores</Link>.</p>}
        </div>
        <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
          {s && (s.topPasser || s.topRusher) && !withStats.length && <div className="card"><h2>Stat leaders</h2><p>Passing: {s.topPasser ? s.topPasser.split('|')[2] + ' TD' : '—'} · Rushing: {s.topRusher ? s.topRusher.split('|')[2] + ' yds/g' : '—'}</p></div>}
          {!!withStats.length && <div className="card scroll"><h2>Player stats</h2><table><thead><tr><th>Player</th><th className="r">Pass yds</th><th className="r">Rush yds</th><th className="r">Rec yds</th><th className="r">TD</th></tr></thead><tbody>
            {withStats.map((p) => { const st = p.stats[0]; return <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position}{p.jersey ? ` · #${p.jersey}` : ''}</div></td><td className="r">{st.passYds || '—'}</td><td className="r">{st.rushYds || '—'}</td><td className="r">{st.recYds || '—'}</td><td className="r">{st.passTd + st.rushTd + st.recTd}</td></tr>; })}
          </tbody></table></div>}
          {!!ranked.length && <div className="card"><h2>Recruits</h2><table><tbody>{ranked.map((p) => <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.classYear}</div></td><td className="r">{p.ratings[0].rating.toFixed(2)}</td><td className="r">{p.commitment ?? <span className="sub">Uncommitted</span>}</td></tr>)}</tbody></table></div>}
        </div>
      </div></section>
    </>
  );
}
