import Link from 'next/link';
import { vote } from '@/app/polls/actions';

type Poll = { id: string; question: string; kind: string; closesAt: Date; options: { id: string; label: string; playerId: string | null; _count: { votes: number } }[] };

/** A poll with vote buttons while open, and results bars. */
export function PollCard({ poll, myVote, signedIn }: { poll: Poll; myVote?: string | null; signedIn: boolean }) {
  const total = poll.options.reduce((n, o) => n + o._count.votes, 0);
  const open = poll.closesAt.getTime() > Date.now();
  const sorted = open ? poll.options : [...poll.options].sort((a, b) => b._count.votes - a._count.votes);
  return (
    <div className="card"><h3 style={{ marginTop: 0 }}>{poll.kind === 'POTW' ? '⭐ ' : '📊 '}{poll.question}</h3>
      <p className="sub" style={{ marginTop: 0 }}>{total} vote{total === 1 ? '' : 's'} · {open ? `closes ${poll.closesAt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' })}` : 'final results'}</p>
      {sorted.map((o, i) => { const pct = total ? Math.round((o._count.votes / total) * 100) : 0; return (
        <form key={o.id} action={vote} style={{ marginBottom: 6 }}>
          <input type="hidden" name="pollId" value={poll.id} /><input type="hidden" name="optionId" value={o.id} />
          <button className="pollopt" disabled={!open || !signedIn} aria-pressed={myVote === o.id} style={{ ['--pct' as any]: `${pct}%` }}>
            <span>{!open && i === 0 && total ? '🏆 ' : ''}{myVote === o.id ? '✓ ' : ''}{o.label}</span><b>{pct}%</b>
          </button>
          {o.playerId && <Link className="sub" href={`/players/${o.playerId}`} style={{ fontSize: 12 }}>Player page</Link>}
        </form>); })}
      {open && !signedIn && <p className="sub"><Link href="/login?next=/polls">Sign in to vote</Link></p>}
    </div>
  );
}
