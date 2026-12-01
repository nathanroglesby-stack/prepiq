import { stars } from '@/lib/names';

export function RatingCell({ r }: { r?: { rating: number; stars: number | null; stateRank: number | null } | null }) {
  if (!r) return <span className="sub">Not rated</span>;
  return (<><span className="stars">{stars(r.stars)}</span><div className="sub">{r.rating}{r.stateRank ? ` · FL No. ${r.stateRank}` : ''}</div></>);
}

export function CommitTag({ commitment, status }: { commitment: string | null; status: string | null }) {
  if (status === 'Decommitted') return <span className="tag t-warn">Decommitted</span>;
  if (commitment) return <span className="tag t-yes">{commitment}</span>;
  return <span className="tag t-no">Uncommitted</span>;
}
