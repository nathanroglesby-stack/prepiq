'use client';
/* "Recently viewed": team pages remember themselves on this device so you can jump back without searching. */
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Recent = { slug: string; name: string; sub: string };
const KEY = 'prepiq-recent';

export function recentTeams(): Recent[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.slice(0, 6) : []; } catch { return []; }
}

/** Put on team pages. */
export function TrackView({ slug, name, sub }: Recent) {
  useEffect(() => {
    try { const list = recentTeams().filter((r) => r.slug !== slug); localStorage.setItem(KEY, JSON.stringify([{ slug, name, sub }, ...list].slice(0, 8))); } catch {}
  }, [slug, name, sub]);
  return null;
}

/** Chips of recently viewed teams (renders nothing until there are some). */
export function RecentTeams({ title = 'Jump back in' }: { title?: string }) {
  const [list, setList] = useState<Recent[]>([]);
  useEffect(() => setList(recentTeams()), []);
  if (!list.length) return null;
  return (
    <div className="recent"><span className="sub">{title}:</span>
      {list.map((r) => <Link key={r.slug} className="chip" href={`/teams/${r.slug}`} title={r.sub}>{r.name}</Link>)}
    </div>
  );
}
