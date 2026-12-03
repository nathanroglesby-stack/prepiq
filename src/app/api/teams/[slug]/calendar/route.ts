import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { sportLabel } from '@/lib/sport';

/* Calendar feed (.ics) for one team: every game plus coach-posted practices and events.
   Paste the address into Google Calendar ("From URL") or Apple Calendar ("New Calendar Subscription"). */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (line: string) => line.length <= 74 ? line : line.match(/.{1,73}/g)!.join('\r\n ');

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const school = await prisma.school.findUnique({ where: { slug: (await params).slug } });
  if (!school) return new Response('Not found', { status: 404 });
  const [games, events] = await Promise.all([
    prisma.game.findMany({ where: { season: SEASON, OR: [{ homeId: school.id }, { awayId: school.id }] }, include: { home: true, away: true }, orderBy: { date: 'asc' } }),
    prisma.teamEvent.findMany({ where: { schoolId: school.id }, orderBy: { start: 'asc' } }),
  ]);
  const origin = new URL(req.url).origin;
  const now = stamp(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PrepIQ//Team calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`${school.name} ${sportLabel(school.sport).toLowerCase()}`)}`, 'X-WR-TIMEZONE:America/New_York', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H'];
  for (const g of games) {
    const home = g.homeId === school.id; const opp = home ? g.away : g.home;
    const score = g.status === 'FINAL' ? ` (${home ? g.homeScore : g.awayScore}-${home ? g.awayScore : g.homeScore})` : '';
    lines.push('BEGIN:VEVENT', `UID:game-${g.id}@prepiq`, `DTSTAMP:${now}`, `DTSTART:${stamp(g.date)}`, `DTEND:${stamp(new Date(g.date.getTime() + 2.5 * 3600_000))}`,
      fold(`SUMMARY:${esc(`${home ? 'vs' : 'at'} ${opp.name}${score}`)}`), fold(`LOCATION:${esc(g.venue ?? `${g.home.name}, ${g.home.city}`)}`),
      fold(`DESCRIPTION:${esc(`${g.round ?? 'Game'} · ${origin}/games/${g.id}`)}`), fold(`URL:${origin}/games/${g.id}`), 'END:VEVENT');
  }
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:event-${e.id}@prepiq`, `DTSTAMP:${now}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end ?? new Date(e.start.getTime() + 2 * 3600_000))}`,
      fold(`SUMMARY:${esc(`${e.title} (${e.kind})`)}`), ...(e.location ? [fold(`LOCATION:${esc(e.location)}`)] : []), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${school.slug}.ics"`, 'Cache-Control': 'public, max-age=1800' } });
}
