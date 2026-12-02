/* Ask PrepIQ: answers questions with Claude, grounded only in PrepIQ's database. */
import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { SEASON } from '@/lib/queries';
import { leader, playerName, record } from '@/lib/names';

const client = new Anthropic();
const body = z.object({ question: z.string().min(2).max(500) });
const hits = new Map<string, number[]>(); // simple per-IP limit: 10 questions / 10 minutes

async function context() {
  const [teams, games, players] = await Promise.all([
    prisma.teamSeason.findMany({ where: { season: SEASON, school: { sport: 'football' } }, include: { school: true }, orderBy: [{ stateRank: { sort: 'asc', nulls: 'last' } }], take: 600 }),
    prisma.game.findMany({ where: { season: SEASON, sport: 'football' }, include: { home: true, away: true }, orderBy: { date: 'desc' }, take: 400 }),
    prisma.player.findMany({ where: { ratings: { some: { service: 'INDUSTRY' } } }, include: { ratings: true, school: true }, take: 300 }),
  ]);
  const t = teams.map((s) => [s.stateRank ?? '-', s.school.name, s.school.city, s.school.county ?? '', record(s), s.school.classification ?? s.school.association, s.school.district ?? '', s.districtRecord ?? '', s.school.headCoach ?? '', leader(s.topPasser, ' pass TD'), leader(s.topRusher, ' rush yds/g')].join(' | '));
  const g = games.map((x) => [x.date.toISOString().slice(0, 10), x.round ?? '', `${x.away.name} ${x.awayScore ?? ''}`, `at ${x.home.name} ${x.homeScore ?? ''}`, x.status, x.venue ?? ''].join(' | '));
  const p = players.map((x) => [playerName(x), x.classYear, x.position, x.school?.name ?? x.schoolName, ...x.ratings.map((r) => `${r.service} ${r.rating}${r.stars ? ` ${r.stars}*` : ''}${r.stateRank ? ` FL#${r.stateRank}` : ''}`), x.commitment ?? 'uncommitted'].join(' | '));
  return `TEAMS (state rank | school | city | county | record | class | district | district record | coach | top passer | top rusher)\n${t.join('\n')}\n\nGAMES (date | round | away | home | status | venue)\n${g.join('\n')}\n\nRECRUITS (name | class | pos | school | ratings | commitment)\n${p.join('\n')}`;
}

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Ask a question of 2–500 characters.' }, { status: 400 });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const now = Date.now(); const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 10) return NextResponse.json({ error: 'Too many questions. Try again in a few minutes.' }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const msg = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL ?? 'claude-haiku-5-5',
    max_tokens: 600,
    system: 'You are PrepIQ, an assistant for Florida high school football. Answer only from the DATA provided. If the data does not contain the answer, say so. Refer to players exactly as written in the data (first initial and last name); never guess full names. Be concise: 1–4 sentences or a short list, plain text.',
    messages: [{ role: 'user', content: `DATA:\n${await context()}\n\nQUESTION: ${parsed.data.question}` }],
  });
  const text = msg.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('\n');
  return NextResponse.json({ answer: text });
}
