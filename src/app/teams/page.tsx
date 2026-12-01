import Link from 'next/link';
import { rankedTeams } from '@/lib/queries';
import { leader, record } from '@/lib/names';

export const metadata = { title: 'Florida team rankings' };
const CLASSES = ['', '7A', '6A', '5A', '4A', '3A', '2A', '1A', 'SSAA', 'Independent'];

export default async function Teams({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const { rows, total } = await rankedTeams({ cls: sp.cls, county: sp.county, q: sp.q, take: 50, skip: (page - 1) * 50 });
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, page: undefined, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return '/teams?' + new URLSearchParams(pairs).toString();
  };
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{total} teams</p><h1>Florida football rankings</h1></div>
      <div className="chips">{CLASSES.map((c) => <Link key={c} className="chip" aria-current={(sp.cls ?? '') === c} href={href({ cls: c || undefined })}>{c || 'All'}</Link>)}
        <Link className="chip" aria-current={sp.county === 'Brevard'} href={href({ county: sp.county === 'Brevard' ? undefined : 'Brevard' })}>Brevard</Link></div>
      <form action="/teams" className="form" style={{ maxWidth: 420 }}>
        {sp.cls && <input type="hidden" name="cls" value={sp.cls} />}
        <label>Search school, city or coach<input name="q" defaultValue={sp.q ?? ''} /></label>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>School</th><th>Class</th><th className="r">Record</th><th>District</th><th>Head coach</th><th>Top passer</th><th>Top rusher</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id} className={t.school.county === 'Brevard' ? 'hl' : ''}>
            <td className="r num" style={{ fontSize: 20 }}>{t.stateRank ?? '—'}</td>
            <td style={{ minWidth: 190 }}><span className="sw" style={{ background: t.school.colorHex ?? '#999' }} /><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub" style={{ marginLeft: 16 }}>{t.school.city}</div></td>
            <td>{t.school.classification ?? t.school.association}</td>
            <td className="r"><b>{record(t)}</b></td>
            <td className="sub">{t.school.district}{t.districtFinish ? ` · ${t.districtFinish}` : ''}</td>
            <td>{t.school.headCoach ?? '—'}</td>
            <td>{leader(t.topPasser, ' TD')}</td>
            <td>{leader(t.topRusher, ' yds/g')}</td>
          </tr>))}
          {!rows.length && <tr><td colSpan={8}>No teams match.</td></tr>}
        </tbody></table></div>
      <p>{page > 1 && <Link href={href({ page: String(page - 1) })}>← Previous</Link>} {page * 50 < total && <Link href={href({ page: String(page + 1) })}>Next →</Link>}</p>
    </div></section>
  );
}
