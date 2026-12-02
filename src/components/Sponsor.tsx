import { sponsorFor } from '@/lib/extras';

/** "Presented by" spot for a local sponsor (set up by the site admin). Renders nothing if none apply. */
export async function SponsorSpot({ sport, schoolIds }: { sport?: string | null; schoolIds?: string[] }) {
  const s = await sponsorFor({ sport, schoolIds });
  if (!s) return null;
  return (
    <a href={s.url} target="_blank" rel="sponsored noopener" className="sponsor">
      <span className="sub">Presented by</span>
      {s.imageUrl ? <img src={s.imageUrl} alt={s.name} style={{ maxHeight: 40, maxWidth: 160 }} /> : <b>{s.name}</b>}
      {s.tagline && <span className="sub">{s.tagline}</span>}
    </a>
  );
}
