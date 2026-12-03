'use client';
/* The top menu follows the sport you're in: football shows football's Scores/Teams/Recruits/Playoffs,
   soccer shows soccer's. Pages that belong to one team or game (team, game, player pages) report their
   sport with <SportMarker />, and the choice is remembered for pages that aren't tied to a sport. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

type S = 'home' | 'football' | 'boys-soccer' | 'girls-soccer';
const KEY = 'prepiq-sport';
const EVT = 'prepiq-sport';

const MENUS: Record<S, { label: string; home: string; links: [string, string][] }> = {
  home: { label: 'All sports', home: '/', links: [['/gameday', '📺 Game day'], ['/football', '🏈 Football'], ['/soccer/boys', '⚽ Boys soccer'], ['/soccer/girls', '⚽ Girls soccer'], ['/pickem', "Pick'em"], ['/predictor', 'Predictor'], ['/fans', 'Top fans'], ['/polls', 'Polls'], ['/rivalries', 'Rivalries'], ['/commits', 'Commits'], ['/compare', 'Compare'], ['/champions', 'Champions'], ['/county', 'Your county'], ['/submit', 'Submit a score']] },
  football: { label: '🏈 Football', home: '/football', links: [['/football', 'Scores'], ['/teams', 'Teams'], ['/recruits', 'Recruits'], ['/commits?sport=football', 'Commits'], ['/playoffs', 'Playoffs'], ['/predictor', 'Predictor'], ['/power/football', 'Power'], ['/leaders/football', 'Leaders'], ['/rivalries?sport=football', 'Rivalries'], ['/pickem?sport=football', "Pick'em"], ['/champions', 'Champions'], ['/ask', 'Ask PrepIQ'], ['/submit', 'Submit a score']] },
  'boys-soccer': { label: '⚽ Boys soccer', home: '/soccer/boys', links: [['/soccer/boys', 'Scores'], ['/soccer/boys/teams', 'Teams'], ['/soccer/boys/recruits', 'Recruits'], ['/commits?sport=boys-soccer', 'Commits'], ['/soccer/boys/playoffs', 'Playoffs'], ['/power/boys-soccer', 'Power'], ['/leaders/boys-soccer', 'Leaders'], ['/rivalries?sport=boys-soccer', 'Rivalries'], ['/pickem?sport=boys-soccer', "Pick'em"], ['/submit', 'Submit a score']] },
  'girls-soccer': { label: '⚽ Girls soccer', home: '/soccer/girls', links: [['/soccer/girls', 'Scores'], ['/soccer/girls/teams', 'Teams'], ['/soccer/girls/recruits', 'Recruits'], ['/commits?sport=girls-soccer', 'Commits'], ['/soccer/girls/playoffs', 'Playoffs'], ['/power/girls-soccer', 'Power'], ['/leaders/girls-soccer', 'Leaders'], ['/rivalries?sport=girls-soccer', 'Rivalries'], ['/pickem?sport=girls-soccer', "Pick'em"], ['/submit', 'Submit a score']] },
};

function fromPath(p: string): S | null {
  if (p === '/') return 'home';
  if (p.startsWith('/soccer/boys') || p.startsWith('/leaders/boys-soccer')) return 'boys-soccer';
  if (p.startsWith('/leaders/girls-soccer')) return 'girls-soccer';
  if (p.startsWith('/leaders/football') || p.startsWith('/power/football') || p === '/predictor') return 'football';
  if (p.startsWith('/power/boys-soccer')) return 'boys-soccer';
  if (p.startsWith('/power/girls-soccer')) return 'girls-soccer';
  if (p.startsWith('/soccer/girls')) return 'girls-soccer';
  if (p === '/champions') return 'football';
  if (p === '/teams' || p.startsWith('/football') || p.startsWith('/recruits') || p.startsWith('/playoffs') || p.startsWith('/ask')) return 'football';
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

export function SportNav() {
  const sport = useSport();
  const path = usePathname() || '/';
  const m = MENUS[sport];
  const active = (href: string) => href === path || (href !== '/' && href !== m.home && path.startsWith(href + '/'));
  return (
    <>
      {sport !== 'home' && <Link href={m.home} className="sportlabel">{m.label}</Link>}
      {m.links.map(([href, label]) => <Link key={href + label} href={href} aria-current={active(href) ? 'page' : undefined}>{label}</Link>)}
    </>
  );
}

export function SportBar() {
  const sport = useSport();
  const items: [S, string, string][] = [['home', '/', '🏠 All sports'], ['football', '/football', '🏈 Football'], ['boys-soccer', '/soccer/boys', '⚽ Boys soccer'], ['girls-soccer', '/soccer/girls', '⚽ Girls soccer']];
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
