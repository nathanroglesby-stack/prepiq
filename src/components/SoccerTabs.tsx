import Link from 'next/link';

type Page = 'home' | 'teams' | 'recruits' | 'playoffs';
const PAGES: [Page, string, string][] = [['home', '', 'Scores'], ['teams', '/teams', 'Teams'], ['recruits', '/recruits', 'Recruits'], ['playoffs', '/playoffs', 'Playoffs']];

/** Boys/girls switch plus the same sections football has: Scores, Teams, Recruits, Playoffs. */
export function SoccerTabs({ g, page }: { g: 'boys' | 'girls'; page: Page }) {
  const sub = PAGES.find(([p]) => p === page)![1];
  return (
    <div className="chips" style={{ marginTop: 0 }}>
      <Link className="chip" aria-current={g === 'boys'} href={`/soccer/boys${sub}`}>⚽ Boys</Link>
      <Link className="chip" aria-current={g === 'girls'} href={`/soccer/girls${sub}`}>⚽ Girls</Link>
      <span style={{ width: 12 }} />
      {PAGES.map(([p, path, label]) => <Link key={p} className="chip" aria-current={page === p} href={`/soccer/${g}${path}`}>{label}</Link>)}
    </div>
  );
}
