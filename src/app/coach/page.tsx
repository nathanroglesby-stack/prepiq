import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { playerName } from '@/lib/names';
import { ET } from '@/lib/extras';
import { isBasketball, isSoccer, sportLabel } from '@/lib/sport';
import { SportMarker } from '@/components/SportNav';
import { addEvent, addGame, addPlayer, deleteAnnouncement, deleteEvent, deleteGame, postAnnouncement, saveBox, saveFinal, saveGameNote, saveTeamInfo, setTicket, updatePlayer } from './actions';

export const metadata = { title: 'Coach tools' };
export const dynamic = 'force-dynamic';

const FB: [string, string][] = [['passComp', 'Cmp'], ['passAtt', 'Att'], ['passYds', 'Pass yds'], ['passTd', 'Pass TD'], ['passInt', 'INT thrown'], ['rushAtt', 'Car'], ['rushYds', 'Rush yds'], ['rushTd', 'Rush TD'], ['rec', 'Rec'], ['recYds', 'Rec yds'], ['recTd', 'Rec TD'], ['tackles', 'Tkl'], ['sacks', 'Sacks'], ['ints', 'INT']];
const SC: [string, string][] = [['goals', 'Goals'], ['assists', 'Assists'], ['saves', 'Saves']];
const HB: [string, string][] = [['points', 'Pts'], ['threes', '3PM'], ['rebounds', 'Reb'], ['assists', 'Ast'], ['steals', 'Stl'], ['blocks', 'Blk']];
const num = { width: 58, padding: '4px 6px' } as const;

export default async function Coach({ searchParams }: { searchParams: Promise<{ team?: string; game?: string }> }) {
  const sp = await searchParams;
  const session = await auth();
  if (!session?.user) redirect('/login?next=/coach');
  const me = await prisma.user.findUnique({ where: { id: session.user.id } });
  let schoolId = me?.role === 'COACH' ? me.schoolId : null;
  const game = sp.game ? await prisma.game.findUnique({ where: { id: sp.game } }) : null;
  if (me?.role === 'ADMIN') {
    if (sp.team) schoolId = (await prisma.school.findUnique({ where: { slug: sp.team } }))?.id ?? null;
    else if (game) schoolId = game.homeId;
  }
  if (!schoolId) {
    return <section className="band"><div className="wrap" style={{ maxWidth: 720 }}><div className="card"><h1>Coach tools</h1>
      {me?.role === 'ADMIN' ? <form action="/coach" className="form" style={{ display: 'flex', gap: 10, alignItems: 'end' }}><label style={{ flex: 1 }}>Team page address (the part after /teams/)<input name="team" placeholder="armwood-hawks" /></label><button className="btn">Open</button></form>
        : <p>Coach tools are for head coaches and team staff. Ask the site admin to set your account to <b>Coach</b> for your team (Admin → Users). Each sport is its own team, so pick the right one.</p>}
    </div></div></section>;
  }
  const school = await prisma.school.findUniqueOrThrow({ where: { id: schoolId }, include: { players: { orderBy: [{ lastName: 'asc' }] } } });
  const soccer = isSoccer(school.sport);
  const news = await prisma.announcement.findMany({ where: { schoolId: school.id }, orderBy: { createdAt: 'desc' }, take: 10 });
  const [games, opponents] = await Promise.all([
    prisma.game.findMany({ where: { season: SEASON, OR: [{ homeId: school.id }, { awayId: school.id }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } }),
    prisma.school.findMany({ where: { sport: school.sport, NOT: { id: school.id } }, select: { id: true, name: true, city: true, state: true }, orderBy: { name: 'asc' } }),
  ]);
  const sel = games.find((g) => g.id === sp.game) ?? [...games].reverse().find((g) => g.date.getTime() < Date.now() + 6 * 3600_000);
  const box = sel ? await prisma.playerGameStat.findMany({ where: { gameId: sel.id, schoolId: school.id } }) : [];
  const upcomingGames = games.filter((g) => g.status !== 'FINAL' && g.date.getTime() > Date.now() - 6 * 3600_000);
  const noteGame = games.find((g) => g.id === sp.game) ?? upcomingGames[0] ?? sel;
  const [note, events] = await Promise.all([
    noteGame ? prisma.gameNote.findUnique({ where: { gameId_schoolId: { gameId: noteGame.id, schoolId: school.id } } }) : null,
    prisma.teamEvent.findMany({ where: { schoolId: school.id, start: { gte: new Date(Date.now() - 86400_000) } }, orderBy: { start: 'asc' } }),
  ]);
  const val = (pid: string, f: string) => { const l = box.find((b) => b.playerId === pid) as any; return l?.[f] || ''; };
  const fields = soccer ? SC : isBasketball(school.sport) ? HB : FB;
  const hidden = <input type="hidden" name="schoolId" value={school.id} />;
  const when = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: ET });
  const base = me?.role === 'ADMIN' ? `/coach?team=${school.slug}&` : '/coach?';
  return (
    <section className="band"><div className="wrap">
      <SportMarker sport={school.sport} />
      <p className="sub" style={{ margin: 0 }}><Link href={`/teams/${school.slug}`}>← Team page</Link></p>
      <h1>Coach tools: {school.name} {sportLabel(school.sport).toLowerCase()}</h1>
      <p className="sub"><Link href={`/teams/${school.slug}/media`}>📸 Media day kit</Link> · <a href={`/api/teams/${school.slug}/calendar`}>📅 Calendar feed</a></p>
      <p className="sub">Changes show on the site right away. Final scores you enter send an alert to the team&apos;s followers. Games that come from MaxPreps keep your score until MaxPreps posts its own final.</p>

      <div className="card scroll"><h2>Final score and box score</h2>
        <div className="chips">{games.filter((g) => g.date.getTime() < Date.now() + 6 * 3600_000).slice(-12).map((g) => (
          <Link key={g.id} className="chip" aria-current={sel?.id === g.id} href={`${base}game=${g.id}`}>{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })} {g.homeId === school.id ? 'vs' : 'at'} {(g.homeId === school.id ? g.away : g.home).name}{g.status === 'FINAL' ? ' ✓' : ''}</Link>
        ))}</div>
        {sel ? <>
          <form action={saveFinal} className="form" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
            {hidden}<input type="hidden" name="gameId" value={sel.id} />
            <label>{sel.away.name}<input type="number" min={0} name="awayScore" defaultValue={sel.awayScore ?? ''} required style={{ width: 90 }} /></label>
            <label>{sel.home.name}<input type="number" min={0} name="homeScore" defaultValue={sel.homeScore ?? ''} required style={{ width: 90 }} /></label>
            <label style={{ display: 'flex', flexDirection: 'row', gap: 6, alignItems: 'center' }}><input type="checkbox" name="overtime" defaultChecked={sel.overtime} style={{ width: 'auto' }} /> Overtime</label>
            <button className="btn">{sel.status === 'FINAL' ? 'Update final' : 'Save final score'}</button>
          </form>
          <form action={saveBox} style={{ marginTop: 16 }}>
            {hidden}<input type="hidden" name="gameId" value={sel.id} />
            <table><thead><tr><th>Player</th>{fields.map(([, l]) => <th key={l} className="r">{l}</th>)}</tr></thead>
              <tbody>{school.players.map((p) => <tr key={p.id}><td style={{ whiteSpace: 'nowrap' }}>{p.jersey ? `#${p.jersey} ` : ''}{playerName(p)} <span className="sub">{p.position ?? ''}</span></td>
                {fields.map(([f]) => <td key={f} className="r"><input type="number" min={0} step={f === 'tackles' || f === 'sacks' ? 0.5 : 1} name={`${p.id}:${f}`} defaultValue={val(p.id, f)} style={num} /></td>)}</tr>)}</tbody></table>
            <p><button className="btn">Save box score</button> <span className="sub">Leave blanks for players who didn&apos;t record a stat.</span></p>
          </form>
        </> : <p className="sub">No games played yet this season.</p>}
      </div>

      {noteGame && <div className="card"><h2>Game notes: {noteGame.homeId === school.id ? 'vs' : 'at'} {(noteGame.homeId === school.id ? noteGame.away : noteGame.home).name}</h2>
        <div className="chips">{[...upcomingGames.slice(0, 6), ...(sel && !upcomingGames.includes(sel) ? [sel] : [])].map((g) => <Link key={g.id} className="chip" aria-current={noteGame.id === g.id} href={`${base}game=${g.id}`}>{g.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })} {(g.homeId === school.id ? g.away : g.home).name}</Link>)}</div>
        <p className="sub">Shown on the game page. Add highlights after the game, availability before it.</p>
        <form action={saveGameNote} className="form" style={{ display: 'grid', gap: 8, maxWidth: 640 }}>
          {hidden}<input type="hidden" name="gameId" value={noteGame.id} />
          <label>Availability (who&apos;s in or out; please no medical details about players)<textarea name="availability" rows={2} maxLength={600} defaultValue={note?.availability ?? ''} placeholder="Starting QB back this week. Two starters out." /></label>
          <label>Highlight video (YouTube or Hudl link)<input name="highlightUrl" defaultValue={note?.highlightUrl ?? ''} placeholder="https://www.hudl.com/video/…" /></label>
          <button className="btn">Save game notes</button>
        </form></div>}

      <div className="card"><h2>Team calendar</h2>
        <p className="sub">Practices, meetings and events show on your team page and in the calendar feed families can subscribe to.</p>
        {!!events.length && <table><tbody>{events.map((e) => <tr key={e.id}><td className="sub" style={{ whiteSpace: 'nowrap' }}>{when(e.start)}</td><td><b>{e.title}</b> <span className="sub">{e.kind}{e.location ? ` · ${e.location}` : ''}</span></td><td className="r"><form action={deleteEvent}>{hidden}<input type="hidden" name="id" value={e.id} /><button className="btn ghost">Delete</button></form></td></tr>)}</tbody></table>}
        <form action={addEvent} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end', maxWidth: 'none' }}>
          {hidden}
          <label>What<input name="title" required maxLength={120} placeholder="Team practice" /></label>
          <label>Type<select name="kind"><option>Practice</option><option>Event</option><option>Meeting</option><option>Fundraiser</option></select></label>
          <label>Date<input type="date" name="date" required /></label>
          <label>Start<input type="time" name="time" defaultValue="15:30" /></label>
          <label>End (optional)<input type="time" name="endTime" /></label>
          <label>Where<input name="location" maxLength={160} /></label>
          <button className="btn">Add to calendar</button>
        </form></div>

      <div className="card"><h2>Boosters and stadium</h2>
        <form action={saveTeamInfo} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', maxWidth: 'none' }}>
          {hidden}
          <label>Booster club donation link<input name="donateUrl" defaultValue={school.donateUrl ?? ''} placeholder="https://…" /></label>
          <label>Booster message<textarea name="boosterNote" rows={2} maxLength={600} defaultValue={school.boosterNote ?? ''} placeholder="Help fund new helmets this season." /></label>
          <label>Stadium name<input name="stadium" defaultValue={school.stadium ?? ''} /></label>
          <label>Stadium address<input name="stadiumAddress" defaultValue={school.stadiumAddress ?? ''} /></label>
          <label>Parking notes<textarea name="parkingNote" rows={2} maxLength={400} defaultValue={school.parkingNote ?? ''} placeholder="Free lot on the north side; gates open 6 PM." /></label>
          <div style={{ alignSelf: 'end' }}><button className="btn">Save</button></div>
        </form>
        <p className="sub">Team sponsors (shown as a supporters wall on your team page) are added by the site admin.</p></div>

      <div className="card"><h2>Team news</h2>
        <p className="sub">Posts show on your team page and send an alert to everyone who follows the team.</p>
        <form action={postAnnouncement} className="form" style={{ display: 'grid', gap: 8, maxWidth: 640 }}>
          {hidden}
          <label>Headline<input name="title" maxLength={120} required placeholder="Friday's game moved to 6 PM" /></label>
          <label>Details<textarea name="body" rows={3} maxLength={2000} /></label>
          <button className="btn">Post and notify followers</button>
        </form>
        {!!news.length && <table style={{ marginTop: 12 }}><tbody>{news.map((n) => <tr key={n.id}><td><b>{n.title}</b><div className="sub">{n.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: ET })}</div></td><td className="r"><form action={deleteAnnouncement}>{hidden}<input type="hidden" name="id" value={n.id} /><button className="btn ghost">Delete</button></form></td></tr>)}</tbody></table>}
      </div>

      <div className="card scroll"><h2>Schedule</h2>
        <table><tbody>{games.map((g) => <tr key={g.id}>
          <td className="sub" style={{ whiteSpace: 'nowrap' }}>{when(g.date)}</td>
          <td><Link href={`/games/${g.id}`}>{g.homeId === school.id ? 'vs' : 'at'} {(g.homeId === school.id ? g.away : g.home).name}</Link>{g.status === 'FINAL' ? <span className="sub"> · {g.homeId === school.id ? g.homeScore : g.awayScore}–{g.homeId === school.id ? g.awayScore : g.homeScore}</span> : null}</td>
          <td className="sub">{g.round}{g.source === 'coach' ? ' · added by you' : ''}</td>
          <td>{g.status !== 'FINAL' && g.date.getTime() > Date.now() - 6 * 3600_000 && <form action={setTicket} style={{ display: 'flex', gap: 4 }}>{hidden}<input type="hidden" name="gameId" value={g.id} /><input name="ticketUrl" defaultValue={g.ticketUrl ?? ''} placeholder="Ticket link (GoFan…)" style={{ width: 180 }} /><button className="btn ghost">Save</button></form>}</td>
          <td className="r">{g.source === 'coach' && <form action={deleteGame}>{hidden}<input type="hidden" name="gameId" value={g.id} /><button className="btn ghost">Remove</button></form>}</td>
        </tr>)}</tbody></table>
        <h3>Add a game</h3>
        <form action={addGame} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', alignItems: 'end' }}>
          {hidden}
          <label>Opponent<select name="opponentId" required defaultValue=""><option value="" disabled>Pick…</option>{opponents.map((o) => <option key={o.id} value={o.id}>{o.name}{o.city ? ` (${o.city}${o.state && o.state !== 'FL' ? `, ${o.state}` : ''})` : ''}</option>)}</select></label>
          <label>Date<input type="date" name="date" required /></label>
          <label>Time<input type="time" name="time" defaultValue={soccer ? '19:00' : '19:00'} /></label>
          <label>Home or away<select name="homeAway"><option value="home">Home</option><option value="away">Away</option></select></label>
          <label>Round (optional)<input name="round" placeholder="Regular season" /></label>
          <label>Venue (optional)<input name="venue" /></label>
          <button className="btn">Add game</button>
        </form>
      </div>

      <div className="card scroll"><h2>Roster ({school.players.length})</h2>
        <p className="sub">Names show on the site as first initial and last name, unless the player or a parent claims the profile.</p>
        <table><thead><tr><th>Player</th><th>#</th><th>Position</th><th>Class of</th><th></th></tr></thead><tbody>
          {school.players.map((p) => <tr key={p.id}><td>{playerName(p)}</td><td colSpan={4}>
            <form action={updatePlayer} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              {hidden}<input type="hidden" name="playerId" value={p.id} />
              <input name="jersey" defaultValue={p.jersey ?? ''} style={{ width: 56 }} aria-label="Jersey" />
              <input name="position" defaultValue={p.position ?? ''} style={{ width: 110 }} aria-label="Position" />
              <input type="number" name="classYear" defaultValue={p.classYear ?? ''} style={{ width: 90 }} aria-label="Class of" />
              <button className="btn ghost">Save</button>
              {p.id.startsWith('c_') && <button className="btn ghost" name="remove" value="1">Remove</button>}
            </form></td></tr>)}
        </tbody></table>
        <h3>Add a player</h3>
        <form action={addPlayer} className="form" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end' }}>
          {hidden}
          <label>First name<input name="firstName" required /></label>
          <label>Last name<input name="lastName" required /></label>
          <label>Jersey<input name="jersey" /></label>
          <label>Position<input name="position" placeholder={soccer ? 'MF, D, F, GK' : isBasketball(school.sport) ? 'G, F, C' : 'QB, RB, WR…'} /></label>
          <label>Class of<input type="number" name="classYear" placeholder="2028" /></label>
          <button className="btn">Add player</button>
        </form>
      </div>
    </div></section>
  );
}
