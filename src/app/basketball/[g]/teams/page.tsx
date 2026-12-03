import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { rankedTeams } from '@/lib/queries';
import { leader, record } from '@/lib/names';
import { basketballSport } from '@/lib/sport';
import { GenderTabs } from '@/components/GenderTabs';

const CLASSES = ['', '7A', '6A', '5A', '4A', '3A', '2A', '1A', 'Independent'];

export async function generateMetadata({ params }: { params: Promise<{ g: string }> }) {
  return { title: `Florida ${(await params).g} basketball rankings` };
}

export default async function BasketballTeams({ params, searchParams }: { params: Promise<{ g: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { g } = await params; const sp = await searchParams;
  const sport = basketballSport(g);
  if (!sport) notFound();
  const page = Math.max(1, Number(sp.page ?? 1));
  const [{ rows, total }, countyRows, districtRows] = await Promise.all([
    rankedTeams({ sport, cls: sp.cls, county: sp.county, q: sp.q, district: sp.district, take: 50, skip: (page - 1) * 50 }),
    prisma.school.findMany({ where: { sport, county: { not: null } }, select: { county: true }, distinct: ['county'], orderBy: { county: 'asc' } }),
    prisma.school.findMany({ where: { sport, district: { not: null } }, select: { district: true }, distinct: ['district'], orderBy: { district: 'asc' } }),
  ]);
  const base = `/basketball/${g}/teams`;
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, page: undefined, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return `${base}?${new URLSearchParams(pairs).toString()}`;
  };
  const scope = [sp.cls, sp.district, sp.county ? `${sp.county} County` : ''].filter(Boolean).join(' · ');
  return (
    <section className="band"><div className="wrap">
      <GenderTabs base="/basketball" g={g} sub="/teams" icon="🏀" />
      <div><p className="sub">{total} teams{scope ? ` · ${scope}` : ' statewide'}</p><h1>Florida {g} basketball rankings</h1></div>
      <div className="chips">{CLASSES.map((c) => <Link key={c} className="chip" aria-current={(sp.cls ?? '') === c} href={href({ cls: c || undefined, district: undefined })}>{c || 'All classes'}</Link>)}</div>
      <form action={base} className="form" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', maxWidth: 980 }}>
        {sp.cls && <input type="hidden" name="cls" value={sp.cls} />}
        <label style={{ flex: '1 1 200px' }}>County
          <select name="county" defaultValue={sp.county ?? ''}><option value="">All counties</option>{countyRows.map((c) => <option key={c.county} value={c.county!}>{c.county}</option>)}</select>
        </label>
        <label style={{ flex: '1 1 220px' }}>District
          <select name="district" defaultValue={sp.district ?? ''}><option value="">All districts</option>{districtRows.map((d) => <option key={d.district} value={d.district!}>{d.district}</option>)}</select>
        </label>
        <label style={{ flex: '2 1 240px' }}>Search school or city<input name="q" defaultValue={sp.q ?? ''} /></label>
        <button className="btn">Apply</button>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>School</th><th>County</th><th>Class</th><th className="r">Record</th><th>District</th><th>Top scorer</th><th>Top rebounder</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id}>
            <td className="r num" style={{ fontSize: 20 }}>{t.stateRank ?? '—'}</td>
            <td style={{ minWidth: 190 }}><span className="sw" style={{ background: t.school.colorHex ?? '#999' }} /><Link href={`/teams/${t.school.slug}`}><b>{t.school.name}</b></Link><div className="sub" style={{ marginLeft: 16 }}>{t.school.city}</div></td>
            <td className="sub">{t.school.county ? <Link href={href({ county: t.school.county })}>{t.school.county}</Link> : '—'}</td>
            <td>{t.school.classification ?? 'Independent'}</td>
            <td className="r"><b>{record(t)}</b></td>
            <td className="sub">{t.school.district ? <Link href={href({ district: t.school.district, cls: undefined })}>{t.school.district}</Link> : '—'}{t.districtRecord ? ` · ${t.districtRecord}` : ''}{t.districtFinish ? ` (${t.districtFinish})` : ''}</td>
            <td>{leader(t.topPasser, ' ppg')}</td>
            <td>{leader(t.topRusher, ' rpg')}</td>
          </tr>))}
          {!rows.length && <tr><td colSpan={8}>No teams match.</td></tr>}
        </tbody></table></div>
      <p>{page > 1 && <Link href={href({ page: String(page - 1) })}>← Previous</Link>} Page {page} of {Math.max(1, Math.ceil(total / 50))} {page * 50 < total && <Link href={href({ page: String(page + 1) })}>Next →</Link>}</p>
    </div></section>
  );
}
