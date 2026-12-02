import Link from 'next/link';
import { prisma } from '@/lib/db';
import { playerName, stars } from '@/lib/names';
import { SPORTS, type Sport } from '@/lib/sport';

export const metadata = { title: 'College commitments' };
const KEYS: Sport[] = ['football', 'boys-soccer', 'girls-soccer'];

export default async function Commits({ searchParams }: { searchParams: Promise<{ sport?: string; college?: string; view?: string }> }) {
  const sp = await searchParams;
  const sport: Sport = KEYS.includes(sp.sport as Sport) ? (sp.sport as Sport) : 'football';
  const signing = sp.view === 'signed';
  const players = await prisma.player.findMany({
    where: { sport, commitment: { not: null }, ...(signing ? { commitStatus: 'Signed' } : { NOT: { commitStatus: 'Decommitted' } }), ...(sp.college ? { commitment: sp.college } : {}) },
    include: { school: true, ratings: true }, orderBy: [{ classYear: 'asc' }, { lastName: 'asc' }],
  });
  const byCollege = new Map<string, typeof players>();
  for (const p of players) byCollege.set(p.commitment!, [...(byCollege.get(p.commitment!) ?? []), p]);
  const colleges = [...byCollege.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const best = (p: (typeof players)[number]) => p.ratings.find((r) => r.service === (sport === 'football' ? 'INDUSTRY' : 'TOPDRAWER'));
  const href = (o: Record<string, string | undefined>) => { const m: Record<string, string | undefined> = { ...sp, ...o }; const q = new URLSearchParams(Object.entries(m).filter(([, v]) => v) as [string, string][]); return `/commits?${q}`; };
  return (
    <section className="band"><div className="wrap">
      <h1>{signing ? 'Signing day tracker' : 'College commitment tracker'}</h1>
      <p className="sub">{players.length} Florida {SPORTS[sport].label.toLowerCase()} players{sp.college ? ` committed to ${sp.college}` : signing ? ' who have signed' : ' committed'}{!sp.college && ` · ${colleges.length} colleges`}</p>
      <div className="chips">{KEYS.map((k) => <Link key={k} className="chip" aria-current={k === sport} href={href({ sport: k, college: undefined })}>{SPORTS[k].icon} {SPORTS[k].label}</Link>)}</div>
      <div className="chips"><Link className="chip" aria-current={!signing} href={href({ view: undefined })}>Commitments</Link><Link className="chip" aria-current={signing} href={href({ view: 'signed' })}>✍️ Signed</Link>{sp.college && <Link className="chip" href={href({ college: undefined })}>← All colleges</Link>}</div>
      {!sp.college && <div className="card"><h2>By college</h2><div className="chips">{colleges.map(([c, ps]) => <Link key={c} className="chip" href={href({ college: c })}>{c} <b>{ps.length}</b></Link>)}</div>{!colleges.length && <p className="sub">{signing ? 'No signings recorded yet. Players, families or coaches can mark a signing from the player page.' : 'No commitments yet.'}</p>}</div>}
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th>Player</th><th>Class</th><th>Pos</th><th>High school</th><th>Rating</th><th>College</th></tr></thead>
        <tbody>{players.map((p) => { const r = best(p); return (
          <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link></td><td>{p.classYear}</td><td>{p.position}</td>
            <td>{p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name}</Link> : <span className="sub">{p.schoolName}</span>}</td>
            <td>{r ? (sport === 'football' ? r.rating.toFixed(2) : <span className="stars">{stars(r.stars)}</span>) : <span className="sub">—</span>}</td>
            <td><Link href={href({ college: p.commitment! })}><b>{p.commitment}</b></Link>{p.commitStatus === 'Signed' && <span className="sub"> · ✍️ signed</span>}</td></tr>); })}</tbody></table></div>
    </div></section>
  );
}
