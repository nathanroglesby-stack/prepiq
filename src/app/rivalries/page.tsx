import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { featuredRivalries, pairSlug } from '@/lib/rivalry';
import { SPORTS, sportOf } from '@/lib/sport';

export const metadata = { title: 'Rivalries' };
export const revalidate = 1800;

export default async function Rivalries({ searchParams }: { searchParams: Promise<{ sport?: string; a?: string; b?: string }> }) {
  const sp = await searchParams;
  const sport = sportOf(sp.sport);
  if (sp.a && sp.b) {
    const find = (q: string) => prisma.school.findFirst({ where: { sport, OR: [{ slug: q }, { name: { equals: q.trim(), mode: 'insensitive' } }] } });
    const [a, b] = await Promise.all([find(sp.a), find(sp.b)]);
    if (a && b && a.id !== b.id) redirect(`/rivalries/${pairSlug(a.slug, b.slug)}`);
  }
  const { repeat, ranked } = await featuredRivalries(sport);
  const teams = await prisma.school.findMany({ where: { sport, state: 'FL' }, select: { slug: true, name: true, city: true }, orderBy: { name: 'asc' } });
  const row = (p: (typeof repeat)[number]) => <tr key={p.slug}><td><Link href={`/rivalries/${p.slug}`}><b>{p.a.name}</b> vs <b>{p.b.name}</b></Link></td><td className="r sub">{p.n} meeting{p.n > 1 ? 's' : ''}</td></tr>;
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">Head-to-head series, last meetings and biggest wins</p><h1>Rivalries</h1></div>
      <div className="chips">{(Object.keys(SPORTS) as (keyof typeof SPORTS)[]).map((s) => <Link key={s} className="chip" aria-current={s === sport} href={`/rivalries?sport=${s}`}>{SPORTS[s].icon} {SPORTS[s].label}</Link>)}</div>
      <div className="card"><h2>Look up a matchup</h2>
        <form action="/rivalries" className="form" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', maxWidth: 'none' }}>
          <input type="hidden" name="sport" value={sport} />
          <label style={{ flex: 1, minWidth: 220 }}>Team<input name="a" list="teams" required defaultValue={sp.a ?? ''} /></label>
          <label style={{ flex: 1, minWidth: 220 }}>Opponent<input name="b" list="teams" required defaultValue={sp.b ?? ''} /></label>
          <datalist id="teams">{teams.map((t) => <option key={t.slug} value={t.slug}>{t.name} ({t.city})</option>)}</datalist>
          <button className="btn">Show series</button>
        </form>
        {sp.a && sp.b && <p className="err">Couldn&apos;t find both teams. Pick them from the list.</p>}
      </div>
      <div className="grid2">
        <div className="card scroll"><h2>Met more than once</h2>{repeat.length ? <table><tbody>{repeat.map(row)}</tbody></table> : <p className="sub">No repeat matchups yet.</p>}</div>
        <div className="card scroll"><h2>Biggest matchups</h2><p className="sub" style={{ marginTop: 0 }}>Games between two highly ranked teams.</p>{ranked.length ? <table><tbody>{ranked.map(row)}</tbody></table> : <p className="sub">None yet.</p>}</div>
      </div>
      <p className="note">PrepIQ has every result from the current season, plus Florida football state championship games from 2015 on. Older meetings will appear as more seasons are added.</p>
    </div></section>
  );
}
