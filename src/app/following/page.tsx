import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { SEASON, upcomingSince } from '@/lib/queries';
import { record } from '@/lib/names';
import { Watch } from '@/components/Watch';
import { FollowButton } from '@/components/FollowButton';
import { sportLabel } from '@/lib/sport';
import { OfflineSave } from '@/components/SiteSettings';

export const metadata = { title: 'My teams' };
export const dynamic = 'force-dynamic';
const ET = 'America/New_York';

export default async function Following() {
  const session = await auth();
  if (!session?.user) redirect('/login?next=/following');
  const follows = await prisma.follow.findMany({
    where: { userId: session.user.id }, orderBy: { createdAt: 'asc' },
    include: { school: { include: { seasons: { where: { season: SEASON } }, _count: { select: { followers: true } } } } },
  });
  const ids = follows.map((f) => f.schoolId);
  const games = ids.length ? await prisma.game.findMany({
    where: { season: SEASON, OR: [{ homeId: { in: ids } }, { awayId: { in: ids } }] }, include: { home: true, away: true }, orderBy: { date: 'asc' },
  }) : [];
  return (
    <section className="band"><div className="wrap">
      <div><p className="sub">Teams you follow · you get an alert when they have a new game or a final score</p><h1>My teams</h1></div>
      {!!follows.length && <OfflineSave urls={['/following', ...follows.map((f) => `/teams/${f.school.slug}`), ...games.filter((g) => g.status !== 'FINAL' && g.date >= upcomingSince()).slice(0, 20).map((g) => `/games/${g.id}`)]} />}
      {!follows.length && <div className="card"><p>You&apos;re not following any teams yet. Open any team from <Link href="/teams">the rankings</Link> and tap <b>☆ Follow</b>.</p></div>}
      <div className="grid2">{follows.map(({ school: t }) => {
        const mine = games.filter((g) => g.homeId === t.id || g.awayId === t.id);
        const since = upcomingSince();
        const next = mine.find((g) => g.status === 'LIVE') ?? mine.find((g) => g.status === 'SCHEDULED' && g.date >= since);
        const last = [...mine].reverse().find((g) => g.status === 'FINAL');
        const line = (g: (typeof mine)[number]) => { const home = g.homeId === t.id; const opp = home ? g.away : g.home; return `${home ? 'vs' : 'at'} ${opp.name}`; };
        return (
          <div className="card" key={t.id}>
            <h2 style={{ marginBottom: 4 }}><Link href={`/teams/${t.slug}`}>{t.name}</Link> <small className="sub">{sportLabel(t.sport)}</small></h2>
            <p className="sub" style={{ marginTop: 0 }}>{t.city} · {t.classification ?? t.association} · {record(t.seasons[0])}{t.seasons[0]?.stateRank ? ` · FL No. ${t.seasons[0].stateRank}` : ''}</p>
            {last && <p><span className="sub">Last game:</span> <Link href={`/games/${last.id}`}><b>{(() => { const home = last.homeId === t.id; const us = home ? last.homeScore! : last.awayScore!, them = home ? last.awayScore! : last.homeScore!; return `${us > them ? 'W' : us < them ? 'L' : 'T'} ${us}–${them}`; })()}</b></Link> {line(last)} <span className="sub">({last.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })})</span></p>}
            {next ? <p><span className="sub">Next:</span> <Link href={`/games/${next.id}`}><b>{line(next)}</b></Link> <span className="sub">{next.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET })}</span> <Watch streamUrl={next.streamUrl} homeName={next.home.name} status={next.status} small /></p>
              : <p className="sub">No upcoming games scheduled.</p>}
            <FollowButton schoolId={t.id} following back="/following" count={t._count.followers} />
          </div>);
      })}</div>
    </div></section>
  );
}
