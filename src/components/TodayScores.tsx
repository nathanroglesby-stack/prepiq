import Link from 'next/link';
import { prisma } from '@/lib/db';
import { periodLabel } from '@/lib/live';
import { ET, etDayStart } from '@/lib/extras';
import { SPORTS, type Sport } from '@/lib/sport';

/** Every game today across all sports: live first, then finals, then later today. */
export async function TodayScores() {
  const start = etDayStart();
  const games = await prisma.game.findMany({ where: { date: { gte: start, lt: new Date(start.getTime() + 86400_000) } }, include: { home: true, away: true }, orderBy: { date: 'asc' } });
  if (!games.length) return null;
  const order = { LIVE: 0, FINAL: 1, SCHEDULED: 2 } as const;
  const sports = (['football', 'boys-soccer', 'girls-soccer'] as Sport[]).filter((s) => games.some((g) => g.sport === s));
  const time = (d: Date) => { const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ET }); return t === '12:00 AM' ? 'TBA' : t; };
  return (
    <section className="band"><div className="wrap">
      <div className="card"><h2>Today in Florida ({games.length})</h2>
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          {sports.map((s) => { const list = games.filter((g) => g.sport === s).sort((a, b) => order[a.status] - order[b.status] || a.date.getTime() - b.date.getTime()); return (
            <div key={s}><h3 style={{ marginBottom: 4 }}>{SPORTS[s].icon} {SPORTS[s].label} ({list.length})</h3>
              <div className="scroll" style={{ maxHeight: 360 }}><table><tbody>{list.map((g) => (
                <tr key={g.id}>
                  <td className="sub" style={{ whiteSpace: 'nowrap', width: 72 }}>{g.status === 'LIVE' ? <b style={{ color: '#C8102E' }}>● {periodLabel(g.quarter, g.sport)}</b> : g.status === 'FINAL' ? 'Final' : time(g.date)}</td>
                  <td><Link href={`/games/${g.id}`}>{g.away.name}{g.status !== 'SCHEDULED' ? ` ${g.awayScore}` : ''}, {g.home.name}{g.status !== 'SCHEDULED' ? ` ${g.homeScore}` : ''}</Link></td>
                </tr>))}</tbody></table></div>
            </div>); })}
        </div>
      </div>
    </div></section>
  );
}
