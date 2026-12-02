import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { record } from '@/lib/names';
import { SEASON, upcomingSince } from '@/lib/queries';
import { Watch } from '@/components/Watch';
import { BoxTables } from '@/components/BoxTables';
import LiveRefresh from '@/components/LiveRefresh';
import { SportMarker } from '@/components/SportNav';
import { auth } from '@/auth';
import { canScore, periodLabel } from '@/lib/live';
import { isSoccer, sportLabel, SPORTS, sportOf } from '@/lib/sport';
import { gamePreview, ET } from '@/lib/extras';
import { ShareButton } from '@/components/ShareButton';
import { SoccerBox } from '@/components/SoccerBox';
import { SponsorSpot } from '@/components/Sponsor';
import { GameChat } from '@/components/GameChat';
import { uploadPhoto } from './photo-actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const g = await prisma.game.findUnique({ where: { id: (await params).id }, include: { home: true, away: true } });
  return { title: g ? `${g.away.name} at ${g.home.name}` : 'Game' };
}

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const withSeason = { include: { seasons: { where: { season: SEASON } } } };
  const g = await prisma.game.findUnique({
    where: { id: (await params).id },
    include: { home: withSeason, away: withSeason, playerStats: { include: { player: true } } },
  });
  if (!g) notFound();
  const session = await auth();
  const [events, scorer, preview] = await Promise.all([
    prisma.gameEvent.findMany({ where: { gameId: g.id }, orderBy: { createdAt: 'asc' } }),
    canScore(session?.user?.id, g),
    gamePreview(g),
  ]);
  const admin = session?.user?.role === 'ADMIN';
  const photos = await prisma.photo.findMany({ where: { gameId: g.id, OR: [{ approved: true }, ...(session?.user ? [{ userId: session.user.id }] : [])] }, orderBy: { createdAt: 'asc' } });
  const uploads = !!process.env.BLOB_READ_WRITE_TOKEN;
  const coachOf = session?.user?.role === 'COACH' && (session.user.schoolId === g.homeId || session.user.schoolId === g.awayId);
  const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit', timeZone: ET });
  const form = (id: string, list: typeof preview.home) => list.map((x) => {
    const us = x.homeId === id ? x.homeScore! : x.awayScore!, them = x.homeId === id ? x.awayScore! : x.homeScore!;
    const opp = x.homeId === id ? x.away : x.home;
    return { id: x.id, res: us > them ? 'W' : us < them ? 'L' : 'T', score: `${us}–${them}`, opp: opp.name, at: x.homeId === id ? 'vs' : 'at', date: short(x.date) };
  });
  const live = g.status === 'LIVE';
  const soccer = isSoccer(g.sport);
  const fin = g.status === 'FINAL' || g.status === 'LIVE';
  const when = g.date.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  const side = (t: typeof g.home, score: number | null, won: boolean) => (
    <div style={{ textAlign: 'center', flex: 1 }}>
      <Link href={`/teams/${t.slug}`} style={{ color: '#fff' }}><h2 style={{ margin: 0 }}>{t.name}</h2></Link>
      <div className="sub" style={{ color: '#D9EADF' }}>{t.city}{t.state && t.state !== 'FL' ? `, ${t.state}` : ''} · {record(t.seasons[0])}</div>
      <div className="num" style={{ fontSize: 64, fontWeight: won ? 800 : 500, opacity: fin && !won ? 0.7 : 1 }}>{fin ? score : '–'}</div>
    </div>);
  const homeWon = fin && g.homeScore! > g.awayScore!; const awayWon = fin && g.awayScore! > g.homeScore!;
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0, textAlign: 'center' }}><Link href={SPORTS[sportOf(g.sport)].home} style={{ color: '#fff' }}>{sportLabel(g.sport)}</Link> · {live ? <span style={{ background: '#C8102E', color: '#fff', borderRadius: 6, padding: '2px 8px', fontWeight: 800 }}>● LIVE · {periodLabel(g.quarter, g.sport)}</span> : g.status === 'FINAL' ? 'FINAL' : g.date < upcomingSince() ? 'NO SCORE REPORTED' : 'UPCOMING'} · {g.round ?? 'Game'} · {when}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12 }}>
          {side(g.away, g.awayScore, awayWon)}<div className="num" style={{ fontSize: 28 }}>at</div>{side(g.home, g.homeScore, homeWon)}
        </div>
        {(g.status === 'FINAL' ? !!g.streamUrl : live || g.date >= upcomingSince()) && <p style={{ textAlign: 'center' }}><Watch streamUrl={g.streamUrl} homeName={g.home.name} status={live ? 'SCHEDULED' : g.status} /></p>}
        {scorer && g.status !== 'FINAL' && <p style={{ textAlign: 'center' }}><Link className="btn" href={`/games/${g.id}/live`}>📋 Keep score from the sideline</Link></p>}
        {coachOf && <p style={{ textAlign: 'center' }}><Link className="btn ghost" style={{ background: '#fff' }} href={`/coach?game=${g.id}`}>✏️ Enter final score and box score</Link></p>}
        {g.ticketUrl && g.status !== 'FINAL' && <p style={{ textAlign: 'center' }}><a className="btn" href={g.ticketUrl} target="_blank" rel="noopener">🎟 Buy tickets</a></p>}
        <p style={{ textAlign: 'center' }}><ShareButton title={`${g.away.name} at ${g.home.name}`} path={`/games/${g.id}`} imagePath={`/games/${g.id}/opengraph-image`} /></p>
        {live && <LiveRefresh />}
        <SportMarker sport={g.sport} />
      </div></section>
      {!!events.length && <section className="band"><div className="wrap"><div className="card"><h2>Scoring summary</h2><table><tbody>
        {events.filter((e) => e.type !== 'KICKOFF').map((e) => <tr key={e.id}><td className="sub" style={{ width: 50 }}>{periodLabel(e.quarter, g.sport)}</td><td>{e.type === 'SCORE' ? <b>{e.label}</b> : <i>{e.label}</i>}</td><td className="r num">{g.away.name} {e.awayScore} – {g.home.name} {e.homeScore}</td></tr>)}
      </tbody></table><p className="sub">Kept live from the sideline by the team&apos;s scorekeeper.</p></div></div></section>}
      <section className="band"><div className="wrap"><SponsorSpot sport={g.sport} schoolIds={[g.homeId, g.awayId]} /></div></section>
      <section className="band"><div className="wrap">
        <div className="card"><h2>{g.status === 'FINAL' ? 'Matchup' : 'Preview'}</h2>
          <div className="grid2">{([[g.away, preview.away], [g.home, preview.home]] as const).map(([t, list]) => (
            <div key={t.id}><h3 style={{ marginBottom: 2 }}><Link href={`/teams/${t.slug}`}>{t.name}</Link></h3>
              <p className="sub" style={{ marginTop: 0 }}>{record(t.seasons[0])}{t.seasons[0]?.stateRank ? ` · ${soccer ? 'PrepIQ' : 'state'} rank No. ${t.seasons[0].stateRank}` : ''}{t.classification ? ` · ${t.classification}` : ''}{t.seasons[0]?.districtRecord ? ` · district ${t.seasons[0].districtRecord}` : ''}</p>
              <table><tbody>{form(t.id, list).map((r) => <tr key={r.id}><td className="sub" style={{ width: 70 }}>{r.date}</td><td><b style={{ color: r.res === 'W' ? '#1B7F3B' : r.res === 'L' ? '#C8102E' : undefined }}>{r.res}</b> {r.score}</td><td><Link href={`/games/${r.id}`}>{r.at} {r.opp}</Link></td></tr>)}</tbody></table>
              {!list.length && <p className="sub">No earlier results this season.</p>}
            </div>))}</div>
          <h3>Head to head</h3>
          {preview.h2h.length ? <table><tbody>{preview.h2h.map((x) => <tr key={x.id}><td className="sub" style={{ width: 70 }}>{short(x.date)}</td><td><Link href={`/games/${x.id}`}>{x.away.name} {x.awayScore}, {x.home.name} {x.homeScore}</Link></td><td className="sub">{x.round}</td></tr>)}</tbody></table> : <p className="sub">These teams haven&apos;t met in the games PrepIQ has on file.</p>}
        </div>
      </div></section>
      <section className="band"><div className="wrap grid2">
        <GameChat gameId={g.id} signedIn={!!session?.user} admin={admin} />
        <div className="card"><h2>📸 Photos ({photos.filter((p) => p.approved).length})</h2>
          {!!photos.length && <div className="photos">{photos.map((p) => <figure key={p.id} style={{ margin: 0 }}><a href={p.url} target="_blank" rel="noopener"><img src={p.url} alt={p.caption ?? 'Game photo'} loading="lazy" /></a><figcaption className="sub">{p.caption}{!p.approved && ' · waiting for approval'}</figcaption></figure>)}</div>}
          {!photos.length && <p className="sub">No photos yet.</p>}
          {uploads ? (session?.user ? <form action={uploadPhoto} className="form" style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              <input type="hidden" name="gameId" value={g.id} />
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/heic" required />
              <input name="caption" maxLength={140} placeholder="Caption (optional)" />
              <button className="btn">Upload photo</button>
              <span className="sub">JPG, PNG or WebP up to 4 MB. Photos show after an admin approves them. Only post photos you took.</span>
            </form> : <p className="sub"><Link href={`/login?next=/games/${g.id}`}>Sign in</Link> to add photos.</p>)
            : <p className="sub">Photo uploads turn on once the site admin connects photo storage.</p>}
        </div>
      </div></section>
      {soccer && g.playerStats.length > 0 && <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => <div className="card" key={t.id}><h2>{t.name} box score</h2><SoccerBox lines={g.playerStats.filter((l) => l.schoolId === t.id)} /></div>)}
      </div></section>}
      {soccer && !events.length && !g.playerStats.length && <section className="band"><div className="wrap"><div className="card"><p className="sub" style={{ margin: 0 }}>Goal scorers show here when the match is scored live from the sideline on PrepIQ. Season goal and assist totals are on each team page.</p></div></div></section>}
      {!soccer && <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => (
          <div className="card" key={t.id}><h2>{t.name} box score</h2>
            <BoxTables lines={g.playerStats.filter((l) => l.schoolId === t.id)} />
          </div>
        ))}
      </div></section>}
    </>
  );
}
