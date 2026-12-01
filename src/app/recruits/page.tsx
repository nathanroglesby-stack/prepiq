import Link from 'next/link';
import type { RatingService } from '@prisma/client';
import { counties, recruits, rating } from '@/lib/queries';
import { height, playerName } from '@/lib/names';
import { CommitTag, RatingCell } from '@/components/Rating';

export const metadata = { title: 'Florida recruiting rankings' };
const SORTS: [RatingService, string][] = [['INDUSTRY', 'Industry'], ['ESPN', 'ESPN'], ['RIVALS_ON3', 'Rivals/On3'], ['SPORTS247', '247Sports']];

export default async function Recruits({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sort = (SORTS.find(([k]) => k === sp.sort)?.[0] ?? 'INDUSTRY') as RatingService;
  const [list, countyList] = await Promise.all([recruits({ cls: sp.cls ? Number(sp.cls) : undefined, q: sp.q, sort, county: sp.county }), counties()]);
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return '/recruits?' + new URLSearchParams(pairs).toString();
  };
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">ESPN · Rivals/On3 · 247Sports · Industry composite</p><h1>Florida recruiting rankings</h1></div>
      <div className="chips">{['', '2027', '2028', '2029', '2030'].map((c) => <Link key={c} className="chip" aria-current={(sp.cls ?? '') === c} href={href({ cls: c || undefined })}>{c || 'All classes'}</Link>)}</div>
      <div className="chips"><span className="sub" style={{ alignSelf: 'center' }}>Rank by</span>{SORTS.map(([k, l]) => <Link key={k} className="chip" aria-current={sort === k} href={href({ sort: k })}>{l}</Link>)}</div>
      <form action="/recruits" className="form" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', maxWidth: 760 }}>
        {sp.cls && <input type="hidden" name="cls" value={sp.cls} />}{sp.sort && <input type="hidden" name="sort" value={sp.sort} />}
        <label style={{ flex: '1 1 220px' }}>County
          <select name="county" defaultValue={sp.county ?? ''}>
            <option value="">All counties</option>
            {countyList.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label style={{ flex: '2 1 280px' }}>Search name, school, position or college<input name="q" defaultValue={sp.q ?? ''} /></label>
        <button className="btn">Apply</button>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>Player</th><th>Class</th><th>ESPN</th><th>Rivals/On3</th><th>247Sports</th><th>Industry</th><th>Size</th><th>Commitment</th></tr></thead>
        <tbody>{list.map((p, i) => { const ind = rating(p, 'INDUSTRY'); return (
          <tr key={p.id}>
            <td className="r num" style={{ fontSize: 19 }}>{i + 1}</td>
            <td style={{ minWidth: 170 }}><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.school?.name ?? p.schoolName}</div></td>
            <td>{p.classYear}</td>
            <td><RatingCell r={rating(p, 'ESPN')} /></td><td><RatingCell r={rating(p, 'RIVALS_ON3')} /></td><td><RatingCell r={rating(p, 'SPORTS247')} /></td>
            <td>{ind ? <><b>{ind.rating.toFixed(2)}</b><div className="sub">FL {ind.stateRank} · Natl {ind.natRank}</div></> : '—'}</td>
            <td className="sub" style={{ whiteSpace: 'nowrap' }}>{height(p.heightIn)} · {p.weightLb}</td>
            <td><CommitTag commitment={p.commitment} status={p.commitStatus} /></td>
          </tr>); })}
          {!list.length && <tr><td colSpan={9}>No players match.</td></tr>}
        </tbody></table></div>
    </div></section>
  );
}
