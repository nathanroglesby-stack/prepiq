import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireRole } from '@/auth';
import { addBannedWord, removeBannedWord, resolveReport, setBan, addSponsor, approveClaim, approveSubmission, deleteSponsor, rejectClaim, rejectSubmission, setUserRole, setPlayerPrivacy, setStreamUrl, toggleSponsor } from './actions';
import { playerName } from '@/lib/names';
import { closePoll, createPoll, createPotw } from '../polls/actions';
import { reviewPhoto } from '../games/[id]/photo-actions';
import { SEASON, upcomingSince } from '@/lib/queries';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function Admin({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireRole('ADMIN');
  const { p } = await searchParams;
  const [polls, photos] = await Promise.all([
    prisma.poll.findMany({ where: { closesAt: { gt: new Date() } }, include: { _count: { select: { votes: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.photo.findMany({ where: { approved: false }, include: { user: true }, orderBy: { createdAt: 'asc' }, take: 40 }),
  ]);
  const [reports, words] = await Promise.all([
    prisma.report.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'asc' }, take: 50 }),
    prisma.bannedWord.findMany({ orderBy: { word: 'asc' } }),
  ]);
  const [reportedChats, reportedPhotos] = await Promise.all([
    prisma.chatMessage.findMany({ where: { id: { in: reports.filter((r) => r.kind === 'chat').map((r) => r.targetId) } }, include: { user: true } }),
    prisma.photo.findMany({ where: { id: { in: reports.filter((r) => r.kind === 'photo').map((r) => r.targetId) } }, include: { user: true } }),
  ]);
  const seen = new Set<string>();
  const queue = reports.filter((r) => !seen.has(r.targetId) && seen.add(r.targetId)).map((r) => ({ r, n: reports.filter((x) => x.targetId === r.targetId).length, chat: reportedChats.find((m) => m.id === r.targetId), photo: reportedPhotos.find((p) => p.id === r.targetId) }));
  const [claims, sponsors] = await Promise.all([
    prisma.claimRequest.findMany({ where: { status: 'PENDING' }, include: { player: { include: { school: true } }, user: true }, orderBy: { createdAt: 'asc' } }),
    prisma.sponsor.findMany({ orderBy: { createdAt: 'desc' } }),
  ]);
  const [pending, users, schools, players, upcoming] = await Promise.all([
    prisma.scoreSubmission.findMany({ where: { status: 'PENDING' }, include: { submitter: true }, orderBy: { createdAt: 'asc' } }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.school.findMany({ where: { state: 'FL' }, select: { id: true, name: true, city: true, sport: true }, orderBy: [{ name: 'asc' }, { sport: 'asc' }] }),
    p ? prisma.player.findMany({ where: { lastName: { contains: p, mode: 'insensitive' } }, take: 20 }) : Promise.resolve([]),
    prisma.game.findMany({ where: { season: SEASON, OR: [{ status: 'LIVE' }, { sport: 'football', status: 'SCHEDULED', date: { gte: upcomingSince() } }, { sport: { not: 'football' }, status: 'SCHEDULED', date: { gte: upcomingSince(), lte: new Date(Date.now() + 2 * 86400_000) } }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } }),
  ]);
  return (
    <section className="band"><div className="wrap">
      <h1>Admin</h1>
      <div className="card scroll"><h2>Pending scores ({pending.length})</h2>
        {pending.length ? <table><thead><tr><th>Date</th><th>Game</th><th>Round</th><th>Submitted by</th><th></th></tr></thead><tbody>
          {pending.map((s) => <tr key={s.id}><td>{s.date.toISOString().slice(0, 10)}</td><td>{s.awayName} {s.awayScore} at {s.homeName} {s.homeScore}{s.notes && <div className="sub">{s.notes}</div>}</td><td className="sub">{s.round}</td><td className="sub">{s.submitter.email} ({s.submitter.role.toLowerCase()})</td>
            <td className="r"><form action={approveSubmission.bind(null, s.id)} style={{ display: 'inline' }}><button className="btn">Approve</button></form> <form action={rejectSubmission.bind(null, s.id)} style={{ display: 'inline' }}><button className="btn ghost">Reject</button></form></td></tr>)}
        </tbody></table> : <p className="sub">Nothing waiting.</p>}
      </div>
      <div className="card scroll"><h2>Reports ({queue.length})</h2>
        {queue.length ? <table><tbody>{queue.map(({ r, n, chat, photo }) => <tr key={r.id}>
          <td>{chat ? <><b>{chat.user.name || chat.user.email}</b>: “{chat.body}”<div className="sub">chat · <Link href={`/games/${chat.gameId}`}>game</Link></div></> : photo ? <><a href={photo.url} target="_blank" rel="noopener"><img src={photo.url} alt="Reported photo" style={{ width: 120, borderRadius: 8 }} /></a><div className="sub">photo by {photo.user.email} · <Link href={`/games/${photo.gameId}`}>game</Link></div></> : <span className="sub">Already removed</span>}
            <div className="sub">{n} report{n > 1 ? 's' : ''}{r.reason ? ` · “${r.reason}”` : ''}</div></td>
          <td className="r"><form action={resolveReport} style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}><input type="hidden" name="reportId" value={r.id} />
            <button className="btn" name="act" value="remove">Remove</button><button className="btn" name="act" value="ban">Remove + ban 7 days</button><button className="btn ghost" name="act" value="dismiss">Keep</button></form></td>
        </tr>)}</tbody></table> : <p className="sub">No open reports. Fans can report chat messages and photos from game pages.</p>}
        <h3>Blocked words</h3>
        <p className="sub">Chat messages and photo captions with these words are refused (on top of the built-in list of slurs and profanity).</p>
        <div className="chips">{words.map((w) => <form key={w.word} action={removeBannedWord}><input type="hidden" name="word" value={w.word} /><button className="chip" title="Remove">{w.word} ✕</button></form>)}</div>
        <form action={addBannedWord} style={{ display: 'flex', gap: 8, maxWidth: 420, marginTop: 8 }}><input name="word" placeholder="Add a word" required /><button className="btn ghost">Add</button></form>
      </div>
      <div className="card scroll"><h2>Profile claims ({claims.length})</h2>
        {claims.length ? <table><tbody>{claims.map((c) => <tr key={c.id}>
          <td><Link href={`/players/${c.playerId}`}><b>{playerName(c.player)}</b></Link><div className="sub">{c.player.school?.name ?? c.player.schoolName} · {c.player.classYear}</div></td>
          <td>{c.user.email}<div className="sub">{c.relation}{c.note ? ` · ${c.note}` : ''}</div></td>
          <td className="r"><form action={approveClaim.bind(null, c.id)} style={{ display: 'inline' }}><button className="btn">Approve</button></form> <form action={rejectClaim.bind(null, c.id)} style={{ display: 'inline' }}><button className="btn ghost">Reject</button></form></td>
        </tr>)}</tbody></table> : <p className="sub">No claim requests waiting. Check the requester before approving (for example, a school or family email that matches).</p>}
      </div>
      <div className="card scroll"><h2>Photos waiting ({photos.length})</h2>
        {photos.length ? <div className="photos">{photos.map((ph) => <figure key={ph.id} style={{ margin: 0 }}><a href={ph.url} target="_blank" rel="noopener"><img src={ph.url} alt={ph.caption ?? 'Photo'} /></a>
          <figcaption className="sub">{ph.caption} · {ph.user.email} · <Link href={`/games/${ph.gameId}`}>game</Link></figcaption>
          <form action={reviewPhoto} style={{ display: 'flex', gap: 6 }}><input type="hidden" name="photoId" value={ph.id} /><button className="btn" name="approve" value="1">Approve</button><button className="btn ghost" name="approve" value="0">Delete</button></form>
        </figure>)}</div> : <p className="sub">No photos waiting.{process.env.BLOB_READ_WRITE_TOKEN ? '' : ' Photo uploads are off until a Vercel Blob store is connected to the project.'}</p>}
      </div>
      <div className="card scroll"><h2>Polls and Player of the Week</h2>
        {!!polls.length && <table><tbody>{polls.map((pl) => <tr key={pl.id}><td><Link href="/polls">{pl.question}</Link><div className="sub">{pl._count.votes} votes · closes {pl.closesAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div></td><td className="r"><form action={closePoll.bind(null, pl.id)}><button className="btn ghost">Close now</button></form></td></tr>)}</tbody></table>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
          {['football', 'boys-soccer', 'girls-soccer'].map((sp) => <form key={sp} action={createPotw}><input type="hidden" name="sport" value={sp} /><button className="btn ghost">⭐ Start Player of the Week: {sp.replace('-', ' ')}</button></form>)}
        </div>
        <p className="sub">Player of the Week nominees come from that sport&apos;s top performers this week. Voting runs 5 days.</p>
        <form action={createPoll} className="form" style={{ display: 'grid', gap: 8, maxWidth: 640 }}>
          <label>Question<input name="question" required placeholder="Who wins the 6A state title?" /></label>
          <label>Answers (one per line)<textarea name="options" rows={4} required /></label>
          <div style={{ display: 'flex', gap: 8 }}><label style={{ flex: 1 }}>Sport<select name="sport" defaultValue=""><option value="">All</option><option value="football">Football</option><option value="boys-soccer">Boys soccer</option><option value="girls-soccer">Girls soccer</option></select></label>
            <label style={{ flex: 1 }}>Open for (days)<input type="number" name="days" min={1} max={30} defaultValue={7} /></label></div>
          <button className="btn">Create poll</button>
        </form>
      </div>
      <div className="card scroll"><h2>Sponsors ({sponsors.length})</h2>
        <p className="sub">Shown as &quot;Presented by&quot; on sport home pages, game pages and team pages. A team sponsor shows only on that team and its games; a sport sponsor on that sport; otherwise site-wide.</p>
        {!!sponsors.length && <table><tbody>{sponsors.map((sp) => <tr key={sp.id}>
          <td><a href={sp.url} target="_blank" rel="noopener"><b>{sp.name}</b></a><div className="sub">{sp.tagline}</div></td>
          <td className="sub">{sp.schoolId ? `Team: ${schools.find((x) => x.id === sp.schoolId)?.name ?? '?'}` : sp.sport ?? 'All sports'}</td>
          <td className="r"><form action={toggleSponsor.bind(null, sp.id)} style={{ display: 'inline' }}><button className="btn ghost">{sp.active ? 'Pause' : 'Turn on'}</button></form> <form action={deleteSponsor.bind(null, sp.id)} style={{ display: 'inline' }}><button className="btn ghost">Remove</button></form></td>
        </tr>)}</tbody></table>}
        <form action={addSponsor} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', alignItems: 'end' }}>
          <label>Business name<input name="name" required /></label>
          <label>Website<input name="url" required placeholder="https://" /></label>
          <label>Tagline<input name="tagline" placeholder="Proud supporter of Florida high school sports" /></label>
          <label>Logo image link (optional)<input name="imageUrl" placeholder="https://…" /></label>
          <label>Sport<select name="sport" defaultValue=""><option value="">All sports</option><option value="football">Football</option><option value="boys-soccer">Boys soccer</option><option value="girls-soccer">Girls soccer</option></select></label>
          <label>Only for one team<select name="schoolId" defaultValue=""><option value="">—</option>{schools.map((x) => <option key={x.id} value={x.id}>{x.name}{x.city ? ` (${x.city})` : ''}{x.sport !== 'football' ? ` · ${x.sport === 'boys-soccer' ? 'Boys soccer' : 'Girls soccer'}` : ''}</option>)}</select></label>
          <button className="btn">Add sponsor</button>
        </form>
      </div>
      <div className="card scroll"><h2>Users</h2><table><thead><tr><th>Email</th><th>Role and school</th></tr></thead><tbody>
        {users.map((u) => <tr key={u.id}><td>{u.email}<div className="sub">{u.name}</div></td><td>
          <form action={setUserRole} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input type="hidden" name="userId" value={u.id} />
            <select name="role" defaultValue={u.role} style={{ width: 120 }}><option>FAN</option><option>COACH</option><option>ADMIN</option></select>
            <select name="schoolId" defaultValue={u.schoolId ?? ''} style={{ width: 260 }}><option value="">No school</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` (${s.city})` : ''}{s.sport !== 'football' ? ` · ${s.sport === 'boys-soccer' ? 'Boys soccer' : 'Girls soccer'}` : ''}</option>)}</select>
            <button className="btn ghost">Save</button></form>
          <form action={setBan} style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}><input type="hidden" name="userId" value={u.id} />
            {u.bannedUntil && u.bannedUntil > new Date() ? <><span className="tag t-warn">Paused until {u.bannedUntil.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span><button className="btn ghost" name="days" value="0">Lift ban</button></>
              : <><button className="btn ghost" name="days" value="1">Pause 1 day</button><button className="btn ghost" name="days" value="7">Pause 7 days</button></>}</form></td></tr>)}
      </tbody></table></div>
      <div className="card scroll"><h2>Game streams ({upcoming.filter((g) => g.streamUrl).length}/{upcoming.length} linked)</h2>
        <p className="sub">Paste the NFHS Network event link for each upcoming game (find it on nfhsnetwork.com → the home school&apos;s page). Leave blank to show a &ldquo;Find stream&rdquo; search link instead.</p>
        <table><tbody>{upcoming.map((g) => <tr key={g.id}>
          <td style={{ minWidth: 220 }}><b>{g.away.name} at {g.home.name}</b>{g.sport !== 'football' && <span className="sub"> ⚽ {g.sport === 'boys-soccer' ? 'boys' : 'girls'}</span>} <Link href={`/games/${g.id}/live`} className="sub">(keep score)</Link><div className="sub">{g.round} · {g.date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}</div></td>
          <td style={{ width: '60%' }}><form action={setStreamUrl} style={{ display: 'flex', gap: 8 }}><input type="hidden" name="gameId" value={g.id} />
            <input name="streamUrl" type="url" placeholder="https://www.nfhsnetwork.com/events/..." defaultValue={g.streamUrl ?? ''} />
            <button className="btn ghost">Save</button></form></td>
        </tr>)}</tbody></table>
      </div>
      <div className="card"><h2>Player profile claims</h2>
        <form action="/admin" className="form" style={{ maxWidth: 360 }}><label>Find player by last name<input name="p" defaultValue={p ?? ''} /></label></form>
        <table><tbody>{players.map((pl) => <tr key={pl.id}><td>{pl.firstName} {pl.lastName} <span className="sub">{pl.position} · {pl.classYear}</span></td><td>
          <form action={setPlayerPrivacy} style={{ display: 'flex', gap: 12, alignItems: 'center' }}><input type="hidden" name="playerId" value={pl.id} />
            <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" name="claimed" defaultChecked={pl.claimed} style={{ width: 20, minHeight: 20 }} />Verified claim</label>
            <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" name="showFullName" defaultChecked={pl.showFullName} style={{ width: 20, minHeight: 20 }} />Show full name</label>
            <button className="btn ghost">Save</button></form></td></tr>)}</tbody></table>
      </div>
    </div></section>
  );
}
