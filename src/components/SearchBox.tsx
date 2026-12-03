'use client';
/* Search that answers as you type: teams and players appear under the box, arrow keys + Enter open one.
   With an empty box it shows the teams you looked at recently, so getting back to them is one tap. */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { recentTeams } from './RecentTeams';

type Hit = { href: string; name: string; sub: string };

export function SearchBox({ big = false, placeholder = 'Search teams & players' }: { big?: boolean; placeholder?: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ teams: Hit[]; players: Hit[] }>({ teams: [], players: [] });
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setHits({ teams: [], players: [] }); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => { fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal }).then((r) => r.json()).then(setHits).catch(() => {}); }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);
  useEffect(() => { const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('click', close); return () => document.removeEventListener('click', close); }, []);
  const recent: Hit[] = open && q.trim().length < 2 ? recentTeams().map((r) => ({ href: `/teams/${r.slug}`, name: r.name, sub: `Recently viewed · ${r.sub}` })) : [];
  const list = [...recent, ...hits.teams, ...hits.players];
  useEffect(() => setSel(-1), [q]);
  const go = (href: string) => { setOpen(false); setQ(''); router.push(href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setSel((s) => Math.min(list.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(-1, s - 1)); }
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Enter') { e.preventDefault(); if (sel >= 0 && list[sel]) go(list[sel].href); else if (list.length === 1) go(list[0].href); else if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`); }
  };
  const section = (title: string, items: Hit[], offset: number) => !!items.length && <div key={title}><div className="dd-h">{title}</div>{items.map((h, i) => (
    <a key={h.href} href={h.href} role="option" aria-selected={sel === offset + i} className={sel === offset + i ? 'on' : undefined} onMouseEnter={() => setSel(offset + i)} onClick={(e) => { e.preventDefault(); go(h.href); }}>
      <b>{h.name}</b><span className="sub">{h.sub}</span></a>))}</div>;
  return (
    <div ref={box} className={`sbox${big ? ' big' : ''}`} role="search">
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        placeholder={placeholder} aria-label="Search teams and players" role="combobox" aria-expanded={open && list.length > 0} aria-autocomplete="list" autoComplete="off" />
      {open && (list.length > 0 || q.trim().length >= 2) && <div className="sbox-menu" role="listbox">
        {section('Recent', recent, 0)}
        {section('Teams', hits.teams, recent.length)}
        {section('Players', hits.players, recent.length + hits.teams.length)}
        {q.trim().length >= 2 && <a href={`/search?q=${encodeURIComponent(q.trim())}`} className="sbox-all" onClick={(e) => { e.preventDefault(); go(`/search?q=${encodeURIComponent(q.trim())}`); }}>See all results for “{q.trim()}” →</a>}
      </div>}
    </div>
  );
}
