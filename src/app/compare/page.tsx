import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON, rating } from '@/lib/queries';
import { height, playerName, stars } from '@/lib/names';
import { isBasketball, isSoccer } from '@/lib/sport';

export const metadata = { title: 'Compare players' };
export const dynamic = 'force-dynamic';

const include = { school: true, ratings: true, offers: true, stats: { where: { season: SEASON } } } as const;

async function search(q: string) {
  const t = q.trim(); if (t.length < 2) return [];
  return prisma.player.findMany({ where: { lastName: { contains: t, mode: 'insensitive' } }, include: { school: true }, take: 12, orderBy: { lastName: 'asc' } });
}

export default async function Compare({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; qa?: string; qb?: string }> }) {
  const sp = await searchParams;
  const [a, b, ra, rb] = await Promise.all([
    sp.a ? prisma.player.findUnique({ where: { id: sp.a }, include }) : null,
    sp.b ? prisma.player.findUnique({ where: { id: sp.b }, include }) : null,
    sp.qa ? search(sp.qa) : [], sp.qb ? search(sp.qb) : [],
  ]);
  const link = (side: 'a' | 'b', id: string) => { const q = new URLSearchParams(); const other = side === 'a' ? sp.b : sp.a; q.set(side, id); if (other) q.set(side === 'a' ? 'b' : 'a', other); return `/compare?${q}`; };
  const picker = (side: 'a' | 'b', results: Awaited<ReturnType<typeof search>>, q?: string) => (
    <div className="card"><form action="/compare" className="form" style={{ display: 'flex', gap: 8, alignItems: 'end', maxWidth: 'none' }}>
      {sp.a && side === 'b' && <input type="hidden" name="a" value={sp.a} />}{sp.b && side === 'a' && <input type="hidden" name="b" value={sp.b} />}
      <label style={{ flex: 1 }}>Player {side === 'a' ? 1 : 2} (last name)<input name={`q${side}`} defaultValue={q ?? ''} /></label><button className="btn">Find</button></form>
      {!!results.length && <table><tbody>{results.map((p) => <tr key={p.id}><td><Link href={link(side, p.id)}><b>{playerName(p)}</b></Link><div className="sub">{p.position} · {p.classYear} · {p.school?.name ?? p.schoolName}</div></td></tr>)}</tbody></table>}
      {q && !results.length && <p className="sub">No players found.</p>}
    </div>);
  type P = NonNullable<typeof a>;
  const soccer = isSoccer((a ?? b)?.sport); const hoops = isBasketball((a ?? b)?.sport);
  const st = (p: P | null) => p?.stats[0];
  const rows: [string, (p: P) => string | number | null | undefined, ((p: P) => number | null)?][] = [
    ['School', (p) => p.school?.name ?? p.schoolName], ['Position', (p) => p.position], ['Class of', (p) => p.classYear],
    ['Height', (p) => height(p.heightIn), (p) => p.heightIn], ['Weight', (p) => (p.weightLb ? `${p.weightLb} lb` : ''), (p) => p.weightLb],
    ['40-yard', (p) => (p.fortyYard ? `${p.fortyYard.toFixed(2)}s` : ''), (p) => (p.fortyYard ? -p.fortyYard : null)],
    ['Shuttle', (p) => (p.shuttle ? `${p.shuttle.toFixed(2)}s` : ''), (p) => (p.shuttle ? -p.shuttle : null)],
    ['Vertical', (p) => (p.vertical ? `${p.vertical}″` : ''), (p) => p.vertical],
    ['Measurables', (p) => (p.fortyYard || p.shuttle || p.vertical ? (p.measurablesVerified ? '✓ verified' : 'self-reported') : '')],
    hoops ? ['Games played', (p) => st(p)?.games || '', (p) => st(p)?.games ?? null] : soccer ? ['TopDrawerSoccer', (p) => stars(rating(p, 'TOPDRAWER')?.stars), (p) => rating(p, 'TOPDRAWER')?.stars ?? null]
      : ['Industry rating', (p) => rating(p, 'INDUSTRY')?.rating.toFixed(2), (p) => rating(p, 'INDUSTRY')?.rating ?? null],
    ['Offers', (p) => p.offers.length || '', (p) => p.offers.length],
    ['Commitment', (p) => (p.commitment ? `${p.commitment}${p.commitStatus === 'Signed' ? ' (signed)' : ''}` : 'Uncommitted')],
    ...(hoops
      ? ([['Points', 'points'], ['Rebounds', 'rebounds'], ['Assists', 'assists'], ['3-pointers', 'threes'], ['Steals', 'steals'], ['Blocks', 'blocks']] as const)
      : soccer
      ? ([['Goals', 'goals'], ['Assists', 'assists'], ['Points', 'points'], ['Saves', 'saves']] as const)
      : ([['Pass yds', 'passYds'], ['Pass TD', 'passTd'], ['Rush yds', 'rushYds'], ['Rush TD', 'rushTd'], ['Rec yds', 'recYds'], ['Rec TD', 'recTd'], ['Tackles', 'tackles'], ['Sacks', 'sacks'], ['INT', 'ints']] as const)
    ).map(([label, f]) => [`${SEASON} ${label}`, (p: P) => (st(p) as any)?.[f] || '', (p: P) => (st(p) as any)?.[f] ?? null] as [string, (p: P) => string | number, (p: P) => number | null]),
  ];
  const better = (f: ((p: P) => number | null) | undefined, x: P, y: P) => { if (!f) return false; const u = f(x), v = f(y); return u != null && v != null && u > v; };
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">Side by side: measurables, ratings, offers and this season&apos;s stats</p><h1>Compare players</h1></div>
      <div className="grid2">{picker('a', ra, sp.qa)}{picker('b', rb, sp.qb)}</div>
      {(a || b) && <div className="card scroll"><table>
        <thead><tr><th></th>{[a, b].map((p, i) => <th key={i} style={{ fontSize: 18 }}>{p ? <Link href={`/players/${p.id}`}>{playerName(p)}</Link> : '—'}</th>)}</tr></thead>
        <tbody>{rows.map(([label, f, num]) => <tr key={label}><td className="sub">{label}</td>
          {[a, b].map((p, i) => { const o = i ? a : b; return <td key={i} style={p && o && better(num, p, o) ? { fontWeight: 700, color: 'var(--win)' } : undefined}>{p ? (f(p) ?? '') : ''}</td>; })}</tr>)}</tbody>
      </table><p className="sub">Green marks the better number when both players have one. Measurables are self-reported unless verified by a coach.</p></div>}
    </div></section>
  );
}
