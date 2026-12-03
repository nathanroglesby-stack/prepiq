import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { record } from '@/lib/names';
import { sportLabel } from '@/lib/sport';

/* Schedule poster (1080x1350, Instagram portrait) with results so far. */
export const runtime = 'nodejs';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const s = await prisma.school.findUnique({ where: { slug: (await params).slug }, include: { seasons: { where: { season: SEASON } } } });
  if (!s) return new Response('Not found', { status: 404 });
  const games = await prisma.game.findMany({ where: { season: SEASON, OR: [{ homeId: s.id }, { awayId: s.id }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } });
  const list = games.slice(-16);
  const color = s.colorHex ?? '#0B5D33';
  const size = list.length > 12 ? 30 : 36;
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0A0F0C', color: '#fff', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', flexDirection: 'column', background: color, padding: '48px 60px' }}>
        <div style={{ display: 'flex', fontSize: 34, opacity: 0.85 }}>{`${SEASON} ${sportLabel(s.sport)} schedule`}</div>
        <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, lineHeight: 1 }}>{s.name}</div>
        <div style={{ display: 'flex', fontSize: 42, fontWeight: 700 }}>{`${s.mascot ?? ''}${s.seasons[0] ? `  ·  ${record(s.seasons[0])}` : ''}`}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '28px 60px', justifyContent: 'center' }}>
        {list.map((g) => {
          const home = g.homeId === s.id; const opp = home ? g.away : g.home;
          const us = home ? g.homeScore : g.awayScore, them = home ? g.awayScore : g.homeScore;
          const res = g.status === 'FINAL' ? `${us! > them! ? 'W' : us! < them! ? 'L' : 'T'} ${us}-${them}` : g.date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace('12:00 AM', 'TBA');
          return <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: size, padding: '8px 0', borderBottom: '2px solid #ffffff1f' }}>
            <div style={{ display: 'flex', gap: 20 }}><span style={{ width: 150, color: '#FFD24A' }}>{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</span><span style={{ fontWeight: home ? 800 : 500 }}>{`${home ? 'vs' : '@'} ${opp.name}`}</span></div>
            <div style={{ display: 'flex', fontWeight: 700 }}>{res}</div>
          </div>;
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '24px 60px', fontSize: 28, color: '#D9EADF' }}>
        <div style={{ display: 'flex' }}><span style={{ fontWeight: 800, color: '#fff' }}>Prep</span><span style={{ fontWeight: 800, color: '#FF5A1F' }}>IQ</span></div>
        <div style={{ display: 'flex' }}>{`Home games in bold · ${s.city}, FL`}</div>
      </div>
    </div>,
    { width: 1080, height: 1350 },
  );
}
