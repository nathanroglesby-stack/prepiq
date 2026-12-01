import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import PushToggle from '@/components/PushToggle';
import { markAllRead } from '@/app/follow/actions';

export const metadata = { title: 'Notifications' };
export const dynamic = 'force-dynamic';

export default async function Notifications() {
  const session = await auth();
  if (!session?.user) redirect('/login?next=/notifications');
  const items = await prisma.notification.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <section className="band"><div className="wrap grid2" style={{ alignItems: 'start' }}>
      <div className="card"><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h1 style={{ fontSize: 36, margin: 0 }}>Notifications</h1>
        {!!unread && <form action={markAllRead}><button className="btn ghost">Mark all read</button></form>}
      </div>
        {!items.length && <p className="sub">Nothing yet. <Link href="/teams">Follow a team</Link> to get alerts about new games and final scores.</p>}
        <table><tbody>{items.map((n) => <tr key={n.id} style={n.readAt ? undefined : { background: 'var(--hl, #FFF6E5)' }}>
          <td><Link href={n.url}><b>{n.title}</b></Link><div className="sub">{n.body}</div></td>
          <td className="sub r" style={{ whiteSpace: 'nowrap' }}>{n.createdAt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}</td>
        </tr>)}</tbody></table>
      </div>
      <div style={{ display: 'grid', gap: 20 }}>
        <PushToggle />
        <div className="card"><h2>My teams</h2><p className="sub">Manage the teams you follow on <Link href="/following">My teams</Link>.</p></div>
      </div>
    </div></section>
  );
}
