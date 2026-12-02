import Link from 'next/link';
import { prisma } from '@/lib/db';
import { DIVISIONS, PLAYOFF_ROUNDS, SEASON, splitRound, upcomingSince } from '@/lib/queries';
import { Watch } from '@/components/Watch';

export const metadata = { title: 'Playoffs' };

const ET = 'America/New_York';
/* Championship games whose teams are not set yet (winners of the semifinals). Times are Eastern. */
const FINALS: Record<string, [string, string]> = {
  '1A': ['2026-12-09T19:00', 'gamcb915c7ea5'], '2A': ['2026-12-10T12:30', 'gamb4fed1b633'], '4A': ['2026-12-10T19:30', 'gamf5a13fd5f3'],
  '3A': ['2026-12-11T12:30', 'gam2c3c19fb67'], '6A': ['2026-12-11T19:30', 'gam1bdf8c2081'], '5A': ['2026-12-12T12:30', 'gam330372f572'],
  'Open Division': ['2026-12-12T19:30', 'gam33ce081f0e'],
};
const finalUrl = (d: string) => `https://www.nfhsnetwork.com/events/fhsaa/${FINALS[d][1]}`;
const fmtFinal = (s: string) => {
  const [d, t] = s.split('T'); const [y, m, day] = d.split('-').map(Number); const [h, min] = t.split(':').map(Number);
  const date = new Date(Date.UTC(y, m - 1, day, h + 5, min));
  return date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET });
};

export default async function Playoffs({ searchParams }: { searchParams: Promise<{ division?: string }> }) {
  const { division: pick } = await searchParams;
  const games = (await prisma.game.findMany({ where: { season: SEASON, sport: 'football' }, include: { home: true, away: true }, orderBy: [{ date: 'asc' }] }))
    .filter((g) => g.round && PLAYOFF_ROUNDS.test(g.round))
    .map((g) => ({ ...g, ...splitRound(g.round) }));
  const present = DIVISIONS.filter((d) => games.some((g) => g.division === d));
  const shown = pick && present.includes(pick) ? [pick] : present;
  const since = upcomingSince();
  const upcoming = games.filter((g) => ((g.status === 'SCHEDULED' && g.date >= since) || g.status === 'LIVE') && shown.includes(g.division));
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{SEASON} FHSAA State Championship Series, Open Division, FIT, Independent League and SSAA playoffs · home team listed second</p><h1>Playoffs</h1><p className="sub">Most FHSAA playoff games stream live on NFHS Network (subscription required).</p></div>
      <div className="chips">
        <Link className="chip" aria-current={!pick} href="/playoffs">All divisions</Link>
        {present.map((d) => <Link key={d} className="chip" aria-current={pick === d} href={`/playoffs?division=${encodeURIComponent(d)}`}>{d}</Link>)}
      </div>

      {!!upcoming.length && <div className="card scroll"><h2>Still to play</h2><table><tbody>
        {upcoming.map((g) => <tr key={g.id}>
          <td className="sub" style={{ whiteSpace: 'nowrap' }}>{g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET })}</td>
          <td><Link href={`/teams/${g.away.slug}`}>{g.away.name}</Link> at <Link href={`/teams/${g.home.slug}`}><b>{g.home.name}</b></Link><div className="sub">{g.home.city}{g.home.county ? `, ${g.home.county} County` : ''}</div></td>
          <td><b>{g.division}</b><div className="sub">{g.stage}</div></td>
          <td className="r"><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status} /></td>
        </tr>)}
        {shown.filter((d) => FINALS[d]).map((d) => <tr key={'f' + d}>
          <td className="sub" style={{ whiteSpace: 'nowrap' }}>{fmtFinal(FINALS[d][0])}</td>
          <td className="sub">Semifinal winners</td>
          <td><b>{d}</b><div className="sub">State Championship</div></td>
          <td className="r"><Watch streamUrl={finalUrl(d)} homeName={d} status="SCHEDULED" /></td>
        </tr>)}
      </tbody></table></div>}

      {shown.map((d) => {
        const dg = games.filter((g) => g.division === d);
        const stages = [...new Set(dg.map((g) => g.stage))];
        return (
          <div key={d}><h2 style={{ marginTop: 28 }}>{d}</h2>
            <div className="grid2">{stages.map((st) => (
              <div className="card" key={st}><h3>{st}</h3>
                {dg.filter((g) => g.stage === st).map((g) => {
                  const fin = g.status === 'FINAL'; const homeWon = fin && g.homeScore! > g.awayScore!;
                  return (<div key={g.id} style={{ border: '1px solid var(--line)', borderRadius: 10, margin: '10px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', fontWeight: fin && !homeWon ? 700 : 400 }}><Link href={`/teams/${g.away.slug}`}>{g.away.name}</Link><b>{fin ? g.awayScore : ''}</b></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderTop: '1px solid var(--line)', fontWeight: homeWon ? 700 : 400 }}><Link href={`/teams/${g.home.slug}`}>{g.home.name}</Link><b>{fin ? g.homeScore : ''}</b></div>
                    <div className="sub" style={{ padding: '0 12px 8px' }}>{fin ? g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET }) : g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET })}{g.venue ? ` · ${g.venue}` : ''}
                      {(g.streamUrl || !fin) && <div style={{ marginTop: 6 }}><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status} small /></div>}</div>
                  </div>);
                })}
              </div>))}
            </div>
          </div>
        );
      })}
      {!games.length && <p className="sub">No playoff games on file yet.</p>}
    </div></section>
  );
}
