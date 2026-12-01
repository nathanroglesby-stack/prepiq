import Link from 'next/link';
import { prisma } from '@/lib/db';
import { PLAYOFF_ROUNDS, SEASON } from '@/lib/queries';

export const metadata = { title: 'Playoffs' };

export default async function Playoffs() {
  const games = (await prisma.game.findMany({ where: { season: SEASON }, include: { home: true, away: true }, orderBy: { date: 'asc' } }))
    .filter((g) => g.round && PLAYOFF_ROUNDS.test(g.round));
  const rounds = [...new Set(games.map((g) => g.round!))];
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{SEASON} FHSAA State Championship Series and other postseason games on file · home team listed second</p><h1>Playoffs</h1></div>
      <div className="grid2">{rounds.map((r) => (
        <div className="card" key={r}><h3>{r}</h3>
          {games.filter((g) => g.round === r).map((g) => {
            const fin = g.status === 'FINAL'; const homeWon = fin && g.homeScore! > g.awayScore!;
            return (<div key={g.id} style={{ border: '1px solid var(--line)', borderRadius: 10, margin: '10px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', fontWeight: fin && !homeWon ? 700 : 400 }}><Link href={`/teams/${g.away.slug}`}>{g.away.name}</Link><b>{fin ? g.awayScore : ''}</b></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderTop: '1px solid var(--line)', fontWeight: homeWon ? 700 : 400 }}><Link href={`/teams/${g.home.slug}`}>{g.home.name}</Link><b>{fin ? g.homeScore : ''}</b></div>
              {!fin && <div className="sub" style={{ padding: '0 12px 8px' }}>{g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}{g.venue ? ` · ${g.venue}` : ''}</div>}
            </div>);
          })}
        </div>))}
        {!rounds.length && <p className="sub">No playoff games on file yet.</p>}
      </div>
    </div></section>
  );
}
