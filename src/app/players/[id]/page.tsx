import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { rating } from '@/lib/queries';
import { height, playerName, stars } from '@/lib/names';
import { CommitTag, RatingCell } from '@/components/Rating';
import { isBasketball, isSoccer, sportLabel } from '@/lib/sport';
import { SportMarker } from '@/components/SportNav';
import { auth } from '@/auth';
import { addOffer, removeOffer, requestClaim, staffUpdate, updateProfile } from './actions';
import { embedUrl } from '@/lib/video';

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await prisma.player.findUnique({ where: { id: (await params).id }, include: { school: true, ratings: true, offers: { orderBy: { offeredAt: 'asc' } }, stats: { orderBy: { season: 'desc' } }, gameStats: { include: { game: { include: { home: true, away: true } } } } } });
  if (!p) notFound();
  const ind = rating(p, 'INDUSTRY');
  const session = await auth();
  const owner = !!session?.user && (p.claimedById === session.user.id || session.user.role === 'ADMIN');
  const staffUser = session?.user ? await prisma.user.findUnique({ where: { id: session.user.id } }) : null;
  const staff = !!staffUser && (staffUser.role === 'ADMIN' || (staffUser.role === 'COACH' && !!staffUser.schoolId && staffUser.schoolId === p.schoolId));
  const hasMeas = p.fortyYard || p.shuttle || p.vertical;
  const pending = session?.user ? await prisma.claimRequest.findFirst({ where: { playerId: p.id, userId: session.user.id, status: 'PENDING' } }) : null;
  const video = (u: string) => embedUrl(u);
  const soccer = isSoccer(p.school?.sport ?? p.sport); const hoops = isBasketball(p.school?.sport ?? p.sport);
  const goals = soccer ? await prisma.gameEvent.findMany({ where: { playerId: p.id }, orderBy: { createdAt: 'asc' } }) : [];
  const goalGames = goals.length ? await prisma.game.findMany({ where: { id: { in: [...new Set(goals.map((e) => e.gameId))] } }, include: { home: true, away: true } }) : [];
  const log = [...p.gameStats].sort((a, b) => a.game.date.getTime() - b.game.date.getTime());
  return (
    <>
      <section className="hero band"><div className="wrap">
        <p style={{ margin: 0 }}>{p.school ? <Link href={`/teams/${p.school.slug}`}>{p.school.name} {sportLabel(p.school.sport).toLowerCase()}</Link> : p.schoolName}{p.jersey ? ` · #${p.jersey}` : ''} · {p.position} · Class of {p.classYear}</p>
        <SportMarker sport={p.school?.sport ?? p.sport} />
        <h1>{playerName(p)}</h1>
        <p>{[height(p.heightIn), p.weightLb ? `${p.weightLb} lb` : '', p.gpa ? `GPA ${p.gpa}` : ''].filter(Boolean).join(' · ')}</p>
        {p.claimed && <p className="sub" style={{ color: '#D9EADF' }}>✓ Profile managed by the {p.claimedById ? 'player or family' : 'school'}</p>}
        {((!soccer && !hoops) || p.commitment || p.ratings.length > 0) && <div><CommitTag commitment={p.commitment} status={p.commitStatus} /></div>}
        <p><Link className="btn ghost" style={{ background: '#fff' }} href={`/compare?a=${p.id}`}>⚖️ Compare</Link> <Link className="btn ghost" style={{ background: '#fff' }} href={`/players/${p.id}/print`}>🖨 Recruiting one-pager</Link></p>
      </div></section>
      <section className="band"><div className="wrap grid2">
        {soccer && rating(p, 'TOPDRAWER') && <div className="card"><h2>Recruiting</h2><table><tbody>
          <tr><td>TopDrawerSoccer</td><td className="r">{rating(p, 'TOPDRAWER')!.stars ? <><span className="stars">{stars(rating(p, 'TOPDRAWER')!.stars)}</span><div className="sub">{rating(p, 'TOPDRAWER')!.stars}-star{rating(p, 'TOPDRAWER')!.stateRank ? ` · FL No. ${rating(p, 'TOPDRAWER')!.stateRank} in the class of ${p.classYear}` : ''}</div></> : <span className="sub">Not rated</span>}</td></tr>
          <tr><td>College commitment</td><td className="r">{p.commitment ?? <span className="sub">Uncommitted</span>}</td></tr>
          {!p.school && p.schoolName && <tr><td>School / club</td><td className="r">{p.schoolName}</td></tr>}
        </tbody></table></div>}
        {!soccer && !hoops && <div className="card"><h2>Recruiting ratings</h2><table><tbody>
          <tr><td>ESPN</td><td className="r"><RatingCell r={rating(p, 'ESPN')} /></td></tr>
          <tr><td>Rivals / On3</td><td className="r"><RatingCell r={rating(p, 'RIVALS_ON3')} /></td></tr>
          <tr><td>247Sports</td><td className="r"><RatingCell r={rating(p, 'SPORTS247')} /></td></tr>
          <tr><td>Industry composite</td><td className="r">{ind ? <><b>{ind.rating.toFixed(2)}</b><div className="sub">FL No. {ind.stateRank} · Natl No. {ind.natRank}</div></> : <span className="sub">Not rated</span>}</td></tr>
        </tbody></table></div>}
        {(!!p.offers.length || staff) && <div className="card"><h2>Offers ({p.offers.length})</h2>
          {p.offers.length ? <table><tbody>{p.offers.map((o) => <tr key={o.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{o.offeredAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })}</td><td><b>{o.college}</b>{p.commitment && o.college.toLowerCase() === p.commitment.toLowerCase() ? <span className="tag t-yes" style={{ marginLeft: 6 }}>{p.commitStatus === 'Signed' ? 'Signed' : 'Committed'}</span> : null}</td>
            {staff && <td className="r"><form action={removeOffer}><input type="hidden" name="playerId" value={p.id} /><input type="hidden" name="offerId" value={o.id} /><button className="btn ghost">Remove</button></form></td>}</tr>)}</tbody></table> : <p className="sub">No offers recorded.</p>}
          {staff && !p.id.startsWith('t_') && <form action={addOffer} className="form" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', maxWidth: 'none', marginTop: 8 }}>
            <input type="hidden" name="playerId" value={p.id} />
            <label style={{ flex: 2, minWidth: 160 }}>College<input name="college" required maxLength={80} placeholder="e.g. USF" /></label>
            <label style={{ flex: 1, minWidth: 140 }}>Date offered<input type="date" name="date" /></label>
            <button className="btn">Add offer</button></form>}
          <p className="sub">Entered by the player&apos;s coach.</p>
        </div>}
        {(hasMeas || p.heightIn || p.weightLb) && <div className="card"><h2>Measurables {p.measurablesVerified ? <span className="sub" style={{ color: '#1B7F3B' }}>✓ verified by coach</span> : hasMeas ? <span className="sub">self-reported</span> : null}</h2>
          <div className="kpis">{([['Height', height(p.heightIn)], ['Weight', p.weightLb ? `${p.weightLb} lb` : ''], ['40-yard', p.fortyYard ? `${p.fortyYard.toFixed(2)}s` : ''], ['Shuttle', p.shuttle ? `${p.shuttle.toFixed(2)}s` : ''], ['Vertical', p.vertical ? `${p.vertical}″` : '']] as [string, string][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><div className="sub">{k}</div><div className="num" style={{ fontSize: 26 }}>{v}</div></div>)}</div>
        </div>}
        {(p.bio || p.highlightUrl || p.contactEmail) && <div className="card" style={{ gridColumn: '1 / -1' }}><h2>About</h2>
          {p.bio && <p style={{ whiteSpace: 'pre-line' }}>{p.bio}</p>}
          {p.highlightUrl && (video(p.highlightUrl) ? <div style={{ position: 'relative', paddingTop: '56.25%' }}><iframe src={video(p.highlightUrl)!} title="Highlights" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, borderRadius: 12 }} /></div>
            : <p><a href={p.highlightUrl} target="_blank" rel="noopener nofollow">▶ Watch highlights</a></p>)}
          {p.contactEmail && <p className="sub">Recruiting contact: <a href={`mailto:${p.contactEmail}`}>{p.contactEmail}</a></p>}
        </div>}
        {p.stats.map((s) => (
          <div className="card" key={s.id}><h2>{soccer || hoops ? `${s.season}-${String(s.season + 1).slice(2)}` : s.season} season</h2><div className="kpis">{[
            ...(hoops ? [['Games', s.games], ['PPG', s.games ? +(s.points / s.games).toFixed(1) : 0], ['Points', s.points], ['RPG', s.games ? +(s.rebounds / s.games).toFixed(1) : 0], ['APG', s.games ? +(s.assists / s.games).toFixed(1) : 0], ['3-pointers', s.threes], ['Steals', s.steals], ['Blocks', s.blocks]] : soccer ? [['Games', s.games], ['Goals', s.goals], ['Assists', s.assists], ['Points', s.points], ['Shots', s.shots], ['On goal', s.sog], ['Saves', s.saves], ['Goals against', s.goalsAgainst], ['Shutouts', s.shutouts]]
              : [['Pass yds', s.passYds], ['Pass TD', s.passTd], ['INT', s.passInt], ['Rush yds', s.rushYds], ['Rush TD', s.rushTd], ['Rec yds', s.recYds], ['Rec TD', s.recTd]]),
          ].filter(([, v]) => v).map(([k, v]) => <div key={k as string}><div className="sub">{k}</div><div className="num" style={{ fontSize: 28 }}>{v as number}</div></div>)}</div></div>
        ))}
        {!!log.length && <div className="card scroll" style={{ gridColumn: '1 / -1' }}><h2>Game log</h2><table>
          <thead><tr><th>Date</th><th>Opponent</th><th className="r">Result</th>{hoops ? <><th className="r">Pts</th><th className="r">Reb</th><th className="r">Ast</th><th className="r">3PM</th></> : soccer ? <><th className="r">G</th><th className="r">A</th><th className="r">Saves</th></> : <><th className="r">Pass</th><th className="r">Rush</th><th className="r">Rec</th><th className="r">Tkl</th><th className="r">Sck</th><th className="r">Int</th></>}</tr></thead>
          <tbody>{log.map((l) => { const g = l.game; const home = g.homeId === l.schoolId; const opp = home ? g.away : g.home;
            const us = home ? g.homeScore : g.awayScore, them = home ? g.awayScore : g.homeScore;
            return <tr key={l.id}>
              <td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</td>
              <td>{home ? 'vs' : 'at'} <Link href={`/teams/${opp.slug}`}>{opp.name}</Link></td>
              <td className="r"><Link href={`/games/${g.id}`}>{g.status === 'FINAL' ? `${us! > them! ? 'W' : us! < them! ? 'L' : 'T'} ${us}–${them}` : 'Box'}</Link></td>
              {hoops ? <><td className="r">{l.points || '—'}</td><td className="r">{l.rebounds || '—'}</td><td className="r">{l.assists || '—'}</td><td className="r">{l.threes || '—'}</td></> : soccer ? <><td className="r">{l.goals || '—'}</td><td className="r">{l.assists || '—'}</td><td className="r">{l.saves || '—'}</td></> : <>
              <td className="r">{l.passAtt ? `${l.passComp}/${l.passAtt}, ${l.passYds} yds, ${l.passTd} TD` : '—'}</td>
              <td className="r">{l.rushAtt ? `${l.rushAtt}-${l.rushYds}, ${l.rushTd} TD` : '—'}</td>
              <td className="r">{l.rec ? `${l.rec}-${l.recYds}, ${l.recTd} TD` : '—'}</td>
              <td className="r">{l.tackles || '—'}</td><td className="r">{l.sacks || '—'}</td><td className="r">{l.ints || '—'}</td></>}
            </tr>; })}</tbody></table></div>}
        {!!goals.length && <div className="card scroll" style={{ gridColumn: '1 / -1' }}><h2>Goals scored (live on PrepIQ)</h2><table><tbody>
          {goals.map((e) => { const g = goalGames.find((x) => x.id === e.gameId); return g && <tr key={e.id}><td className="sub">{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}</td><td><Link href={`/games/${g.id}`}>{g.away.name} at {g.home.name}</Link></td><td>{e.kind === 'PK' ? 'Penalty kick' : 'Goal'}</td><td className="r sub">{e.awayScore}–{e.homeScore}</td></tr>; })}
        </tbody></table></div>}
        {owner && <div className="card" style={{ gridColumn: '1 / -1' }}><h2>Edit this profile</h2>
          <form action={updateProfile} className="form" style={{ display: 'grid', gap: 10, maxWidth: 640 }}>
            <input type="hidden" name="playerId" value={p.id} />
            <label>First name to show<input name="displayFirstName" defaultValue={p.displayFirstName ?? ''} placeholder={`${p.firstName}…`} /></label>
            <label style={{ flexDirection: 'row', gap: 8, alignItems: 'center', display: 'flex' }}><input type="checkbox" name="showFullName" defaultChecked={p.showFullName} style={{ width: 'auto' }} /> Show full name (otherwise &quot;{p.firstName[0]}. {p.lastName}&quot;)</label>
            <label>Highlight video link (YouTube, Hudl…)<input name="highlightUrl" defaultValue={p.highlightUrl ?? ''} placeholder="https://" /></label>
            <label>GPA<input name="gpa" defaultValue={p.gpa ?? ''} /></label>
            <label>Recruiting contact email (shown publicly)<input name="contactEmail" defaultValue={p.contactEmail ?? ''} /></label>
            <label>About<textarea name="bio" rows={4} defaultValue={p.bio ?? ''} /></label>
            <fieldset style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 10, display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}><legend className="sub">Measurables (a coach can verify them)</legend>
              <label>Height (ft)<input type="number" name="heightFt" min={4} max={7} defaultValue={p.heightIn ? Math.floor(p.heightIn / 12) : ''} /></label>
              <label>(in)<input type="number" name="heightIn" min={0} max={11.5} step={0.5} defaultValue={p.heightIn ? p.heightIn % 12 : ''} /></label>
              <label>Weight (lb)<input type="number" name="weightLb" min={80} max={400} defaultValue={p.weightLb ?? ''} /></label>
              <label>40-yard (s)<input type="number" name="fortyYard" step={0.01} min={3.8} max={8} defaultValue={p.fortyYard ?? ''} /></label>
              <label>Shuttle (s)<input type="number" name="shuttle" step={0.01} min={3.5} max={7} defaultValue={p.shuttle ?? ''} /></label>
              <label>Vertical (in)<input type="number" name="vertical" step={0.5} min={10} max={50} defaultValue={p.vertical ?? ''} /></label>
            </fieldset>
            <button className="btn">Save profile</button>
          </form></div>}
        {staff && <div className="card"><h2>Coach / admin</h2>
          <form action={staffUpdate} className="form" style={{ display: 'grid', gap: 8 }}>
            <input type="hidden" name="playerId" value={p.id} />
            <label style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center' }}><input type="checkbox" name="verified" defaultChecked={p.measurablesVerified} style={{ width: 'auto' }} /> Measurables verified</label>
            <label>College<input name="commitment" defaultValue={p.commitment ?? ''} placeholder="e.g. Florida State" /></label>
            <label>Status<select name="commitStatus" defaultValue={p.commitStatus ?? 'Committed'}><option>Committed</option><option>Signed</option><option>Decommitted</option></select></label>
            <button className="btn">Save</button>
          </form></div>}
        {!p.claimed && <div className="card"><h2>Is this you?</h2>
          <p className="sub">Players and parents can claim this profile to add highlights, a GPA and recruiting contact, and choose to show a full name. An admin checks each request.</p>
          {pending ? <p><b>Request sent.</b> <span className="sub">We&apos;ll review it soon.</span></p> : session?.user ? (
            <form action={requestClaim} className="form" style={{ display: 'grid', gap: 10 }}>
              <input type="hidden" name="playerId" value={p.id} />
              <label>I am the<select name="relation" defaultValue="Player"><option>Player</option><option>Parent/guardian</option></select></label>
              <label>Anything that helps us verify (school email, coach&apos;s name…)<textarea name="note" rows={3} /></label>
              <button className="btn">Claim this profile</button>
            </form>) : <p><Link className="btn" href={`/login?next=/players/${p.id}`}>Sign in to claim</Link></p>}
        </div>}
      </div></section>
    </>
  );
}
