import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { SEASON, upcomingSince } from '@/lib/queries';
import { playerName, record } from '@/lib/names';
import { ET } from '@/lib/extras';
import { titlesFor } from '@/lib/champions';
import { SPORTS, sportLabel, sportOf } from '@/lib/sport';

/* One page per school with every sport it plays on PrepIQ. The address uses any of its team slugs. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = await prisma.school.findUnique({ where: { slug: (await params).slug } });
  return { title: s ? `${s.name} athletics` : 'School' };
}

export default async function SchoolPage({ params }: { params: Promise<{ slug: string }> }) {
  const one = await prisma.school.findUnique({ where: { slug: (await params).slug } });
  if (!one) notFound();
  const teams = await prisma.school.findMany({
    where: { name: one.name, city: one.city, state: one.state },
    include: { seasons: { where: { season: SEASON } }, announcements: { orderBy: { createdAt: 'desc' }, take: 2 }, players: { where: { commitment: { not: null } }, take: 12 } },
  });
  const order = ['football', 'boys-soccer', 'girls-soccer'];
  teams.sort((a, b) => order.indexOf(a.sport) - order.indexOf(b.sport));
  const ids = teams.map((t) => t.id);
  const games = await prisma.game.findMany({ where: { OR: [{ homeId: { in: ids } }, { awayId: { in: ids } }], season: SEASON }, include: { home: true, away: true }, orderBy: { date: 'asc' } });
  const titles: ReturnType<typeof titlesFor> = teams.some((t) => t.sport === 'football') && (await prisma.school.count({ where: { sport: 'football', state: 'FL', name: one.name } })) === 1 ? titlesFor(one.name) : [];
  const when = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET }).replace(', 12:00 AM', '');
  return (
    <>
      <section className="hero band" style={{ borderBottom: `6px solid ${one.colorHex ?? 'transparent'}` }}><div className="wrap">
        <p style={{ margin: 0 }}>{one.city}, {one.state}{one.county ? ` · ${one.county} County` : ''}</p>
        <h1>{one.name}{one.mascot ? ` ${one.mascot}` : ''}</h1>
        {!!titles.length && <p>🏆 Football state champions: {titles.map((t) => t.year).join(', ')}</p>}
      </div></section>
      <section className="band"><div className="wrap" style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {teams.map((t) => {
          const tg = games.filter((g) => g.homeId === t.id || g.awayId === t.id);
          const next = tg.find((g) => g.status !== 'FINAL' && g.date >= upcomingSince());
          const last = [...tg].reverse().find((g) => g.status === 'FINAL');
          const opp = (g: (typeof tg)[number]) => (g.homeId === t.id ? `vs ${g.away.name}` : `at ${g.home.name}`);
          const res = (g: (typeof tg)[number]) => { const us = g.homeId === t.id ? g.homeScore! : g.awayScore!, them = g.homeId === t.id ? g.awayScore! : g.homeScore!; return `${us > them ? 'W' : us < them ? 'L' : 'T'} ${us}–${them}`; };
          return (
            <div className="card" key={t.id}>
              <h2 style={{ marginBottom: 2 }}><Link href={`/teams/${t.slug}`}>{SPORTS[sportOf(t.sport)].icon} {sportLabel(t.sport)}</Link></h2>
              <p className="sub" style={{ marginTop: 0 }}>{record(t.seasons[0])}{t.seasons[0]?.stateRank ? ` · No. ${t.seasons[0].stateRank} in Florida` : ''}{t.classification ? ` · ${t.classification}` : ''}{t.district ? ` · ${t.district}` : ''}</p>
              <table><tbody>
                {last && <tr><td className="sub">Last</td><td><Link href={`/games/${last.id}`}>{res(last)} {opp(last)}</Link></td></tr>}
                {next && <tr><td className="sub">Next</td><td><Link href={`/games/${next.id}`}>{when(next.date)} {opp(next)}</Link></td></tr>}
              </tbody></table>
              {t.announcements.map((n) => <p key={n.id} style={{ margin: '8px 0 0' }}>📣 <b>{n.title}</b></p>)}
              {!!t.players.length && <p className="sub" style={{ marginTop: 8 }}>Commits: {t.players.map((p, i) => <span key={p.id}>{i ? ', ' : ''}<Link href={`/players/${p.id}`}>{playerName(p)}</Link> ({p.commitment})</span>)}</p>}
              <p><Link className="btn ghost" href={`/teams/${t.slug}`}>Team page →</Link></p>
            </div>);
        })}
      </div></section>
    </>
  );
}
