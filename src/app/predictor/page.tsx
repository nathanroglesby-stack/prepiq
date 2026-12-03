import Link from 'next/link';
import { prisma } from '@/lib/db';
import { DIVISIONS, PLAYOFF_ROUNDS, SEASON, splitRound } from '@/lib/queries';
import { Predictor, type Division } from '@/components/Predictor';

export const metadata = { title: 'Playoff predictor' };
export const revalidate = 300;

/* Builds each football playoff bracket from its latest round: games still to play are open picks,
   finished games carry their real winner forward. */
export default async function PredictorPage() {
  const games = (await prisma.game.findMany({ where: { season: SEASON, sport: 'football' }, include: { home: true, away: true, }, orderBy: [{ date: 'asc' }, { id: 'asc' }] }))
    .filter((g) => g.round && PLAYOFF_ROUNDS.test(g.round)).map((g) => ({ ...g, ...splitRound(g.round) }));
  const divisions: Division[] = [];
  for (const d of DIVISIONS) {
    const dg = games.filter((g) => g.division === d);
    if (!dg.length) continue;
    const lastStage = [...dg].sort((a, b) => b.date.getTime() - a.date.getTime())[0].stage;
    const round = dg.filter((g) => g.stage === lastStage);
    const allFinal = round.every((g) => g.status === 'FINAL');
    if (allFinal && round.length === 1) {
      const g = round[0]; const w = g.homeScore! > g.awayScore! ? g.home : g.away;
      divisions.push({ name: d, stage: lastStage, champion: { slug: w.slug, name: w.name }, games: [] });
      continue;
    }
    divisions.push({ name: d, stage: lastStage, champion: null, games: round.map((g) => ({
      id: g.id, date: g.date.toISOString(),
      away: { slug: g.away.slug, name: g.away.name }, home: { slug: g.home.slug, name: g.home.name },
      winner: g.status === 'FINAL' && g.homeScore !== g.awayScore ? (g.homeScore! > g.awayScore! ? g.home.slug : g.away.slug) : null,
    })) });
  }
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">{SEASON} football playoffs · pick every remaining game and share your bracket</p><h1>Playoff predictor</h1>
        <p className="note">Games already played are filled in. Your picks are saved in the link, so sharing it shows your exact bracket. Real results: <Link href="/playoffs">Playoffs</Link>.</p></div>
      {divisions.length ? <Predictor divisions={divisions} /> : <div className="card"><p>The playoff brackets aren&apos;t set yet.</p></div>}
    </div></section>
  );
}
