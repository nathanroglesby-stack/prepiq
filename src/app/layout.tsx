import type { Metadata } from 'next';
import Link from 'next/link';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import './globals.css';
import { Dropdown, SportBar, SportNav } from '@/components/SportNav';
import { SearchBox } from '@/components/SearchBox';
import { SiteSettings, settingsScript } from '@/components/SiteSettings';

const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body' });
const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-display' });

export const metadata: Metadata = {
  title: { default: 'PrepIQ – Florida High School Sports', template: '%s · PrepIQ' },
  description: 'Scores, rankings, playoffs, teams and recruiting for Florida high school football and boys and girls soccer.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = session?.user?.role;
  const unread = session?.user ? await prisma.notification.count({ where: { userId: session.user.id, readAt: null } }) : 0;
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: settingsScript }} /></head>
      <body>
        <header className="top">
          <Link className="logo" href="/">Prep<b>IQ</b></Link>
          <nav className="nav" aria-label="Main"><SportNav /></nav>
          <SearchBox />
          <div className="me">
            {session && <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="bell">🔔{unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</Link>}
            {session ? <Dropdown label="👤 ▾" align="right">
                <Link href="/following">⭐ My teams</Link>
                <Link href="/fans">🔥 My points</Link>
                {(role === 'COACH' || role === 'ADMIN') && <Link href="/coach">✏️ Coach tools</Link>}
                {role === 'ADMIN' && <Link href="/admin">🛠 Admin</Link>}
                <Link href="/account">⚙️ Account</Link>
              </Dropdown> : <Link href="/login" className="signin">Sign in</Link>}
          </div>
        </header>
        <SportBar />
        <main>{children}</main>
        <footer className="band"><div className="wrap">
          <SiteSettings />
          <div>PrepIQ · Florida high school football, basketball and soccer. Player names show as first initial and last name unless a player or parent has claimed the profile. <Link href="/about">About our data</Link></div>
        </div></footer>
      </body>
    </html>
  );
}
