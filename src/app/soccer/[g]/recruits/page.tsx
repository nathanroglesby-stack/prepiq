import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { playerName, stars } from '@/lib/names';
import { soccerSport } from '@/lib/sport';
import { CommitTag } from '@/components/Rating';
import { SoccerTabs } from '@/components/SoccerTabs';

const POS: [string, string][] = [['', 'All positions'], ['GK', 'Goalkeepers'], ['D', 'Defenders'], ['MF', 'Midfielders'], ['F', 'Forwards']];

export async function generateMetadata({ params }: { params: Promise<{ g: string }> }) {
  return { title: `Florida ${(await params).g} soccer recruiting rankings` };
}

export default async function SoccerRecruits({ params, searchParams }: { params: Promise<{ g: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { g } = await params; const sp = await searchParams;
  const sport = soccerSport(g);
  if (!sport) notFound();
  const where: any = { sport, ratings: { some: { service: 'TOPDRAWER' } } };
  if (sp.cls) where.classYear = Number(sp.cls);
  if (sp.pos) where.position = sp.pos;
  if (sp.commit === 'yes') where.commitment = { not: null };
  if (sp.commit === 'no') where.commitment = null;
  if (sp.county) where.school = { county: sp.county };
  if (sp.q) where.OR = [
    { lastName: { contains: sp.q, mode: 'insensitive' } }, { schoolName: { contains: sp.q, mode: 'insensitive' } },
    { commitment: { contains: sp.q, mode: 'insensitive' } }, { school: { name: { contains: sp.q, mode: 'insensitive' } } },
  ];
  const [list, countyRows] = await Promise.all([
    prisma.player.findMany({ where, include: { school: true, ratings: { where: { service: 'TOPDRAWER' } } }, take: 800 }),
    prisma.school.findMany({ where: { sport, county: { not: null } }, select: { county: true }, distinct: ['county'], orderBy: { county: 'asc' } }),
  ]);
  list.sort((a, b) => (b.ratings[0]?.rating ?? 0) - (a.ratings[0]?.rating ?? 0) || (a.classYear ?? 9999) - (b.classYear ?? 9999) || (b.commitment ? 1 : 0) - (a.commitment ? 1 : 0) || a.lastName.localeCompare(b.lastName));
  const base = `/soccer/${g}/recruits`;
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return `${base}?${new URLSearchParams(pairs).toString()}`;
  };
  const committed = list.filter((p) => p.commitment).length;
  return (
    <section className="band"><div className="wrap">
      <SoccerTabs g={g as 'boys' | 'girls'} page="recruits" />
      <div><p className="sub">TopDrawerSoccer star ratings · college commitments · {list.length} players, {committed} committed</p><h1>Florida {g} soccer recruiting rankings</h1></div>
      <div className="chips">{['', '2027', '2028', '2029', '2030'].map((c) => <Link key={c} className="chip" aria-current={(sp.cls ?? '') === c} href={href({ cls: c || undefined })}>{c || 'All classes'}</Link>)}</div>
      <div className="chips"><span className="sub" style={{ alignSelf: 'center' }}>Show</span>
        {POS.map(([k, l]) => <Link key={k} className="chip" aria-current={(sp.pos ?? '') === k} href={href({ pos: k || undefined })}>{l}</Link>)}
        {([['', 'Everyone'], ['yes', 'Committed'], ['no', 'Uncommitted']] as const).map(([k, l]) => <Link key={'c' + k} className="chip" aria-current={(sp.commit ?? '') === k} href={href({ commit: k || undefined })}>{l}</Link>)}
      </div>
      <form action={base} className="form" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', maxWidth: 760 }}>
        {sp.cls && <input type="hidden" name="cls" value={sp.cls} />}{sp.pos && <input type="hidden" name="pos" value={sp.pos} />}{sp.commit && <input type="hidden" name="commit" value={sp.commit} />}
        <label style={{ flex: '1 1 220px' }}>County
          <select name="county" defaultValue={sp.county ?? ''}><option value="">All counties</option>{countyRows.map((c) => <option key={c.county} value={c.county!}>{c.county}</option>)}</select>
        </label>
        <label style={{ flex: '2 1 280px' }}>Search name, school, club or college<input name="q" defaultValue={sp.q ?? ''} /></label>
        <button className="btn">Apply</button>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>Player</th><th>Class</th><th>Pos</th><th>TopDrawerSoccer</th><th>High school</th><th>Commitment</th></tr></thead>
        <tbody>{list.map((p, i) => { const r = p.ratings[0]; return (
          <tr key={p.id}>
            <td className="r num" style={{ fontSize: 19 }}>{i + 1}</td>
            <td style={{ minWidth: 160 }}><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link></td>
            <td>{p.classYear}</td>
            <td>{p.position ?? ''}</td>
            <td>{r?.stars ? <><span className="stars">{stars(r.stars)}</span><div className="sub">{r.stars}-star{r.stateRank ? ` · FL No. ${r.stateRank} (${p.classYear})` : ''}</div></> : <span className="sub">Not rated</span>}</td>
            <td>{p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name}</Link> : <span className="sub">{p.schoolName ?? '—'}</span>}</td>
            <td><CommitTag commitment={p.commitment} status={p.commitStatus} /></td>
          </tr>); })}
          {!list.length && <tr><td colSpan={7}>No players match.</td></tr>}
        </tbody></table></div>
      <p className="sub">Ratings and commitments from TopDrawerSoccer&apos;s public player profiles (Florida players, classes of 2027–2030). Players not linked to a high school show their club team. State rank orders players by stars within each class.</p>
    </div></section>
  );
}
