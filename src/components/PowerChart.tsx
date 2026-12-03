/* Small SVG line charts for PrepIQ power ratings. Server-rendered, no chart library. */
type Pt = { t: number; rating: number; rank?: number | null };

export function Spark({ points, w = 110, h = 28 }: { points: Pt[]; w?: number; h?: number }) {
  if (points.length < 2) return null;
  const ys = points.map((p) => p.rating); const lo = Math.min(...ys), hi = Math.max(...ys); const span = hi - lo || 1;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((p.rating - lo) / span) * (h - 6)).toFixed(1)}`).join(' ');
  const up = ys[ys.length - 1] >= ys[0];
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Rating went from ${ys[0].toFixed(1)} to ${ys[ys.length - 1].toFixed(1)}`}><path d={d} fill="none" stroke={up ? 'var(--win)' : '#C8102E'} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

/** Rating by week with labeled axes, for a team page. */
export function PowerChart({ points }: { points: Pt[] }) {
  if (points.length < 2) return <p className="sub">The chart appears once the team has a few weeks of results.</p>;
  const W = 640, H = 220, L = 44, R = 12, T = 14, B = 30;
  const ys = points.map((p) => p.rating); const lo = Math.floor(Math.min(...ys, 0) / 5) * 5, hi = Math.ceil(Math.max(...ys, 0) / 5) * 5; const span = hi - lo || 1;
  const x = (i: number) => L + (i / (points.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / span) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(' ');
  const wk = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="PrepIQ power rating by week">
      {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray={v === 0 ? undefined : '3 4'} /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mute)">{v > 0 ? `+${v}` : v}</text></g>)}
      <path d={d} fill="none" stroke="var(--turf)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => <circle key={p.t} cx={x(i)} cy={y(p.rating)} r={3.5} fill="var(--turf)"><title>{`${wk(p.t)}: ${p.rating > 0 ? '+' : ''}${p.rating.toFixed(1)}${p.rank ? ` (No. ${p.rank})` : ''}`}</title></circle>)}
      {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--mute)">{wk(points[i].t)}</text>)}
    </svg>
  );
}
