import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { PollCard } from '@/components/PollCard';

export const metadata = { title: 'Polls and Player of the Week' };
export const dynamic = 'force-dynamic';

export default async function Polls() {
  const session = await auth();
  const polls = await prisma.poll.findMany({ include: { options: { include: { _count: { select: { votes: true } } } } }, orderBy: { createdAt: 'desc' }, take: 30 });
  const mine = session?.user ? await prisma.pollVote.findMany({ where: { userId: session.user.id } }) : [];
  const open = polls.filter((p) => p.closesAt.getTime() > Date.now()), closed = polls.filter((p) => p.closesAt.getTime() <= Date.now());
  const card = (p: (typeof polls)[number]) => <PollCard key={p.id} poll={p} myVote={mine.find((v) => v.pollId === p.id)?.optionId} signedIn={!!session?.user} />;
  return (
    <section className="band"><div className="wrap">
      <h1>Polls and Player of the Week</h1>
      <p className="sub">One vote per account per poll; you can change it until the poll closes.</p>
      <h2>Open now</h2>
      <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>{open.map(card)}</div>
      {!open.length && <p className="sub">No open polls right now.</p>}
      {!!closed.length && <><h2>Results</h2><div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>{closed.map(card)}</div></>}
    </div></section>
  );
}
