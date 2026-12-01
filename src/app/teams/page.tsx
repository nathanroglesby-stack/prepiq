import Link from 'next/link';
import { counties, rankedTeams } from '@/lib/queries';
import { leader, record } from '@/lib/names';

export const metadata = { title: 'Florida team rankings' };
const CLASSES = ['', '6A', '5A', '4A', '3A', '2A', '1A', 'SSAA', 'Independent'];

export default async function Teams({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const [{ rows, total }, countyList] = await Promise.all([
    rankedTeams({ cls: sp.cls, county: sp.county, q: sp.q, take: 50, skip: (page - 1) * 50 }),
    counties(),
  ]);
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, page: undefined, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return '/teams?' + new URLSearchParams(pairs).toString();
  };
  const scope = [sp.cls, sp.county ? `${sp.county} County` : ''].filter(Boolean).join(' · ');
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{total} teams{scope ? ` · ${scope}` : ' statewide'}</p><h1>Florida football rankings</h1></div>
      <div className="chips">{CLASSES.map((c) => <Link key={c} className="chip" aria-current={(sp.cls ?? '') === c} href={href({ cls: c || undefined })}>{c || 'All classes'}</Link>)}</div>
      <form action="/teams" className="form" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', maxWidth: 760 }}>
        {sp.cls && <input type="hidden" name="cls" value={sp.cls} />}
        <label style={{ flex: '1 1 220px' }}>County
          <select name="county" defaultValue={sp.county ?? ''}>
            <option value="">All 67 counties</option>
            {countyList.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label style={{ flex: '2 1 280px' }}>Search school, city or coach<input name="q" defaultValue={sp.q ?? ''} /></label>
        <button className="btn">Apply</button>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>School</th><th>County</th><th>Class</th><th className="r">Record</th><th>District</th><th>Head coach</th><th>Top passer</th><th>Top rusher</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id}>
            <td className="r num" style={{ fontSize: 20 }}>{t.stateRank ?? '—'}</td>
            <td style={{ minWidth: 190 }}><span className="sw" style={{ background: t.school.colorHex ?? '#999' }} /><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub" style={{ marginLeft: 16 }}>{t.school.city}</div></td>
            <td className="sub">{t.school.county ? <Link href={href({ county: t.school.county })}>{t.school.county}</Link> : '—'}</td>
            <td>{t.school.classification ?? t.school.association}</td>
            <td className="r"><b>{record(t)}</b></td>
            <td className="sub">{t.school.district}{t.districtFinish ? ` · ${t.districtFinish}` : ''}</td>
            <td>{t.school.headCoach ?? '—'}</td>
            <td>{leader(t.topPasser, ' TD')}</td>
            <td>{leader(t.topRusher, ' yds/g')}</td>
          </tr>))}
          {!rows.length && <tr><td colSpan={9}>No teams match.</td></tr>}
        </tbody></table></div>
      <p>{page > 1 && <Link href={href({ page: String(page - 1) })}>← Previous</Link>} Page {page} of {Math.max(1, Math.ceil(total / 50))} {page * 50 < total && <Link href={href({ page: String(page + 1) })}>Next →</Link>}</p>
    </div></section>
  );
}
