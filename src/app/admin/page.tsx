import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireRole } from '@/auth';
import { addSponsor, approveClaim, approveSubmission, deleteSponsor, rejectClaim, rejectSubmission, setUserRole, setPlayerPrivacy, setStreamUrl, toggleSponsor } from './actions';
import { playerName } from '@/lib/names';
import { SEASON, upcomingSince } from '@/lib/queries';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function Admin({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireRole('ADMIN');
  const { p } = await searchParams;
  const [claims, sponsors] = await Promise.all([
    prisma.claimRequest.findMany({ where: { status: 'PENDING' }, include: { player: { include: { school: true } }, user: true }, orderBy: { createdAt: 'asc' } }),
    prisma.sponsor.findMany({ orderBy: { createdAt: 'desc' } }),
  ]);
  const [pending, users, schools, players, upcoming] = await Promise.all([
    prisma.scoreSubmission.findMany({ where: { status: 'PENDING' }, include: { submitter: true }, orderBy: { createdAt: 'asc' } }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.school.findMany({ where: { state: 'FL' }, select: { id: true, name: true, city: true, sport: true }, orderBy: [{ name: 'asc' }, { sport: 'asc' }] }),
    p ? prisma.player.findMany({ where: { lastName: { contains: p, mode: 'insensitive' } }, take: 20 }) : Promise.resolve([]),
    prisma.game.findMany({ where: { season: SEASON, OR: [{ status: 'LIVE' }, { sport: 'football', status: 'SCHEDULED', date: { gte: upcomingSince() } }, { sport: { not: 'football' }, status: 'SCHEDULED', date: { gte: upcomingSince(), lte: new Date(Date.now() + 2 * 86400_000) } }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } }),
  ]);
  return (
    <section className="band"><div className="wrap">
      <h1>Admin</h1>
      <div className="card scroll"><h2>Pending scores ({pending.length})</h2>
        {pending.length ? <table><thead><tr><th>Date</th><th>Game</th><th>Round</th><th>Submitted by</th><th></th></tr></thead><tbody>
          {pending.map((s) => <tr key={s.id}><td>{s.date.toISOString().slice(0, 10)}</td><td>{s.awayName} {s.awayScore} at {s.homeName} {s.homeScore}{s.notes && <div className="sub">{s.notes}</div>}</td><td className="sub">{s.round}</td><td className="sub">{s.submitter.email} ({s.submitter.role.toLowerCase()})</td>
            <td className="r"><form action={approveSubmission.bind(null, s.id)} style={{ display: 'inline' }}><button className="btn">Approve</button></form> <form action={rejectSubmission.bind(null, s.id)} style={{ display: 'inline' }}><button className="btn ghost">Reject</button></form></td></tr>)}
        </tbody></table> : <p className="sub">Nothing waiting.</p>}
      </div>
      <div className="card scroll"><h2>Profile claims ({claims.length})</h2>
        {claims.length ? <table><tbody>{claims.map((c) => <tr key={c.id}>
          <td><Link href={`/players/${c.playerId}`}><b>{playerName(c.player)}</b></Link><div className="sub">{c.player.school?.name ?? c.player.schoolName} · {c.player.classYear}</div></td>
          <td>{c.user.email}<div className="sub">{c.relation}{c.note ? ` · ${c.note}` : ''}</div></td>
          <td className="r"><form action={approveClaim.bind(null, c.id)} style={{ display: 'inline' }}><button className="btn">Approve</button></form> <form action={rejectClaim.bind(null, c.id)} style={{ display: 'inline' }}><button className="btn ghost">Reject</button></form></td>
        </tr>)}</tbody></table> : <p className="sub">No claim requests waiting. Check the requester before approving (for example, a school or family email that matches).</p>}
      </div>
      <div className="card scroll"><h2>Sponsors ({sponsors.length})</h2>
        <p className="sub">Shown as &quot;Presented by&quot; on sport home pages, game pages and team pages. A team sponsor shows only on that team and its games; a sport sponsor on that sport; otherwise site-wide.</p>
        {!!sponsors.length && <table><tbody>{sponsors.map((sp) => <tr key={sp.id}>
          <td><a href={sp.url} target="_blank" rel="noopener"><b>{sp.name}</b></a><div className="sub">{sp.tagline}</div></td>
          <td className="sub">{sp.schoolId ? `Team: ${schools.find((x) => x.id === sp.schoolId)?.name ?? '?'}` : sp.sport ?? 'All sports'}</td>
          <td className="r"><form action={toggleSponsor.bind(null, sp.id)} style={{ display: 'inline' }}><button className="btn ghost">{sp.active ? 'Pause' : 'Turn on'}</button></form> <form action={deleteSponsor.bind(null, sp.id)} style={{ display: 'inline' }}><button className="btn ghost">Remove</button></form></td>
        </tr>)}</tbody></table>}
        <form action={addSponsor} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', alignItems: 'end' }}>
          <label>Business name<input name="name" required /></label>
          <label>Website<input name="url" required placeholder="https://" /></label>
          <label>Tagline<input name="tagline" placeholder="Proud supporter of Florida high school sports" /></label>
          <label>Logo image link (optional)<input name="imageUrl" placeholder="https://…" /></label>
          <label>Sport<select name="sport" defaultValue=""><option value="">All sports</option><option value="football">Football</option><option value="boys-soccer">Boys soccer</option><option value="girls-soccer">Girls soccer</option></select></label>
          <label>Only for one team<select name="schoolId" defaultValue=""><option value="">—</option>{schools.map((x) => <option key={x.id} value={x.id}>{x.name}{x.city ? ` (${x.city})` : ''}{x.sport !== 'football' ? ` · ${x.sport === 'boys-soccer' ? 'Boys soccer' : 'Girls soccer'}` : ''}</option>)}</select></label>
          <button className="btn">Add sponsor</button>
        </form>
      </div>
      <div className="card scroll"><h2>Users</h2><table><thead><tr><th>Email</th><th>Role and school</th></tr></thead><tbody>
        {users.map((u) => <tr key={u.id}><td>{u.email}<div className="sub">{u.name}</div></td><td>
          <form action={setUserRole} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input type="hidden" name="userId" value={u.id} />
            <select name="role" defaultValue={u.role} style={{ width: 120 }}><option>FAN</option><option>COACH</option><option>ADMIN</option></select>
            <select name="schoolId" defaultValue={u.schoolId ?? ''} style={{ width: 260 }}><option value="">No school</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` (${s.city})` : ''}{s.sport !== 'football' ? ` · ${s.sport === 'boys-soccer' ? 'Boys soccer' : 'Girls soccer'}` : ''}</option>)}</select>
            <button className="btn ghost">Save</button></form></td></tr>)}
      </tbody></table></div>
      <div className="card scroll"><h2>Game streams ({upcoming.filter((g) => g.streamUrl).length}/{upcoming.length} linked)</h2>
        <p className="sub">Paste the NFHS Network event link for each upcoming game (find it on nfhsnetwork.com → the home school&apos;s page). Leave blank to show a &ldquo;Find stream&rdquo; search link instead.</p>
        <table><tbody>{upcoming.map((g) => <tr key={g.id}>
          <td style={{ minWidth: 220 }}><b>{g.away.name} at {g.home.name}</b>{g.sport !== 'football' && <span className="sub"> ⚽ {g.sport === 'boys-soccer' ? 'boys' : 'girls'}</span>} <Link href={`/games/${g.id}/live`} className="sub">(keep score)</Link><div className="sub">{g.round} · {g.date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}</div></td>
          <td style={{ width: '60%' }}><form action={setStreamUrl} style={{ display: 'flex', gap: 8 }}><input type="hidden" name="gameId" value={g.id} />
            <input name="streamUrl" type="url" placeholder="https://www.nfhsnetwork.com/events/..." defaultValue={g.streamUrl ?? ''} />
            <button className="btn ghost">Save</button></form></td>
        </tr>)}</tbody></table>
      </div>
      <div className="card"><h2>Player profile claims</h2>
        <form action="/admin" className="form" style={{ maxWidth: 360 }}><label>Find player by last name<input name="p" defaultValue={p ?? ''} /></label></form>
        <table><tbody>{players.map((pl) => <tr key={pl.id}><td>{pl.firstName} {pl.lastName} <span className="sub">{pl.position} · {pl.classYear}</span></td><td>
          <form action={setPlayerPrivacy} style={{ display: 'flex', gap: 12, alignItems: 'center' }}><input type="hidden" name="playerId" value={pl.id} />
            <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" name="claimed" defaultChecked={pl.claimed} style={{ width: 20, minHeight: 20 }} />Verified claim</label>
            <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" name="showFullName" defaultChecked={pl.showFullName} style={{ width: 20, minHeight: 20 }} />Show full name</label>
            <button className="btn ghost">Save</button></form></td></tr>)}</tbody></table>
      </div>
    </div></section>
  );
}
