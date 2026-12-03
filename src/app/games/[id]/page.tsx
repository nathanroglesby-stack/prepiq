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
import { isBasketball, isSoccer, sportLabel, SPORTS, sportOf } from '@/lib/sport';
import { HoopsBox } from '@/components/HoopsBox';
import { gamePreview, ET } from '@/lib/extras';
import { ShareButton } from '@/components/ShareButton';
import { SoccerBox } from '@/components/SoccerBox';
import { SponsorSpot } from '@/components/Sponsor';
import { GameChat } from '@/components/GameChat';
import { uploadPhoto } from './photo-actions';
import { checkIn, reportItem } from './fan-actions';
import { kickoffWeather } from '@/lib/weather';
import { embedUrl } from '@/lib/video';
import { pairSlug } from '@/lib/rivalry';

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
  const [notes, checkins, mine, weather] = await Promise.all([
    prisma.gameNote.findMany({ where: { gameId: g.id } }),
    prisma.checkIn.count({ where: { gameId: g.id } }),
    session?.user ? prisma.checkIn.findUnique({ where: { userId_gameId: { userId: session.user.id, gameId: g.id } } }) : null,
    g.status === 'FINAL' ? null : kickoffWeather(g.home.state === 'FL' ? g.home.city : null, g.date),
  ]);
  const noteFor = (id: string) => notes.find((n) => n.schoolId === id);
  const videos = [g.away, g.home].map((t) => ({ t, url: noteFor(t.id)?.highlightUrl })).filter((v) => v.url);
  const avail = [g.away, g.home].map((t) => ({ t, text: noteFor(t.id)?.availability })).filter((v) => v.text);
  const dt = Date.now() - g.date.getTime();
  const checkOpen = dt > -3 * 3600_000 && dt < 5 * 3600_000;
  const coachOf = session?.user?.role === 'COACH' && (session.user.schoolId === g.homeId || session.user.schoolId === g.awayId);
  const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit', timeZone: ET });
  const form = (id: string, list: typeof preview.home) => list.map((x) => {
    const us = x.homeId === id ? x.homeScore! : x.awayScore!, them = x.homeId === id ? x.awayScore! : x.homeScore!;
    const opp = x.homeId === id ? x.away : x.home;
    return { id: x.id, res: us > them ? 'W' : us < them ? 'L' : 'T', score: `${us}–${them}`, opp: opp.name, at: x.homeId === id ? 'vs' : 'at', date: short(x.date) };
  });
  const live = g.status === 'LIVE';
  const soccer = isSoccer(g.sport); const hoops = isBasketball(g.sport);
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
        {(checkOpen || checkins > 0) && <p style={{ textAlign: 'center' }}>{checkOpen && (mine ? <span className="btn ghost" style={{ background: '#fff' }}>📍 You&apos;re checked in</span> : <form action={checkIn} style={{ display: 'inline' }}><input type="hidden" name="gameId" value={g.id} /><button className="btn ghost" style={{ background: '#fff' }}>📍 I&apos;m at this game</button></form>)} {checkins > 0 && <span style={{ color: '#D9EADF' }}>{checkins} fan{checkins === 1 ? '' : 's'} checked in</span>}</p>}
        {weather && <p style={{ textAlign: 'center', margin: '0 auto' }}>{weather.icon} Kickoff forecast in {g.home.city}: <b>{weather.tempF}°F</b>, {weather.sky.toLowerCase()}{weather.rainPct != null ? `, ${weather.rainPct}% chance of rain` : ''}, wind {weather.windMph} mph</p>}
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
              <p className="sub" style={{ marginTop: 0 }}>{record(t.seasons[0])}{t.seasons[0]?.stateRank ? ` · ${soccer || hoops ? 'PrepIQ' : 'state'} rank No. ${t.seasons[0].stateRank}` : ''}{t.classification ? ` · ${t.classification}` : ''}{t.seasons[0]?.districtRecord ? ` · district ${t.seasons[0].districtRecord}` : ''}</p>
              <table><tbody>{form(t.id, list).map((r) => <tr key={r.id}><td className="sub" style={{ width: 70 }}>{r.date}</td><td><b style={{ color: r.res === 'W' ? '#1B7F3B' : r.res === 'L' ? '#C8102E' : undefined }}>{r.res}</b> {r.score}</td><td><Link href={`/games/${r.id}`}>{r.at} {r.opp}</Link></td></tr>)}</tbody></table>
              {!list.length && <p className="sub">No earlier results this season.</p>}
            </div>))}</div>
          {!!avail.length && <><h3>Availability</h3>{avail.map((a) => <p key={a.t.id} style={{ whiteSpace: 'pre-line' }}><b>{a.t.name}:</b> {a.text}</p>)}<p className="sub">Posted by each team&apos;s coach.</p></>}
          <h3>Head to head <Link className="sub" href={`/rivalries/${pairSlug(g.home.slug, g.away.slug)}`}>full series →</Link></h3>
          {preview.h2h.length ? <table><tbody>{preview.h2h.map((x) => <tr key={x.id}><td className="sub" style={{ width: 70 }}>{short(x.date)}</td><td><Link href={`/games/${x.id}`}>{x.away.name} {x.awayScore}, {x.home.name} {x.homeScore}</Link></td><td className="sub">{x.round}</td></tr>)}</tbody></table> : <p className="sub">These teams haven&apos;t met in the games PrepIQ has on file.</p>}
        </div>
      </div></section>
      {!!videos.length && <section className="band"><div className="wrap grid2">{videos.map((v) => <div className="card" key={v.t.id}><h2>▶ {v.t.name} highlights</h2>
        {embedUrl(v.url) ? <div style={{ position: 'relative', paddingTop: '56.25%' }}><iframe src={embedUrl(v.url)!} title={`${v.t.name} highlights`} allowFullScreen loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, borderRadius: 12 }} /></div>
          : <p><a href={v.url!} target="_blank" rel="noopener nofollow">Watch highlights</a></p>}</div>)}</div></section>}
      <section className="band"><div className="wrap grid2">
        <GameChat gameId={g.id} signedIn={!!session?.user} admin={admin} />
        <div className="card"><h2>📸 Photos ({photos.filter((p) => p.approved).length})</h2>
          {!!photos.length && <div className="photos">{photos.map((p) => <figure key={p.id} style={{ margin: 0 }}><a href={p.url} target="_blank" rel="noopener"><img src={p.url} alt={p.caption ?? 'Game photo'} loading="lazy" /></a><figcaption className="sub">{p.caption}{!p.approved && ' · waiting for approval'}{p.approved && session?.user && !admin && <form action={reportItem} style={{ display: 'inline' }}><input type="hidden" name="gameId" value={g.id} /><input type="hidden" name="kind" value="photo" /><input type="hidden" name="targetId" value={p.id} /> · <button className="sub" style={{ border: 0, background: 'none', cursor: 'pointer', padding: 0 }}>report</button></form>}</figcaption></figure>)}</div>}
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
      {hoops && <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => <div className="card" key={t.id}><h2>{t.name} box score</h2><HoopsBox lines={g.playerStats.filter((l) => l.schoolId === t.id)} /></div>)}
      </div></section>}
      {!soccer && !hoops && <section className="band"><div className="wrap grid2">
        {[g.away, g.home].map((t) => (
          <div className="card" key={t.id}><h2>{t.name} box score</h2>
            <BoxTables lines={g.playerStats.filter((l) => l.schoolId === t.id)} />
          </div>
        ))}
      </div></section>}
    </>
  );
}
