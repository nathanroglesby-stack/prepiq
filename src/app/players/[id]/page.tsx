import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { rating } from '@/lib/queries';
import { height, playerName } from '@/lib/names';
import { CommitTag, RatingCell } from '@/components/Rating';

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await prisma.player.findUnique({ where: { id: (await params).id }, include: { school: true, ratings: true, stats: { orderBy: { season: 'desc' } } } });
  if (!p) notFound();
  const ind = rating(p, 'INDUSTRY');
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0 }}>{p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name}</Link> : p.schoolName}{p.jersey ? ` · #${p.jersey}` : ''} · {p.position} · Class of {p.classYear}</p>
        <h1>{playerName(p)}</h1>
        <p>{[height(p.heightIn), p.weightLb ? `${p.weightLb} lb` : ''].filter(Boolean).join(' · ')}</p>
        <div><CommitTag commitment={p.commitment} status={p.commitStatus} /></div>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <div className="card"><h2>Recruiting ratings</h2><table><tbody>
          <tr><td>ESPN</td><td className="r"><RatingCell r={rating(p, 'ESPN')} /></td></tr>
          <tr><td>Rivals / On3</td><td className="r"><RatingCell r={rating(p, 'RIVALS_ON3')} /></td></tr>
          <tr><td>247Sports</td><td className="r"><RatingCell r={rating(p, 'SPORTS247')} /></td></tr>
          <tr><td>Industry composite</td><td className="r">{ind ? <><b>{ind.rating.toFixed(2)}</b><div className="sub">FL No. {ind.stateRank} · Natl No. {ind.natRank}</div></> : <span className="sub">Not rated</span>}</td></tr>
        </tbody></table></div>
        {p.stats.map((s) => (
          <div className="card" key={s.id}><h2>{s.season} season</h2><div className="kpis">{[
            ['Pass yds', s.passYds], ['Pass TD', s.passTd], ['INT', s.passInt], ['Rush yds', s.rushYds], ['Rush TD', s.rushTd], ['Rec yds', s.recYds], ['Rec TD', s.recTd],
          ].filter(([, v]) => v).map(([k, v]) => <div key={k as string}><div className="sub">{k}</div><div className="num" style={{ fontSize: 28 }}>{v as number}</div></div>)}</div></div>
        ))}
        {!p.claimed && <div className="card"><h2>Is this you?</h2><p className="sub">Players and parents can claim this profile to add highlights and choose to show a full name. Email the site admin from your school or family account to verify.</p></div>}
      </div></section>
    </>
  );
}
