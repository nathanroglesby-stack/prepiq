import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { logout } from '../login/actions';
import { saveTexts } from './actions';

export const metadata = { title: 'Your account' };
export default async function Account() {
  const session = await auth();
  if (!session?.user) redirect('/login?next=/account');
  const me = await prisma.user.findUnique({ where: { id: session.user.id } });
  const textsReady = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_FROM);
  const school = session.user.schoolId ? await prisma.school.findUnique({ where: { id: session.user.schoolId } }) : null;
  return (<section className="band"><div className="wrap" style={{ maxWidth: 640 }}>
    <h1>Your account</h1>
    <div className="card"><p><b>{session.user.name}</b><br /><span className="sub">{session.user.email}</span></p>
      <p>Role: {session.user.role.toLowerCase()}{school ? ` · ${school.name}` : ''}</p>
      <form action={logout}><button className="btn ghost">Sign out</button></form></div>
    <div className="card"><h2>Text-message alerts</h2>
      <p className="sub">Get a text for kickoffs, scores and finals from the teams you follow. Message and data rates may apply; reply STOP to any text to opt out.</p>
      {!textsReady && <p className="sub"><b>Text alerts aren&apos;t switched on for the site yet.</b> You can save your number now and texts will start once they are.</p>}
      <form action={saveTexts} className="form" style={{ display: 'grid', gap: 8 }}>
        <label>Mobile number (US)<input name="phone" type="tel" defaultValue={me?.phone?.replace(/^\+1/, '') ?? ''} placeholder="813 555 1234" /></label>
        <label style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" name="smsAlerts" defaultChecked={me?.smsAlerts} style={{ width: 'auto' }} /> Text me alerts for teams I follow</label>
        <label style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" name="consent" defaultChecked={me?.smsAlerts} style={{ width: 'auto' }} /> I agree to receive automated texts from PrepIQ at this number</label>
        <button className="btn">Save</button>
      </form>
      {me?.smsAlerts && <p className="sub">✓ Text alerts are on for {me.phone}.</p>}
    </div>
  </div></section>);
}
