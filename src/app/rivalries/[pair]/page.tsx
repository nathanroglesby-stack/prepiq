import Link from 'next/link';
import { notFound } from 'next/navigation';
import { rivalry, splitPair } from '@/lib/rivalry';
import { ET } from '@/lib/extras';
import { sportLabel } from '@/lib/sport';
import { SportMarker } from '@/components/SportNav';
import { ShareButton } from '@/components/ShareButton';

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ pair: string }> }) {
  const p = splitPair((await params).pair);
  const r = p ? await rivalry(p[0], p[1]) : null;
  return { title: r ? `${r.a.name} vs ${r.b.name}` : 'Rivalry' };
}

export default async function RivalryPage({ params }: { params: Promise<{ pair: string }> }) {
  const raw = (await params).pair;
  const p = splitPair(raw);
  const r = p ? await rivalry(p[0], p[1]) : null;
  if (!r) notFound();
  const { a, b } = r;
  const d = (x: Date) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: ET });
  const line = (g: (typeof r.games)[number]) => { const hw = g.homeScore! > g.awayScore!; const w = hw ? g.home : g.away; const l = hw ? g.away : g.home; return g.homeScore === g.awayScore ? `Tie ${g.homeScore}–${g.awayScore}` : `${w.name} ${Math.max(g.homeScore!, g.awayScore!)}, ${l.name} ${Math.min(g.homeScore!, g.awayScore!)}`; };
  const meetings = r.games.length + r.titles.length;
  const tw = (name: string) => r.titles.filter((t) => t.winner.replace(/^The /, '').toLowerCase() === name.toLowerCase()).length;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <SportMarker sport={a.sport} />
        <p style={{ margin: 0 }}><Link href="/rivalries" style={{ color: '#fff' }}>Rivalries</Link> · {sportLabel(a.sport)}</p>
        <h1><Link href={`/teams/${a.slug}`} style={{ color: '#fff' }}>{a.name}</Link> vs <Link href={`/teams/${b.slug}`} style={{ color: '#fff' }}>{b.name}</Link></h1>
        <div className="kpis">{([
          [`${a.name} wins`, r.aw + tw(a.name)], [`${b.name} wins`, r.bw + tw(b.name)], ['Ties', r.t],
          ['Points', r.games.length ? `${r.apts}–${r.bpts}` : '—'],
        ] as [string, string | number][]).map(([k, v]) => <div key={k} style={{ background: '#ffffff1a', borderRadius: 12, padding: '12px 16px' }}><div style={{ fontSize: 13, color: '#D9EADF' }}>{k}</div><div className="num" style={{ fontSize: 28 }}>{v}</div></div>)}</div>
        {r.streak.n > 1 && <p>{r.streak.who} has won the last {r.streak.n} meetings.</p>}
        {r.upcoming && <p><Link className="btn" href={`/games/${r.upcoming.id}`}>Next meeting: {r.upcoming.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET })}</Link></p>}
        <p><ShareButton title={`${a.name} vs ${b.name}`} path={`/rivalries/${raw}`} /></p>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card scroll"><h2>Last {Math.min(10, r.games.length) || ''} meetings</h2>
          {r.last10.length ? <table><tbody>{r.last10.map((g) => <tr key={g.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{d(g.date)}</td><td><Link href={`/games/${g.id}`}>{line(g)}{g.overtime ? ' (OT)' : ''}</Link></td><td className="sub">{g.round}</td></tr>)}</tbody></table>
            : <p className="sub">No meetings in the results PrepIQ has on file.</p>}
        </div>
        <div className="card scroll"><h2>Biggest wins</h2>
          {r.biggest.length ? <table><tbody>{r.biggest.map((g) => <tr key={g.id}><td><Link href={`/games/${g.id}`}>{line(g)}</Link></td><td className="r sub">by {Math.abs(g.homeScore! - g.awayScore!)}</td><td className="sub">{d(g.date)}</td></tr>)}</tbody></table> : <p className="sub">—</p>}
        </div>
        {!!r.titles.length && <div className="card"><h2>🏆 State championship meetings</h2><table><tbody>{r.titles.map((t) => <tr key={t.year + t.cls}><td className="sub">{t.year} · {t.cls}</td><td><b>{t.winner}</b> def. {t.loser}</td><td className="r num">{t.score}</td></tr>)}</tbody></table></div>}
      </div></section>
      <section className="band"><div className="wrap"><p className="note">{meetings} meeting{meetings === 1 ? '' : 's'} on file. PrepIQ has every result from the current season and Florida football state title games since 2015; older games will be added as more seasons come in.</p></div></section>
    </>
  );
}
