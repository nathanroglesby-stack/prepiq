import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { record } from '@/lib/names';
import { basketballSport } from '@/lib/sport';
import { Watch } from '@/components/Watch';
import { GenderTabs } from '@/components/GenderTabs';

const ET = 'America/New_York';
const CLASSES = ['7A', '6A', '5A', '4A', '3A', '2A', '1A'];

export async function generateMetadata({ params }: { params: Promise<{ g: string }> }) {
  return { title: `Florida ${(await params).g} basketball playoffs` };
}

export default async function BasketballPlayoffs({ params, searchParams }: { params: Promise<{ g: string }>; searchParams: Promise<{ division?: string }> }) {
  const { g } = await params; const { division: pick } = await searchParams;
  const sport = basketballSport(g);
  if (!sport) notFound();
  const shown = pick && CLASSES.includes(pick) ? [pick] : CLASSES;
  const [games, teams] = await Promise.all([
    prisma.game.findMany({ where: { sport, season: SEASON, NOT: { round: 'Regular season' } }, include: { home: true, away: true }, orderBy: { date: 'asc' } }),
    prisma.teamSeason.findMany({ where: { season: SEASON, school: { sport, classification: { in: shown }, district: { not: null } } }, include: { school: true } }),
  ]);
  // Playoff picture: each district's current leader (district record, then PrepIQ rank).
  const pct = (r: string | null) => { const [w = 0, l = 0, t = 0] = (r ?? '').split('-').map(Number); return w + l + t ? (w + t / 2) / (w + l + t) : -1; };
  const byDistrict = new Map<string, typeof teams>();
  for (const t of teams) byDistrict.set(t.school.district!, [...(byDistrict.get(t.school.district!) ?? []), t]);
  const leaders = [...byDistrict.entries()].map(([d, ts]) => [d, [...ts].sort((a, b) => pct(b.districtRecord) - pct(a.districtRecord) || (a.stateRank ?? 9999) - (b.stateRank ?? 9999))] as const)
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  const upcoming = games.filter((x) => x.status !== 'FINAL');
  return (
    <section className="band"><div className="wrap">
      <GenderTabs base="/basketball" g={g} sub="/playoffs" icon="🏀" />
      <div><p className="sub">{SEASON}-{String(SEASON + 1).slice(2)} FHSAA {g} basketball state series · Classes 1A–7A · home team listed second</p><h1>Playoffs</h1>
        <p className="sub">Most FHSAA playoff games stream live on NFHS Network (subscription required).</p></div>
      <div className="chips">
        <Link className="chip" aria-current={!pick} href={`/basketball/${g}/playoffs`}>All classes</Link>
        {CLASSES.map((d) => <Link key={d} className="chip" aria-current={pick === d} href={`/basketball/${g}/playoffs?division=${d}`}>{d}</Link>)}
      </div>

      {!!upcoming.length && <div className="card scroll"><h2>Still to play</h2><table><tbody>
        {upcoming.map((x) => <tr key={x.id}>
          <td className="sub" style={{ whiteSpace: 'nowrap' }}>{x.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET })}</td>
          <td><Link href={`/teams/${x.away.slug}`}>{x.away.name}</Link> at <Link href={`/teams/${x.home.slug}`}><b>{x.home.name}</b></Link></td>
          <td className="sub">{x.round}</td>
          <td className="r"><Watch streamUrl={x.streamUrl} homeName={x.home.name} status={x.status} /></td>
        </tr>)}
      </tbody></table></div>}

      {!games.length && <div className="card"><h2>How the state series works</h2>
        <p>The postseason hasn&apos;t started yet. Every district plays a tournament in early February; district champions and runners-up advance to regional quarterfinals, semifinals and finals in mid-to-late February, and the four regional champions in each class meet at the state semifinals and championship (the Final Four) in early March.</p>
        <p className="sub">The FHSAA hasn&apos;t posted the 2026-27 basketball bracket dates yet; brackets and results will appear here automatically once games are scheduled. Until then, the playoff picture below shows each district&apos;s current leader.</p>
      </div>}

      {shown.map((d) => {
        const dg = games.filter((x) => (x.round ?? '').startsWith(d + ' ') || (x.home.classification === d && x.round !== 'Regular season'));
        const stages = [...new Set(dg.map((x) => x.round ?? ''))];
        const dl = leaders.filter(([dist]) => dist.startsWith(d + ' '));
        if (!dg.length && !dl.length) return null;
        return (
          <div key={d}><h2 style={{ marginTop: 28 }}>Class {d}</h2>
            {!!dg.length && <div className="grid2">{stages.map((st) => (
              <div className="card" key={st}><h3>{st}</h3><table><tbody>{dg.filter((x) => x.round === st).map((x) => (
                <tr key={x.id}><td><Link href={`/games/${x.id}`}>{x.away.name} {x.status === 'FINAL' ? x.awayScore : ''} at {x.home.name} {x.status === 'FINAL' ? x.homeScore : ''}</Link></td></tr>
              ))}</tbody></table></div>
            ))}</div>}
            {!!dl.length && <div className="card scroll"><h3>Playoff picture: district leaders</h3><table>
              <thead><tr><th>District</th><th>Leader</th><th className="r">Overall</th><th className="r">District</th><th>Next in line</th></tr></thead>
              <tbody>{dl.map(([dist, ts]) => (
                <tr key={dist}><td className="sub">{dist}</td>
                  <td><Link href={`/teams/${ts[0].school.slug}`}><b>{ts[0].school.name}</b></Link>{ts[0].stateRank ? <span className="sub"> · No. {ts[0].stateRank}</span> : null}</td>
                  <td className="r">{record(ts[0])}</td><td className="r">{ts[0].districtRecord ?? '—'}</td>
                  <td className="sub">{ts.slice(1, 3).map((t, i) => <span key={t.id}>{i ? ', ' : ''}<Link href={`/teams/${t.school.slug}`}>{t.school.name}</Link> ({t.districtRecord ?? record(t)})</span>)}</td></tr>
              ))}</tbody></table></div>}
          </div>
        );
      })}
    </div></section>
  );
}
