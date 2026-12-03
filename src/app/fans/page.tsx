import Link from 'next/link';
import { auth } from '@/auth';
import { BADGES, fanScores } from '@/lib/fans';

export const metadata = { title: 'Top fans' };
export const dynamic = 'force-dynamic';

export default async function Fans() {
  const session = await auth();
  const fans = await fanScores();
  const meIdx = session?.user ? fans.findIndex((f) => f.userId === session.user.id) : -1;
  const me = meIdx >= 0 ? fans[meIdx] : null;
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">Points for picks, game check-ins, photos, polls and chat</p><h1>Top fans</h1></div>
      {session?.user ? (me ? <div className="card"><h2>You: No. {meIdx + 1} with {me.points} points</h2>
          <div className="kpis">{([['Correct picks', `${me.correct}/${me.picked}`], ['Current streak', me.streak], ['Best streak', me.best], ['Check-ins', me.checkIns], ['Photos', me.photos], ['Poll votes', me.votes]] as [string, string | number][]).map(([k, v]) => <div key={k}><div className="sub">{k}</div><div className="num" style={{ fontSize: 26 }}>{v}</div></div>)}</div>
          {!!me.badges.length && <p>{me.badges.map((b) => <span key={b.label} className="tag t-yes" style={{ marginRight: 6 }} title={b.hint}>{b.icon} {b.label}</span>)}</p>}
        </div> : <div className="card"><p>You don&apos;t have points yet. Make some <Link href="/pickem">Pick&apos;em picks</Link>, vote in a <Link href="/polls">poll</Link>, or check in at a game from its game page.</p></div>)
        : <div className="card"><p><Link href="/login?next=/fans">Sign in</Link> to earn points and badges.</p></div>}
      <div className="grid2">
        <div className="card scroll"><h2>Leaderboard</h2>
          {fans.length ? <table><thead><tr><th className="r">#</th><th>Fan</th><th className="r">Points</th><th className="r">Picks</th><th>Badges</th></tr></thead><tbody>
            {fans.slice(0, 100).map((f, i) => <tr key={f.userId} className={f.userId === session?.user?.id ? 'hl' : undefined}><td className="r num">{i + 1}</td><td><b>{f.name}</b>{f.streak >= 3 && <span className="sub"> 🔥{f.streak}</span>}</td><td className="r num">{f.points}</td><td className="r sub">{f.correct}/{f.picked}</td><td>{f.badges.map((b) => <span key={b.label} title={`${b.label}: ${b.hint}`}>{b.icon}</span>)}</td></tr>)}
          </tbody></table> : <p className="sub">No points yet this season.</p>}
        </div>
        <div className="card"><h2>How it works</h2>
          <table><tbody>{[['Correct Pick’em pick', 10], ['Check in at a game', 5], ['Approved game photo', 5], ['Poll or Player of the Week vote', 2], ['Chat message (up to 5 per game)', 1]].map(([k, v]) => <tr key={k as string}><td>{k}</td><td className="r num">+{v}</td></tr>)}</tbody></table>
          <h3 style={{ marginTop: 16 }}>Badges</h3>
          <table><tbody>{BADGES.map((b) => <tr key={b.label}><td style={{ fontSize: 22, width: 36 }}>{b.icon}</td><td><b>{b.label}</b><div className="sub">{b.hint}</div></td></tr>)}</tbody></table>
          <p className="sub">Check-ins are on the honor system. Each team page also lists its top fans.</p>
        </div>
      </div>
    </div></section>
  );
}
