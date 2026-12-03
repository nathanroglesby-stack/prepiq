import Link from 'next/link';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { periodLabel } from '@/lib/live';
import { ET, etDayStart } from '@/lib/extras';
import { SPORTS, type Sport } from '@/lib/sport';
import { Watch } from '@/components/Watch';
import LiveRefresh from '@/components/LiveRefresh';

export const metadata = { title: 'Game day' };
export const dynamic = 'force-dynamic';

const withSeason = { include: { seasons: { where: { season: SEASON } } } };
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: ET });

/** The day to show: ?date=, else today if anything is on, else the next day with games, else the last one. */
async function pickDay(q?: string) {
  if (q && /^\d{4}-\d\d-\d\d$/.test(q)) return etDayStart(new Date(`${q}T17:00:00Z`));
  const today = etDayStart();
  const any = await prisma.game.count({ where: { date: { gte: today, lt: new Date(today.getTime() + 86400_000) } } });
  if (any) return today;
  const next = await prisma.game.findFirst({ where: { date: { gte: today } }, orderBy: { date: 'asc' }, select: { date: true } });
  const prev = next ? null : await prisma.game.findFirst({ where: { date: { lt: today } }, orderBy: { date: 'desc' }, select: { date: true } });
  return etDayStart((next ?? prev)?.date ?? today);
}

export default async function GameDay({ searchParams }: { searchParams: Promise<{ date?: string; sport?: string }> }) {
  const sp = await searchParams;
  const start = await pickDay(sp.date);
  const games = await prisma.game.findMany({ where: { date: { gte: start, lt: new Date(start.getTime() + 86400_000) }, ...(sp.sport && sp.sport in SPORTS ? { sport: sp.sport } : {}) }, include: { home: withSeason, away: withSeason }, orderBy: { date: 'asc' } });
  const rank = (t: (typeof games)[number]['home']) => t.seasons[0]?.stateRank ?? 999;
  const live = games.filter((g) => g.status === 'LIVE');
  const marquee = games.filter((g) => rank(g.home) <= 50 && rank(g.away) <= 50).sort((a, b) => rank(a.home) + rank(a.away) - rank(b.home) - rank(b.away)).slice(0, 8);
  const upsets = games.filter((g) => g.status === 'FINAL' && g.homeScore !== g.awayScore).map((g) => {
    const hw = g.homeScore! > g.awayScore!; const w = hw ? g.home : g.away, l = hw ? g.away : g.home;
    return { g, w, l, gap: rank(w) - rank(l) };
  }).filter((x) => x.gap >= 10 && rank(x.l) <= 75).sort((a, b) => b.gap - a.gap);
  const prev = new Date(start.getTime() - 12 * 3600_000), next = new Date(start.getTime() + 36 * 3600_000);
  const time = (d: Date) => { const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ET }); return t === '12:00 AM' ? 'TBA' : t; };
  const status = (g: (typeof games)[number]) => g.status === 'LIVE' ? <b style={{ color: '#C8102E' }}>● {periodLabel(g.quarter, g.sport)}</b> : g.status === 'FINAL' ? 'Final' : time(g.date);
  const team = (t: (typeof games)[number]['home'], s: number | null, show: boolean) => <>{rank(t) <= 100 && <span className="sub">{rank(t)} </span>}{t.name}{show ? <b> {s}</b> : ''}</>;
  const row = (g: (typeof games)[number]) => <tr key={g.id}>
    <td className="sub" style={{ whiteSpace: 'nowrap', width: 80 }}>{status(g)}</td>
    <td><Link href={`/games/${g.id}`}>{team(g.away, g.awayScore, g.status !== 'SCHEDULED')} at {team(g.home, g.homeScore, g.status !== 'SCHEDULED')}</Link><div className="sub">{SPORTS[g.sport as Sport]?.icon} {g.round}</div></td>
    <td className="r">{g.status !== 'FINAL' && <Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status === 'LIVE' ? 'SCHEDULED' : g.status} small />}</td>
  </tr>;
  const label = start.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: ET });
  const q = (d: Date) => `/gameday?date=${dayKey(d)}${sp.sport ? `&sport=${sp.sport}` : ''}`;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0 }}>Game day hub · rankings shown in small type</p>
        <h1>{label}</h1>
        <div className="kpis">{([['Games', games.length], ['Live now', live.length], ['Finals', games.filter((g) => g.status === 'FINAL').length], ['Upsets', upsets.length]] as [string, number][]).map(([k, v]) => <div key={k} style={{ background: '#ffffff1a', borderRadius: 12, padding: '12px 16px' }}><div style={{ fontSize: 13, color: '#D9EADF' }}>{k}</div><div className="num" style={{ fontSize: 28 }}>{v}</div></div>)}</div>
        <p><Link className="btn ghost" style={{ background: '#fff' }} href={q(prev)}>← Previous day</Link> <Link className="btn ghost" style={{ background: '#fff' }} href={q(next)}>Next day →</Link></p>
        {!!live.length && <LiveRefresh seconds={20} />}
      </div></section>
      <section className="band"><div className="wrap">
        <div className="chips"><Link className="chip" aria-current={!sp.sport} href={`/gameday?date=${dayKey(start)}`}>All sports</Link>{(Object.keys(SPORTS) as Sport[]).map((s) => <Link key={s} className="chip" aria-current={sp.sport === s} href={`/gameday?date=${dayKey(start)}&sport=${s}`}>{SPORTS[s].icon} {SPORTS[s].label}</Link>)}</div>
        {!games.length && <div className="card"><p>No games on this day.</p></div>}
        <div className="grid2">
          {!!live.length && <div className="card scroll"><h2>● Live now</h2><table><tbody>{live.map(row)}</tbody></table></div>}
          {!!marquee.length && <div className="card scroll"><h2>⭐ Top games</h2><p className="sub" style={{ marginTop: 0 }}>Both teams ranked in the top 50, best matchups first.</p><table><tbody>{marquee.map(row)}</tbody></table></div>}
          {!!upsets.length && <div className="card scroll"><h2>😮 Upsets</h2><table><tbody>{upsets.map((x) => <tr key={x.g.id}><td><Link href={`/games/${x.g.id}`}><b>{x.w.name}</b> ({rank(x.w) < 999 ? `No. ${rank(x.w)}` : 'unranked'}) beat {x.l.name} (No. {rank(x.l)})</Link></td><td className="r num">{Math.max(x.g.homeScore!, x.g.awayScore!)}–{Math.min(x.g.homeScore!, x.g.awayScore!)}</td></tr>)}</tbody></table></div>}
        </div>
        {!!games.length && <div className="card scroll"><h2>Every game ({games.length})</h2><table><tbody>{[...games].sort((a, b) => ({ LIVE: 0, SCHEDULED: 1, FINAL: 2 }[a.status] - { LIVE: 0, SCHEDULED: 1, FINAL: 2 }[b.status]) || a.date.getTime() - b.date.getTime()).map(row)}</tbody></table></div>}
      </div></section>
    </>
  );
}
