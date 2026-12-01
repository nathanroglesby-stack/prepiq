import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { record } from '@/lib/names';
import { SEASON, upcomingSince } from '@/lib/queries';
import { Watch } from '@/components/Watch';
import { BoxTables } from '@/components/BoxTables';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const g = await prisma.game.findUnique({ where: { id: (await params).id }, include: { home: true, away: true } });
  return { title: g ? `${g.away.name} at ${g.home.name}` : 'Game' };
}

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  const g = await prisma.game.findUnique({
    where: { id: (await params).id },
    include: { home: withSeason, away: withSeason, playerStats: { include: { player: true } } },
  });
  if (!g) notFound();
  const fin = g.status === 'FINAL';
  const when = g.date.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const side = (t: typeof g.home, score: number | null, won: boolean) => (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <Link href={`/teams/${t.slug}`} style={{ color: '#fff' }}><h2 style={{ margin: 0 }}>{t.name}</h2></Link>
      <div className="sub" style={{ color: '#D9EADF' }}>{t.city}{t.state && t.state !== 'FL' ? `, ${t.state}` : ''} · {record(t.seasons[0])}</div>
      <div className="num" style={{ fontSize: 64, fontWeight: won ? 800 : 500, opacity: fin && !won ? 0.7 : 1 }}>{fin ? score : '–'}</div>
    </div>);
  const homeWon = fin && g.homeScore! > g.awayScore!; const awayWon = fin && g.awayScore! > g.homeScore!;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0, textAlign: 'center' }}>{fin ? 'FINAL' : g.date < upcomingSince() ? 'NO SCORE REPORTED' : 'UPCOMING'} · {g.round ?? 'Game'} · {when}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12 }}>
          {side(g.away, g.awayScore, awayWon)}<div className="num" style={{ fontSize: 28 }}>at</div>{side(g.home, g.homeScore, homeWon)}
        </div>
        {(fin ? !!g.streamUrl : g.date >= upcomingSince()) && <p style={{ textAlign: 'center' }}><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={g.status} /></p>}
      </div></section>
      <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => (
          <div className="card" key={t.id}><h2>{t.name} box score</h2>
            <BoxTables lines={g.playerStats.filter((l) => l.schoolId === t.id)} />
          </div>
        ))}
      </div></section>
    </>
  );
}
