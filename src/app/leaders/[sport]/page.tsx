import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { LEADER_CATS, leaders } from '@/lib/extras';
import { playerName } from '@/lib/names';
import { isSoccer, kindOf, sportLabel, SPORTS } from '@/lib/sport';
import { SportMarker } from '@/components/SportNav';

export async function generateMetadata({ params }: { params: Promise<{ sport: string }> }) {
  return { title: `Florida ${sportLabel((await params).sport).toLowerCase()} stat leaders` };
}

export default async function Leaders({ params, searchParams }: { params: Promise<{ sport: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { sport } = await params; const sp = await searchParams;
  if (!(sport in SPORTS)) notFound();
  const cats = LEADER_CATS[kindOf(sport)];
  const cat = cats.find((c) => c.key === sp.stat) ?? cats[0];
  const classes = kindOf(sport) === 'football' ? ['6A', '5A', '4A', '3A', '2A', '1A'] : ['7A', '6A', '5A', '4A', '3A', '2A', '1A'];
  const [rows, countyRows] = await Promise.all([
    leaders(sport, cat.field, { cls: sp.cls, county: sp.county, take: 50, perGame: cat.perGame }),
    prisma.school.findMany({ where: { sport, county: { not: null } }, select: { county: true }, distinct: ['county'], orderBy: { county: 'asc' } }),
  ]);
  const base = `/leaders/${sport}`;
  const href = (o: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { ...sp, ...o };
    const pairs: [string, string][] = [];
    for (const [k, v] of Object.entries(merged)) if (v) pairs.push([k, v]);
    return `${base}?${new URLSearchParams(pairs).toString()}`;
  };
  return (
    <section className="band"><div className="wrap">
      <SportMarker sport={sport} />
      <div><p className="sub">{sportLabel(sport)} · {cat.perGame ? 'per game, 3+ games' : 'season totals'}{sp.cls ? ` · Class ${sp.cls}` : ''}{sp.county ? ` · ${sp.county} County` : ''}</p><h1>Florida stat leaders</h1></div>
      <div className="chips">{cats.map((c) => <Link key={c.key} className="chip" aria-current={c.key === cat.key} href={href({ stat: c.key })}>{c.label}</Link>)}</div>
      <div className="chips"><Link className="chip" aria-current={!sp.cls} href={href({ cls: undefined })}>All classes</Link>{classes.map((c) => <Link key={c} className="chip" aria-current={sp.cls === c} href={href({ cls: c })}>{c}</Link>)}</div>
      <form action={base} className="form" style={{ display: 'flex', gap: 12, alignItems: 'end', maxWidth: 520 }}>
        {sp.stat && <input type="hidden" name="stat" value={sp.stat} />}{sp.cls && <input type="hidden" name="cls" value={sp.cls} />}
        <label style={{ flex: 1 }}>County<select name="county" defaultValue={sp.county ?? ''}><option value="">All counties</option>{countyRows.map((c) => <option key={c.county} value={c.county!}>{c.county}</option>)}</select></label>
        <button className="btn">Apply</button>
      </form>
      <div className="card scroll" style={{ padding: 0 }}><table>
        <thead><tr><th className="r">#</th><th>Player</th><th>School</th><th className="r">GP</th><th className="r">{cat.label}</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.id}><td className="r num">{i + 1}</td>
            <td><Link href={`/players/${r.playerId}`}><b>{playerName(r.player)}</b></Link><div className="sub">{r.player.position ?? ''}{r.player.classYear ? ` · ${r.player.classYear}` : ''}</div></td>
            <td>{r.player.school && <Link href={`/teams/${r.player.school.slug}`}>{r.player.school.name}</Link>}<div className="sub">{r.player.school?.classification ?? ''}{r.player.school?.county ? ` · ${r.player.school.county}` : ''}</div></td>
            <td className="r">{r.games || '—'}</td>
            <td className="r num" style={{ fontSize: 20 }}><b>{cat.perGame ? ((r as any)[cat.field] / Math.max(1, r.games)).toFixed(1) : (r as any)[cat.field]}</b> <span className="sub">{cat.unit}</span></td></tr>
        ))}{!rows.length && <tr><td colSpan={5}>No stats entered yet for this selection.</td></tr>}</tbody></table></div>
      <p className="sub">From each team&apos;s MaxPreps stat book{isSoccer(sport) ? '; lines that can’t be right (like more than 4 goals a game all season) are left out' : ''}. Teams that don&apos;t enter stats won&apos;t appear.</p>
    </div></section>
  );
}
