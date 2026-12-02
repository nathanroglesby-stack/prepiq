import type { Metadata } from 'next';
import Link from 'next/link';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import './globals.css';

const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body' });
const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-display' });

export const metadata: Metadata = {
  title: { default: 'PrepIQ – Florida High School Football & Soccer', template: '%s · PrepIQ' },
  description: 'Scores, rankings, playoffs, teams and recruiting for Florida high school football and boys and girls soccer.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = session?.user?.role;
  const unread = session?.user ? await prisma.notification.count({ where: { userId: session.user.id, readAt: null } }) : 0;
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <header className="top">
          <Link className="logo" href="/">Prep<b>IQ</b></Link>
          <nav className="nav" aria-label="Main">
            <Link href="/football">Football</Link>
            <Link href="/teams">Teams</Link>
            <Link href="/recruits">Recruits</Link>
            <Link href="/playoffs">Playoffs</Link>
            <Link href="/ask">Ask PrepIQ</Link>
            <Link href="/submit">Submit a score</Link>
            {role === 'ADMIN' && <Link href="/admin">Admin</Link>}
            {session && <Link href="/following">My teams</Link>}
            {session && <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="bell">🔔{unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</Link>}
            {session ? <Link href="/account">Account</Link> : <Link href="/login">Sign in</Link>}
          </nav>
        </header>
        <nav className="sportbar" aria-label="Sport">
          <Link href="/">🏠 All sports</Link>
          <Link href="/football">🏈 Football</Link>
          <Link href="/soccer/boys">⚽ Boys soccer</Link>
          <Link href="/soccer/girls">⚽ Girls soccer</Link>
        </nav>
        <main>{children}</main>
        <footer className="band"><div className="wrap">
          PrepIQ · Florida high school football and soccer. Player names show as first initial and last name unless a player or parent has claimed the profile. <Link href="/about">About our data</Link>
        </div></footer>
      </body>
    </html>
  );
}
