import { prisma } from '@/lib/db';
import { auth } from '@/auth';
import SubmitForm from './SubmitForm';

export const metadata = { title: 'Submit a score' };

export default async function Submit() {
  const session = await auth();
  const [schools, mine] = await Promise.all([
    prisma.school.findMany({ select: { name: true, city: true }, orderBy: { name: 'asc' } }),
    prisma.scoreSubmission.findMany({ where: { submitterId: session!.user.id }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  return (
    <section className="band"><div className="wrap grid2" style={{ maxWidth: 1000 }}>
      <div className="card"><h1 style={{ fontSize: 36 }}>Submit a score</h1><p className="sub">Reports are reviewed by PrepIQ staff before they post.</p>
        <SubmitForm schools={[...new Set(schools.map((s) => s.name))]} /></div>
      <div className="card"><h2>Your reports</h2>
        {mine.length ? <table><tbody>{mine.map((s) => <tr key={s.id}><td className="sub">{s.date.toISOString().slice(0, 10)}</td><td>{s.awayName} {s.awayScore}<br />{s.homeName} {s.homeScore}</td><td className="r"><span className={`tag ${s.status === 'APPROVED' ? 't-yes' : s.status === 'REJECTED' ? 't-no' : 't-warn'}`}>{s.status.toLowerCase()}</span></td></tr>)}</tbody></table> : <p className="sub">No reports yet.</p>}
      </div>
    </div></section>
  );
}
