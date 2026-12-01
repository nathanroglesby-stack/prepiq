import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { logout } from '../login/actions';

export const metadata = { title: 'Your account' };
export default async function Account() {
  const session = await auth();
  if (!session?.user) redirect('/login?next=/account');
  const school = session.user.schoolId ? await prisma.school.findUnique({ where: { id: session.user.schoolId } }) : null;
  return (<section className="band"><div className="wrap" style={{ maxWidth: 640 }}>
    <h1>Your account</h1>
    <div className="card"><p><b>{session.user.name}</b><br /><span className="sub">{session.user.email}</span></p>
      <p>Role: {session.user.role.toLowerCase()}{school ? ` · ${school.name}` : ''}</p>
      <form action={logout}><button className="btn ghost">Sign out</button></form></div>
  </div></section>);
}
