import Link from 'next/link';
import { searchAll } from '@/lib/extras';
import { playerName, record } from '@/lib/names';
import { sportLabel, SPORTS, sportOf } from '@/lib/sport';

export const metadata = { title: 'Search' };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const { teams, players } = await searchAll(q);
  return (
    <section className="band"><div className="wrap">
      <h1>Search</h1>
      <form action="/search" className="form" style={{ display: 'flex', gap: 12, maxWidth: 640 }}>
        <input name="q" defaultValue={q} placeholder="Team, city or player last name" autoFocus style={{ flex: 1 }} />
        <button className="btn">Search</button>
      </form>
      {q.trim().length >= 2 && <div className="grid2" style={{ marginTop: 20 }}>
        <div className="card scroll"><h2>Teams ({teams.length})</h2>
          {teams.length ? <table><tbody>{teams.map((t) => (
            <tr key={t.id}><td><Link href={`/teams/${t.slug}`}><b>{t.name}</b></Link><div className="sub">{t.city}{t.county ? ` · ${t.county} County` : ''}</div></td>
              <td><span className="sub">{SPORTS[sportOf(t.sport)].icon} {sportLabel(t.sport)}</span></td><td className="r">{record(t.seasons[0])}{t.seasons[0]?.stateRank ? <div className="sub">No. {t.seasons[0].stateRank}</div> : null}</td></tr>
          ))}</tbody></table> : <p className="sub">No teams match.</p>}
        </div>
        <div className="card scroll"><h2>Players ({players.length})</h2>
          {players.length ? <table><tbody>{players.map((p) => (
            <tr key={p.id}><td><Link href={`/players/${p.id}`}><b>{playerName(p)}</b></Link><div className="sub">{p.position ?? ''}{p.classYear ? ` · Class of ${p.classYear}` : ''}</div></td>
              <td className="sub">{p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name}</Link> : p.schoolName}</td><td className="sub">{sportLabel(p.school?.sport ?? p.sport)}</td></tr>
          ))}</tbody></table> : <p className="sub">No players match. Players show by first initial, so search by last name.</p>}
        </div>
      </div>}
    </div></section>
  );
}
