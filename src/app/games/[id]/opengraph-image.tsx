import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/db';
import { periodLabel } from '@/lib/live';
import { sportLabel } from '@/lib/sport';

/* Shareable score card (1200x630) used for link previews on Instagram, X, iMessage, etc. */
export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'PrepIQ score';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const g = await prisma.game.findUnique({ where: { id: (await params).id }, include: { home: true, away: true } });
  const status = !g ? '' : g.status === 'FINAL' ? `FINAL${g.overtime ? ' (OT)' : ''}` : g.status === 'LIVE' ? `LIVE · ${periodLabel(g.quarter, g.sport)}` :
    g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const row = (name: string, color: string | null, score: number | null, win: boolean) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '18px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <div style={{ width: 28, height: 72, background: color ?? '#ffffff55', borderRadius: 6 }} />
        <div style={{ fontSize: 64, fontWeight: 800, opacity: win || score == null ? 1 : 0.75 }}>{name}</div>
      </div>
      <div style={{ fontSize: 110, fontWeight: 800, opacity: win || score == null ? 1 : 0.6 }}>{score ?? ''}</div>
    </div>);
  const fin = g && g.status !== 'SCHEDULED';
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0B3D2A', color: '#fff', padding: '48px 64px', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 34, color: '#D9EADF' }}>
        <div style={{ display: 'flex' }}>{g ? `${sportLabel(g.sport)} · ${g.round ?? ''}` : 'PrepIQ'}</div>
        <div style={{ display: 'flex', background: g?.status === 'LIVE' ? '#C8102E' : '#ffffff22', padding: '4px 16px', borderRadius: 10, color: '#fff' }}>{status}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center' }}>
        {g && row(g.away.name, g.away.colorHex, fin ? g.awayScore : null, (g.awayScore ?? 0) > (g.homeScore ?? 0))}
        {g && row(g.home.name, g.home.colorHex, fin ? g.homeScore : null, (g.homeScore ?? 0) > (g.awayScore ?? 0))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 30, color: '#D9EADF' }}>
        <div style={{ display: 'flex' }}><span style={{ fontWeight: 800, color: '#fff' }}>Prep</span><span style={{ fontWeight: 800, color: '#FF5A1F' }}>IQ</span><span>&nbsp;· Florida high school sports</span></div>
        <div style={{ display: 'flex' }}>prepiq-beta.vercel.app</div>
      </div>
    </div>,
    size,
  );
}
