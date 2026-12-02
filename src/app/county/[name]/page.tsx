import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON, upcomingSince } from '@/lib/queries';
import { record } from '@/lib/names';
import { periodLabel } from '@/lib/live';
import { ET } from '@/lib/extras';
import { SPORTS, type Sport } from '@/lib/sport';

const KEYS: Sport[] = ['football', 'boys-soccer', 'girls-soccer'];

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }) {
  return { title: `${decodeURIComponent((await params).name)} County` };
}

export default async function County({ params }: { params: Promise<{ name: string }> }) {
  const county = decodeURIComponent((await params).name);
  const teams = await prisma.school.findMany({ where: { county, state: 'FL' }, include: { seasons: { where: { season: SEASON } } }, orderBy: { name: 'asc' } });
  if (!teams.length) notFound();
  const ids = teams.map((t) => t.id);
  const inCounty = { OR: [{ homeId: { in: ids } }, { awayId: { in: ids } }] };
  const [upcoming, recent] = await Promise.all([
    prisma.game.findMany({ where: { ...inCounty, status: { in: ['SCHEDULED', 'LIVE'] }, date: { gte: upcomingSince(), lte: new Date(Date.now() + 7 * 86400_000) } }, include: { home: true, away: true }, orderBy: { date: 'asc' }, take: 120 }),
    prisma.game.findMany({ where: { ...inCounty, status: 'FINAL' }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 40 }),
  ]);
  const when = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(', 12:00 AM', '');
  return (
    <>
      <section className="hero band"><div className="wrap"><h1>{county} County</h1><p>{teams.length} teams across football and soccer. <Link href="/county" style={{ color: '#fff' }}>Change county</Link></p></div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card scroll"><h2>Next 7 days ({upcoming.length})</h2><table><tbody>{upcoming.map((g) => (
          <tr key={g.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{SPORTS[g.sport as Sport]?.icon} {g.status === 'LIVE' ? <b style={{ color: '#C8102E' }}>LIVE {periodLabel(g.quarter, g.sport)}</b> : when(g.date)}</td>
            <td><Link href={`/games/${g.id}`}>{g.away.name}{g.status === 'LIVE' ? ` ${g.awayScore}` : ''} at {g.home.name}{g.status === 'LIVE' ? ` ${g.homeScore}` : ''}</Link></td></tr>
        ))}</tbody></table>{!upcoming.length && <p className="sub">Nothing scheduled this week.</p>}</div>
        <div className="card scroll"><h2>Latest results</h2><table><tbody>{recent.map((g) => (
          <tr key={g.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{SPORTS[g.sport as Sport]?.icon} {g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })}</td>
            <td><Link href={`/games/${g.id}`}>{g.away.name} {g.awayScore}, {g.home.name} {g.homeScore}</Link></td></tr>
        ))}</tbody></table></div>
      </div></section>
      <section className="band"><div className="wrap" style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {KEYS.map((s) => { const ts = teams.filter((t) => t.sport === s).sort((a, b) => (a.seasons[0]?.stateRank ?? 9999) - (b.seasons[0]?.stateRank ?? 9999)); return !!ts.length && (
          <div className="card" key={s}><h2>{SPORTS[s].icon} {SPORTS[s].label}</h2><table><tbody>{ts.map((t) => (
            <tr key={t.id}><td><Link href={`/teams/${t.slug}`}><b>{t.name}</b></Link><div className="sub">{t.city} · {t.classification ?? 'Independent'}</div></td><td className="r">{record(t.seasons[0])}{t.seasons[0]?.stateRank ? <div className="sub">No. {t.seasons[0].stateRank}</div> : null}</td></tr>
          ))}</tbody></table></div>); })}
      </div></section>
    </>
  );
}
