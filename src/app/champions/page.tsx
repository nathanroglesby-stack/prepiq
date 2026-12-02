import Link from 'next/link';
import { prisma } from '@/lib/db';
import { CHAMPIONS_SOURCE, FOOTBALL_TITLES } from '@/lib/champions';

export const metadata = { title: 'Florida football state champions' };

export default async function Champions() {
  const schools = await prisma.school.findMany({ where: { sport: 'football', state: 'FL' }, select: { name: true, slug: true } });
  const counts = new Map<string, number>();
  for (const s of schools) counts.set(s.name.toLowerCase(), (counts.get(s.name.toLowerCase()) ?? 0) + 1);
  // Link a champion to its team page only when exactly one Florida team has that name.
  const link = (name: string) => { const n = name.replace(/^The /, '').toLowerCase(); const s = counts.get(n) === 1 ? schools.find((x) => x.name.toLowerCase() === n) : undefined; return s ? <Link href={`/teams/${s.slug}`}>{name}</Link> : name; };
  const years = [...new Set(FOOTBALL_TITLES.map((t) => t.year))].sort((a, b) => b - a);
  const wins = new Map<string, number>();
  for (const t of FOOTBALL_TITLES) wins.set(t.winner, (wins.get(t.winner) ?? 0) + 1);
  const top = [...wins.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  return (
    <section className="band"><div className="wrap">
      <h1>Florida football state champions</h1>
      <p className="sub">Every state championship game since 2015. Class names changed over the years (2022–23 used Metro/Suburban/Rural classes).</p>
      <div className="card"><h2>Most titles since 2015</h2><div className="chips">{top.map(([n, c]) => <span key={n} className="chip">{link(n)} <b>{c}</b></span>)}</div></div>
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        {years.map((y) => <div className="card" key={y}><h2>{y}</h2><table><tbody>{FOOTBALL_TITLES.filter((t) => t.year === y).map((t) => (
          <tr key={t.cls}><td className="sub" style={{ width: 54 }}>{t.cls}</td><td><b>🏆 {link(t.winner)}</b> <span className="sub">beat</span> {link(t.loser)}</td><td className="r num">{t.score}</td></tr>
        ))}</tbody></table></div>)}
      </div>
      <p className="sub">Source: {CHAMPIONS_SOURCE}.</p>
    </div></section>
  );
}
