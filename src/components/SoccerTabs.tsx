import Link from 'next/link';

export function SoccerTabs({ g, page }: { g: 'boys' | 'girls'; page: 'home' | 'teams' }) {
  const href = (x: string) => `/soccer/${x}${page === 'teams' ? '/teams' : ''}`;
  return (
    <div className="chips" style={{ marginTop: 0 }}>
      <Link className="chip" aria-current={g === 'boys'} href={href('boys')}>⚽ Boys</Link>
      <Link className="chip" aria-current={g === 'girls'} href={href('girls')}>⚽ Girls</Link>
      <span style={{ width: 12 }} />
      <Link className="chip" aria-current={page === 'home'} href={`/soccer/${g}`}>Scores</Link>
      <Link className="chip" aria-current={page === 'teams'} href={`/soccer/${g}/teams`}>Rankings &amp; teams</Link>
    </div>
  );
}
