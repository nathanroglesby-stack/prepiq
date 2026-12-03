import Link from 'next/link';
import { topPerformers, ET } from '@/lib/extras';
import { playerName } from '@/lib/names';
import { isBasketball, isSoccer } from '@/lib/sport';

const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET });

/** "This week's top performers": best individual game lines plus biggest wins and upsets. */
export async function TopPerformers({ sport }: { sport: string }) {
  const t = await topPerformers(sport);
  const soccer = isSoccer(sport);
  type L = (typeof t.passing)[number];
  const vs = (l: L) => (l.game.homeId === l.schoolId ? l.game.away.name : l.game.home.name);
  const block = (title: string, list: L[], stat: (l: L) => string) => !!list.length && (
    <div className="card" key={title}><h3>{title}</h3><table><tbody>{list.map((l) => (
      <tr key={l.id}><td><Link href={`/players/${l.playerId}`}><b>{playerName(l.player)}</b></Link><div className="sub">{l.school.name} vs {vs(l)} · <Link href={`/games/${l.gameId}`}>{day(l.game.date)}</Link></div></td><td className="r num">{stat(l)}</td></tr>
    ))}</tbody></table></div>);
  const blocks = isBasketball(sport)
    ? [block('Big games', t.scoring, (l) => `${l.points} pts${l.rebounds ? `, ${l.rebounds} reb` : ''}${l.assists ? `, ${l.assists} ast` : ''}`)]
    : soccer
    ? [block('Goals and assists', t.goals, (l) => `${l.goals} G, ${l.assists} A`)]
    : [
        block('Passing', t.passing, (l) => `${l.passComp}/${l.passAtt}, ${l.passYds} yds, ${l.passTd} TD`),
        block('Rushing', t.rushing, (l) => `${l.rushAtt} car, ${l.rushYds} yds, ${l.rushTd} TD`),
        block('Receiving', t.receiving, (l) => `${l.rec} rec, ${l.recYds} yds, ${l.recTd} TD`),
        block('Defense', t.defense, (l) => `${l.tackles} tkl${l.sacks ? `, ${l.sacks} sk` : ''}${l.ints ? `, ${l.ints} INT` : ''}`),
      ];
  const any = blocks.some(Boolean) || t.blowouts.length || t.upsets.length || t.liveGoals.length;
  if (!any) return null;
  return (
    <section className="band"><div className="wrap">
      <h2 style={{ marginBottom: 4 }}>Top performers</h2>
      <p className="sub" style={{ marginTop: 0 }}>{day(t.start)} – {day(t.end)}</p>
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {blocks}
        {!!t.liveGoals.length && <div className="card"><h3>Multi-goal games (scored live)</h3><table><tbody>{t.liveGoals.map((g) => (
          <tr key={g.playerId + g.gameId}><td><Link href={`/players/${g.playerId}`}><b>{g.name}</b></Link></td><td className="r"><Link href={`/games/${g.gameId}`}>{g.n === 3 ? 'Hat trick' : `${g.n} goals`}</Link></td></tr>
        ))}</tbody></table></div>}
        {!!t.upsets.length && <div className="card"><h3>Upsets</h3><table><tbody>{t.upsets.map((u) => (
          <tr key={u.g.id}><td><Link href={`/games/${u.g.id}`}><b>{u.w.name}</b> {u.wr < 999 ? `(No. ${u.wr})` : '(unranked)'} beat {u.l.name} (No. {u.lr})</Link><div className="sub">{u.g.awayScore}–{u.g.homeScore} · {day(u.g.date)}</div></td></tr>
        ))}</tbody></table></div>}
        {!!t.blowouts.length && <div className="card"><h3>Biggest wins</h3><table><tbody>{t.blowouts.map((g) => (
          <tr key={g.id}><td><Link href={`/games/${g.id}`}>{g.away.name} {g.awayScore}, {g.home.name} {g.homeScore}</Link><div className="sub">{day(g.date)}</div></td></tr>
        ))}</tbody></table></div>}
      </div>
    </div></section>
  );
}
