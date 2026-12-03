import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { playerName } from '@/lib/names';
import { sportLabel } from '@/lib/sport';

/* Roster graphic (1080x1350). Names follow the site's privacy rule (first initial unless claimed). */
export const runtime = 'nodejs';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const s = await prisma.school.findUnique({ where: { slug: (await params).slug }, include: { players: true } });
  if (!s) return new Response('Not found', { status: 404 });
  const num = (j: string | null) => { const n = parseInt(j ?? ''); return Number.isNaN(n) ? 999 : n; };
  const roster = [...s.players].sort((a, b) => num(a.jersey) - num(b.jersey) || a.lastName.localeCompare(b.lastName)).slice(0, 90);
  const cols = roster.length > 60 ? 3 : 2;
  const per = Math.ceil(roster.length / cols) || 1;
  const size = Math.max(16, Math.min(30, Math.floor(1000 / per)));
  const color = s.colorHex ?? '#0B5D33';
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0A0F0C', color: '#fff', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', flexDirection: 'column', background: color, padding: '40px 56px' }}>
        <div style={{ display: 'flex', fontSize: 32, opacity: 0.85 }}>{`${SEASON} ${sportLabel(s.sport)} roster`}</div>
        <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, lineHeight: 1 }}>{`${s.name} ${s.mascot ?? ''}`}</div>
      </div>
      <div style={{ display: 'flex', flex: 1, padding: '24px 56px', gap: 28 }}>
        {Array.from({ length: cols }, (_, c) => <div key={c} style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          {roster.slice(c * per, (c + 1) * per).map((p) => <div key={p.id} style={{ display: 'flex', fontSize: size, padding: '2px 0', borderBottom: '1px solid #ffffff14' }}>
            <span style={{ width: size * 2.2, color: '#FFD24A', fontWeight: 800 }}>{p.jersey ?? ''}</span>
            <span style={{ flex: 1 }}>{playerName(p)}</span>
            <span style={{ color: '#D9EADF' }}>{p.position ?? ''}</span>
          </div>)}
        </div>)}
        {!roster.length && <div style={{ display: 'flex', fontSize: 36 }}>Roster coming soon</div>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '20px 56px', fontSize: 26, color: '#D9EADF' }}>
        <div style={{ display: 'flex' }}><span style={{ fontWeight: 800, color: '#fff' }}>Prep</span><span style={{ fontWeight: 800, color: '#FF5A1F' }}>IQ</span></div>
        <div style={{ display: 'flex' }}>{s.headCoach ? `Head coach ${s.headCoach}` : `${s.city}, FL`}</div>
      </div>
    </div>,
    { width: 1080, height: 1350 },
  );
}
