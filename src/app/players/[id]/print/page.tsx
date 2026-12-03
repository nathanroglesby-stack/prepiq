import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { rating } from '@/lib/queries';
import { height, playerName, stars } from '@/lib/names';
import { isBasketball, isSoccer, sportLabel } from '@/lib/sport';
import { PrintButton } from '@/components/PrintButton';

export const metadata = { title: 'Recruiting one-pager' };

/* A clean one-page recruiting profile a coach can print or save as PDF and email to college staff. */
export default async function OnePager({ params }: { params: Promise<{ id: string }> }) {
  const p = await prisma.player.findUnique({ where: { id: (await params).id }, include: { school: true, ratings: true, offers: { orderBy: { offeredAt: 'asc' } }, stats: { orderBy: { season: 'desc' }, take: 2 } } });
  if (!p) notFound();
  const soccer = isSoccer(p.school?.sport ?? p.sport); const hoops = isBasketball(p.school?.sport ?? p.sport);
  const ind = rating(p, 'INDUSTRY'), td = rating(p, 'TOPDRAWER');
  const meas = ([['Height', height(p.heightIn)], ['Weight', p.weightLb ? `${p.weightLb} lb` : ''], ['40-yard', p.fortyYard ? `${p.fortyYard.toFixed(2)}s` : ''], ['Shuttle', p.shuttle ? `${p.shuttle.toFixed(2)}s` : ''], ['Vertical', p.vertical ? `${p.vertical}″` : ''], ['GPA', p.gpa ?? '']] as [string, string][]).filter(([, v]) => v);
  const statLine = (s: (typeof p.stats)[number]) => (hoops
    ? [['GP', s.games], ['PPG', s.games ? +(s.points / s.games).toFixed(1) : 0], ['RPG', s.games ? +(s.rebounds / s.games).toFixed(1) : 0], ['APG', s.games ? +(s.assists / s.games).toFixed(1) : 0], ['3PM', s.threes], ['STL', s.steals], ['BLK', s.blocks]]
    : soccer
    ? [['GP', s.games], ['Goals', s.goals], ['Assists', s.assists], ['Points', s.points], ['Saves', s.saves], ['Shutouts', s.shutouts]]
    : [['GP', s.games], ['Pass yds', s.passYds], ['Pass TD', s.passTd], ['Rush yds', s.rushYds], ['Rush TD', s.rushTd], ['Rec', s.rec], ['Rec yds', s.recYds], ['Rec TD', s.recTd], ['Tackles', s.tackles], ['Sacks', s.sacks], ['INT', s.ints]]
  ).filter(([, v]) => v) as [string, number][];
  return (
    <section className="band onepager"><div className="wrap" style={{ maxWidth: 820 }}>
      <p className="noprint"><PrintButton /> <span className="sub">Use “Save as PDF” in the print window to email it.</span></p>
      <div className="card" style={{ borderTop: `10px solid ${p.school?.colorHex ?? 'var(--turf)'}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div><h1 style={{ fontSize: 44 }}>{playerName(p)}</h1>
            <p style={{ margin: '4px 0', fontSize: 18 }}><b>{p.position ?? ''}</b>{p.jersey ? ` · #${p.jersey}` : ''} · Class of {p.classYear ?? '—'}</p>
            <p style={{ margin: 0 }}>{p.school ? `${p.school.name} ${sportLabel(p.school.sport).toLowerCase()} · ${p.school.city}, FL` : p.schoolName}{p.school?.headCoach ? ` · Head coach ${p.school.headCoach}` : ''}</p></div>
          <div style={{ textAlign: 'right' }}><div style={{ font: '800 24px var(--font-display)' }}>Prep<span style={{ color: 'var(--orange)' }}>IQ</span></div><div className="sub">Florida high school sports</div></div>
        </div>
        {!!meas.length && <><h3 style={{ marginTop: 18 }}>Measurables {p.measurablesVerified ? <span className="sub" style={{ color: 'var(--win)' }}>✓ verified by coach</span> : <span className="sub">self-reported</span>}</h3>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>{meas.map(([k, v]) => <div key={k}><div className="sub">{k}</div><div className="num" style={{ fontSize: 26 }}>{v}</div></div>)}</div></>}
        {p.stats.map((s) => { const line = statLine(s); return line.length ? <div key={s.id}><h3 style={{ marginTop: 18 }}>{soccer || hoops ? `${s.season}-${String(s.season + 1).slice(2)}` : s.season} season</h3>
          <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>{line.map(([k, v]) => <div key={k}><div className="sub">{k}</div><div className="num" style={{ fontSize: 24 }}>{v}</div></div>)}</div></div> : null; })}
        {(ind || td) && <><h3 style={{ marginTop: 18 }}>Recruiting</h3><p style={{ margin: 0 }}>
          {ind && <>Industry composite <b>{ind.rating.toFixed(2)}</b>{ind.stateRank ? ` · FL No. ${ind.stateRank}` : ''}{ind.natRank ? ` · National No. ${ind.natRank}` : ''}</>}
          {td?.stars ? <>TopDrawerSoccer <span className="stars">{stars(td.stars)}</span></> : null}</p></>}
        {(p.commitment || !!p.offers.length) && <><h3 style={{ marginTop: 18 }}>Commitment and offers</h3>
          {p.commitment && <p style={{ margin: '0 0 4px' }}><b>{p.commitStatus === 'Signed' ? 'Signed with' : p.commitStatus === 'Decommitted' ? 'Decommitted from' : 'Committed to'} {p.commitment}</b></p>}
          {!!p.offers.length && <p style={{ margin: 0 }}>Offers: {p.offers.map((o) => o.college).join(', ')}</p>}</>}
        {p.bio && <><h3 style={{ marginTop: 18 }}>About</h3><p style={{ whiteSpace: 'pre-line', margin: 0 }}>{p.bio}</p></>}
        <h3 style={{ marginTop: 18 }}>Links and contact</h3>
        {p.highlightUrl && <p style={{ margin: '0 0 4px' }}>Highlights: {p.highlightUrl}</p>}
        {p.contactEmail && <p style={{ margin: '0 0 4px' }}>Recruiting contact: {p.contactEmail}</p>}
        <p className="sub" style={{ margin: 0 }}>Full profile: prepiq-beta.vercel.app/players/{p.id}</p>
      </div>
    </div></section>
  );
}
