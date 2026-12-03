'use client';
/* Site navigation.
   - The sport bar (second row) switches sports in one tap.
   - The main menu shows only the 4–6 sections of the sport you're in (Scores, Rankings, Playoffs…);
     everything else (fan games, history, tools) lives in one "More" menu instead of a long scrolling row.
   Pages that belong to one team or game report their sport with <SportMarker />, and the choice is
   remembered for pages that aren't tied to a sport. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

type S = 'home' | 'football' | 'boys-basketball' | 'girls-basketball' | 'boys-soccer' | 'girls-soccer';
const KEY = 'prepiq-sport';
const EVT = 'prepiq-sport';

const MENUS: Record<S, { label: string; home: string; links: [string, string][] }> = {
  home: { label: 'All sports', home: '/', links: [['/gameday', 'Game day'], ['/pickem', "Pick'em"], ['/rivalries', 'Rivalries'], ['/commits', 'Commits'], ['/county', 'Your county']] },
  football: { label: '🏈 Football', home: '/football', links: [['/football', 'Scores'], ['/teams', 'Rankings'], ['/playoffs', 'Playoffs'], ['/recruits', 'Recruits'], ['/leaders/football', 'Stats'], ['/power/football', 'Power']] },
  'boys-basketball': { label: '🏀 Boys basketball', home: '/basketball/boys', links: [['/basketball/boys', 'Scores'], ['/basketball/boys/teams', 'Rankings'], ['/basketball/boys/playoffs', 'Playoffs'], ['/leaders/boys-basketball', 'Stats'], ['/power/boys-basketball', 'Power']] },
  'girls-basketball': { label: '🏀 Girls basketball', home: '/basketball/girls', links: [['/basketball/girls', 'Scores'], ['/basketball/girls/teams', 'Rankings'], ['/basketball/girls/playoffs', 'Playoffs'], ['/leaders/girls-basketball', 'Stats'], ['/power/girls-basketball', 'Power']] },
  'boys-soccer': { label: '⚽ Boys soccer', home: '/soccer/boys', links: [['/soccer/boys', 'Scores'], ['/soccer/boys/teams', 'Rankings'], ['/soccer/boys/playoffs', 'Playoffs'], ['/soccer/boys/recruits', 'Recruits'], ['/leaders/boys-soccer', 'Stats'], ['/power/boys-soccer', 'Power']] },
  'girls-soccer': { label: '⚽ Girls soccer', home: '/soccer/girls', links: [['/soccer/girls', 'Scores'], ['/soccer/girls/teams', 'Rankings'], ['/soccer/girls/playoffs', 'Playoffs'], ['/soccer/girls/recruits', 'Recruits'], ['/leaders/girls-soccer', 'Stats'], ['/power/girls-soccer', 'Power']] },
};

/** One "More" menu, grouped, so nothing needs a horizontal scroll. */
const MORE: [string, [string, string][]][] = [
  ['Play along', [['/gameday', '📺 Game day hub'], ['/pickem', "🎯 Pick'em"], ['/predictor', '🏆 Playoff predictor'], ['/polls', '🗳️ Polls'], ['/fans', '🔥 Top fans']]],
  ['Teams and players', [['/rivalries', '⚔️ Rivalries'], ['/commits', '🎓 College commits'], ['/compare', '⚖️ Compare players'], ['/champions', '🏆 State champions'], ['/county', '📍 Your county']]],
  ['Help', [['/ask', '💬 Ask PrepIQ'], ['/submit', '📝 Submit a score'], ['/about', 'ℹ️ About our data']]],
];

function fromPath(p: string): S | null {
  if (p === '/') return 'home';
  for (const s of ['boys-basketball', 'girls-basketball', 'boys-soccer', 'girls-soccer', 'football'] as S[]) if (p.startsWith(`/leaders/${s}`) || p.startsWith(`/power/${s}`)) return s;
  if (p.startsWith('/basketball/boys')) return 'boys-basketball';
  if (p.startsWith('/basketball/girls')) return 'girls-basketball';
  if (p.startsWith('/soccer/boys')) return 'boys-soccer';
  if (p.startsWith('/soccer/girls')) return 'girls-soccer';
  if (p === '/champions' || p === '/predictor') return 'football';
  if (p === '/teams' || p.startsWith('/football') || p.startsWith('/recruits') || p.startsWith('/playoffs')) return 'football';
  return null;
}
const toS = (x: string | null): S | null => (x && x in MENUS ? (x as S) : null);

function useSport(): S {
  const path = usePathname() || '/';
  const fixed = fromPath(path);
  const [remembered, setRemembered] = useState<S | null>(null);
  useEffect(() => {
    try { setRemembered(toS(localStorage.getItem(KEY))); } catch {}
    const on = (e: Event) => setRemembered(toS((e as CustomEvent).detail));
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  useEffect(() => { if (fixed && fixed !== 'home') { try { localStorage.setItem(KEY, fixed); } catch {} } }, [fixed]);
  return fixed ?? remembered ?? 'home';
}

/** A <details> menu that closes after you pick something, click elsewhere or press Escape. */
export function Dropdown({ label, children, align = 'left', className }: { label: React.ReactNode; children: React.ReactNode; align?: 'left' | 'right'; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  useEffect(() => {
    const close = (e: Event) => { const d = ref.current; if (d?.open && (e.type === 'keydown' ? (e as KeyboardEvent).key === 'Escape' : !d.contains(e.target as Node))) d.open = false; };
    document.addEventListener('click', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
  }, []);
  return (
    <details ref={ref} className={`dd ${className ?? ''}`}>
      <summary>{label}</summary>
      <div className={`dd-menu ${align}`} onClick={(e) => { if ((e.target as HTMLElement).closest('a')) ref.current!.open = false; }}>{children}</div>
    </details>
  );
}

export function SportNav() {
  const sport = useSport();
  const path = usePathname() || '/';
  const m = MENUS[sport];
  const active = (href: string) => { const h = href.split('?')[0]; return h === path || (h !== '/' && h !== m.home && path.startsWith(h + '/')); };
  return (
    <>
      {m.links.map(([href, label]) => <Link key={href + label} href={href} aria-current={active(href) ? 'page' : undefined}>{label}</Link>)}
      <Dropdown label="More ▾">
        <div className="dd-cols">{MORE.map(([title, links]) => <div key={title}><div className="dd-h">{title}</div>{links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</div>)}</div>
      </Dropdown>
    </>
  );
}

export function SportBar() {
  const sport = useSport();
  const items: [S, string, string][] = [['home', '/', '🏠 All'], ['football', '/football', '🏈 Football'], ['boys-basketball', '/basketball/boys', '🏀 Boys hoops'], ['girls-basketball', '/basketball/girls', '🏀 Girls hoops'], ['boys-soccer', '/soccer/boys', '⚽ Boys soccer'], ['girls-soccer', '/soccer/girls', '⚽ Girls soccer']];
  return (
    <nav className="sportbar" aria-label="Sport">
      {items.map(([s, href, label]) => <Link key={s} href={href} aria-current={sport === s ? 'page' : undefined}>{label}</Link>)}
    </nav>
  );
}

/** Put on team/game/player pages so the menu shows that page's sport. */
export function SportMarker({ sport }: { sport: string }) {
  useEffect(() => {
    try { localStorage.setItem(KEY, sport); } catch {}
    window.dispatchEvent(new CustomEvent(EVT, { detail: sport }));
  }, [sport]);
  return null;
}
