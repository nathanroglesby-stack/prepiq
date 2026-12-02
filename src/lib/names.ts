/* Player privacy: most high school players are minors. Public pages show
   "K. Verpaele" unless a verified player/parent claimed the profile and opted in. */
export function shortName(full: string | null | undefined): string {
  if (!full) return '';
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return parts[0];
  const last = parts.slice(1).join(' ');
  return `${parts[0][0].toUpperCase()}. ${last.charAt(0).toUpperCase()}${last.slice(1)}`;
}

export function playerName(p: { firstName: string; lastName: string; claimed?: boolean; showFullName?: boolean; displayFirstName?: string | null }): string {
  if (p.claimed && p.showFullName) return `${p.displayFirstName || p.firstName} ${p.lastName}`;
  return shortName(`${p.firstName} ${p.lastName}`);
}

/** Leader strings are stored as "Full Name|Class|Value". */
export function leader(s: string | null | undefined, unit: string): string {
  if (!s) return '—';
  const [name, cls, val] = s.split('|');
  return `${shortName(name)}${cls ? ` (${cls})` : ''} · ${val}${unit}`;
}

export const stars = (n?: number | null) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
export const height = (h?: number | null) =>
  h ? `${Math.floor(h / 12)}′${Math.floor(h) % 12}${h % 1 ? '½' : ''}″` : '';
export const record = (s?: { wins: number; losses: number; ties: number } | null) =>
  s ? `${s.wins}-${s.losses}${s.ties ? `-${s.ties}` : ''}` : '—';
