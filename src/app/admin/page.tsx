import { prisma } from '@/lib/db';
import { requireRole } from '@/auth';
import { approveSubmission, rejectSubmission, setUserRole, setPlayerPrivacy } from './actions';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function Admin({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireRole('ADMIN');
  const { p } = await searchParams;
  const [pending, users, schools, players] = await Promise.all([
    prisma.scoreSubmission.findMany({ where: { status: 'PENDING' }, include: { submitter: true }, orderBy: { createdAt: 'asc' } }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.school.findMany({ select: { id: true, name: true, city: true }, orderBy: { name: 'asc' } }),
    p ? prisma.player.findMany({ where: { lastName: { contains: p, mode: 'insensitive' } }, take: 20 }) : Promise.resolve([]),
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
            <select name="schoolId" defaultValue={u.schoolId ?? ''} style={{ width: 260 }}><option value="">No school</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` (${s.city})` : ''}</option>)}</select>
            <button className="btn ghost">Save</button></form></td></tr>)}
      </tbody></table></div>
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
