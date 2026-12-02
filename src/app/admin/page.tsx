import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireRole } from '@/auth';
import { approveSubmission, rejectSubmission, setUserRole, setPlayerPrivacy, setStreamUrl } from './actions';
import { SEASON, upcomingSince } from '@/lib/queries';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function Admin({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireRole('ADMIN');
  const { p } = await searchParams;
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
