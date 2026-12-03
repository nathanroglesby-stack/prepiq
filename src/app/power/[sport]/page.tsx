import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { powerRatings } from '@/lib/power';
import { SPORTS, scoreWord, type Sport } from '@/lib/sport';
import { CAP } from '@/lib/power';
import { Spark } from '@/components/PowerChart';

export const revalidate = 1800;

export async function generateMetadata({ params }: { params: Promise<{ sport: string }> }) {
  const s = (await params).sport;
  return { title: s in SPORTS ? `${SPORTS[s as Sport].label} power rankings` : 'Power rankings' };
}

export default async function Power({ params, searchParams }: { params: Promise<{ sport: string }>; searchParams: Promise<{ cls?: string; all?: string }> }) {
  const sport = (await params).sport as Sport;
  if (!(sport in SPORTS)) notFound();
  const { cls, all } = await searchParams;
  const p = await powerRatings(sport);
  const schools = new Map((await prisma.school.findMany({ where: { sport }, select: { id: true, slug: true, name: true, city: true, state: true, classification: true } })).map((s) => [s.id, s]));
  const ranked = p.now.filter((x) => x.games >= 3 && schools.get(x.id)?.state === 'FL').sort((a, b) => b.rating - a.rating);
  const classes = [...new Set(ranked.map((r) => schools.get(r.id)?.classification).filter(Boolean) as string[])].sort();
  const shown = ranked.map((r, i) => ({ ...r, rank: i + 1, s: schools.get(r.id)! })).filter((r) => !cls || r.s.classification === cls);
  const last = p.snaps[p.snaps.length - 1], before = p.snaps[p.snaps.length - 2];
  const move = (id: string) => { const a = before?.ranks[id], b = last?.ranks[id]; if (!a || !b) return null; return a - b; };
  const series = (id: string) => p.snaps.slice(-8).filter((s) => s.ratings[id] != null).map((s) => ({ t: s.t, rating: s.ratings[id] }));
  const list = all ? shown : shown.slice(0, 100);
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{SPORTS[sport].icon} {SPORTS[sport].label} · computer rankings from every final score</p><h1>PrepIQ power rankings</h1>
        <p className="note">The rating is how many {scoreWord(sport)} better than an average Florida team a team is on a neutral field: average margin of victory (capped at {CAP(sport)} per game, so running up the score doesn&apos;t help) adjusted for strength of schedule. Teams need 3 games to be ranked. Arrows compare with the week before.</p></div>
      <div className="chips">{(Object.keys(SPORTS) as Sport[]).map((s) => <Link key={s} className="chip" aria-current={s === sport} href={`/power/${s}`}>{SPORTS[s].icon} {SPORTS[s].label}</Link>)}</div>
      {!!classes.length && <div className="chips"><Link className="chip" aria-current={!cls} href={`/power/${sport}`}>All classes</Link>{classes.map((c) => <Link key={c} className="chip" aria-current={cls === c} href={`/power/${sport}?cls=${encodeURIComponent(c)}`}>{c}</Link>)}</div>}
      <div className="card scroll"><table>
        <thead><tr><th className="r">#</th><th>Team</th><th className="r">Record</th><th className="r">Rating</th><th className="r">Schedule</th><th className="r">Move</th><th>Last 8 weeks</th></tr></thead>
        <tbody>{list.map((r) => { const m = move(r.id); return <tr key={r.id}>
          <td className="r num">{r.rank}</td>
          <td><Link href={`/teams/${r.s.slug}`}><b>{r.s.name}</b></Link><div className="sub">{r.s.city}{r.s.classification ? ` · ${r.s.classification}` : ''}</div></td>
          <td className="r">{r.w}-{r.l}{r.t ? `-${r.t}` : ''}</td>
          <td className="r num">{r.rating > 0 ? '+' : ''}{r.rating.toFixed(1)}</td>
          <td className="r sub">{r.sos > 0 ? '+' : ''}{r.sos.toFixed(1)}</td>
          <td className="r">{m == null ? <span className="sub">new</span> : m > 0 ? <span style={{ color: 'var(--win)' }}>▲{m}</span> : m < 0 ? <span style={{ color: '#C8102E' }}>▼{-m}</span> : <span className="sub">–</span>}</td>
          <td><Spark points={series(r.id)} /></td>
        </tr>; })}</tbody>
      </table>
      {!all && shown.length > 100 && <p><Link className="btn ghost" href={`/power/${sport}?${cls ? `cls=${encodeURIComponent(cls)}&` : ''}all=1`}>Show all {shown.length}</Link></p>}
      {!shown.length && <p className="sub">No teams have 3 finals yet.</p>}
      </div>
    </div></section>
  );
}
