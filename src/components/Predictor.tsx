'use client';
/* Playoff predictor: tap a team to advance it. Picks live in the page address (?b=…) so a shared link
   shows the same bracket. */
import { useEffect, useMemo, useState } from 'react';

type Team = { slug: string; name: string };
type Game = { id: string; date: string; away: Team; home: Team; winner: string | null };
export type Division = { name: string; stage: string; champion: Team | null; games: Game[] };
type Picks = Record<string, string>; // slot key -> team slug

const ROUND_NAMES = (n: number) => (n === 1 ? 'Championship' : n === 2 ? 'Semifinals' : n === 4 ? 'Quarterfinals' : `Round of ${n * 2}`);

function encode(p: Picks) { return Object.entries(p).map(([k, v]) => `${k}~${v}`).join('.'); }
function decode(s: string | null): Picks { const out: Picks = {}; for (const part of (s ?? '').split('.')) { const [k, v] = part.split('~'); if (k && v) out[k] = v; } return out; }

export function Predictor({ divisions }: { divisions: Division[] }) {
  const [picks, setPicks] = useState<Picks>({});
  const [msg, setMsg] = useState('');
  useEffect(() => { setPicks(decode(new URLSearchParams(location.search).get('b'))); }, []);
  useEffect(() => { const u = new URL(location.href); const e = encode(picks); if (e) u.searchParams.set('b', e); else u.searchParams.delete('b'); history.replaceState(null, '', u); }, [picks]);
  const short = useMemo(() => Object.fromEntries(divisions.map((d, i) => [d.name, `d${i}`])), [divisions]);
  // Changing a pick removes the old team from any later rounds it had been advanced into.
  const pick = (key: string, slug: string, later: string[]) => setPicks((p) => { const old = p[key]; const n = { ...p, [key]: slug }; if (old && old !== slug) for (const c of later) if (n[c] === old) delete n[c]; return n; });
  const share = async () => { try { if (navigator.share) await navigator.share({ title: 'My PrepIQ playoff bracket', url: location.href }); else { await navigator.clipboard.writeText(location.href); setMsg('Link copied'); } } catch {} };
  return (
    <>
      <p><button className="btn" type="button" onClick={share}>📤 Share my bracket</button> <button className="btn ghost" type="button" onClick={() => setPicks({})}>Clear picks</button> {msg && <span className="sub">{msg}</span>}</p>
      {divisions.map((d) => {
        if (d.champion) return <div className="card" key={d.name}><h2>{d.name}</h2><p>🏆 <b>{d.champion.name}</b> won the {d.stage.toLowerCase()}.</p></div>;
        const p = short[d.name];
        // Round 0 = the real games; later rounds pair up the winners in order.
        const rounds: { key: string; a: Team | null; b: Team | null; fixed: string | null; when?: string }[][] = [d.games.map((g, i) => ({ key: `${p}r0g${i}`, a: g.away, b: g.home, fixed: g.winner, when: g.date }))];
        while (rounds[rounds.length - 1].length > 1) {
          const prev = rounds[rounds.length - 1]; const r = rounds.length; const next: (typeof prev) = [];
          for (let i = 0; i < prev.length; i += 2) {
            const w = (s: (typeof prev)[number] | undefined) => { if (!s) return null; const slug = s.fixed ?? picks[s.key]; return slug ? ([s.a, s.b].find((t) => t?.slug === slug) ?? null) : null; };
            next.push({ key: `${p}r${r}g${i / 2}`, a: w(prev[i]), b: w(prev[i + 1]), fixed: null });
          }
          rounds.push(next);
        }
        const champ = (() => { const f = rounds[rounds.length - 1][0]; const s = f.fixed ?? picks[f.key]; return [f.a, f.b].find((t) => t?.slug === s) ?? null; })();
        const later = (ri: number) => rounds.slice(ri + 1).flat().map((s) => s.key);
        return (
          <div className="card scroll" key={d.name}><h2>{d.name}</h2>
            <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(220px, 1fr)', gap: 16 }}>
              {rounds.map((games, ri) => <div key={ri} style={{ display: 'grid', gap: 12, alignContent: 'space-around' }}>
                <div className="sub"><b>{ri === 0 ? d.stage : ROUND_NAMES(games.length)}</b></div>
                {games.map((s) => { const chosen = s.fixed ?? picks[s.key]; return (
                  <div key={s.key} style={{ border: '1px solid var(--line)', borderRadius: 10, overflow: 'hidden' }}>
                    {[s.a, s.b].map((t, ti) => t ? <button key={t.slug} type="button" disabled={!!s.fixed} onClick={() => pick(s.key, t.slug, later(ri))}
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, borderTop: ti ? '1px solid var(--line)' : 0, background: chosen === t.slug ? 'var(--turf)' : 'transparent', color: chosen === t.slug ? '#fff' : 'inherit', font: 'inherit', fontWeight: chosen === t.slug ? 700 : 400, cursor: s.fixed ? 'default' : 'pointer', minHeight: 40 }}>
                      {t.name}{s.fixed === t.slug ? ' ✓' : ''}</button>
                      : <div key={ti} className="sub" style={{ padding: '8px 10px', borderTop: ti ? '1px solid var(--line)' : 0, minHeight: 40 }}>Pick the earlier game</div>)}
                    {s.when && <div className="sub" style={{ padding: '2px 10px 6px' }}>{new Date(s.when).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' })}{s.fixed ? ' · final' : ''}</div>}
                  </div>); })}
              </div>)}
              <div style={{ alignSelf: 'center' }}><div className="sub"><b>Your champion</b></div><div className="num" style={{ fontSize: 26 }}>{champ ? `🏆 ${champ.name}` : '—'}</div></div>
            </div>
          </div>);
      })}
    </>
  );
}
