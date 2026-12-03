import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { bannedUntil, blocked } from '@/lib/moderation';

/* Game chat: GET the latest messages; POST {body} to send (signed in); POST {report: id} to flag one for the admins;
   POST {hide: id} (admin) to remove one. Banned users and blocked words are checked in lib/moderation. */

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const msgs = await prisma.chatMessage.findMany({ where: { gameId: id, hidden: false }, include: { user: { select: { id: true, name: true, role: true } } }, orderBy: { createdAt: 'desc' }, take: 60 });
  return NextResponse.json(msgs.reverse().map((m) => ({ id: m.id, body: m.body, at: m.createdAt, who: m.user.name || `Fan ${m.user.id.slice(-4).toUpperCase()}`, role: m.user.role })));
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Sign in to chat' }, { status: 401 });
  const data = await req.json().catch(() => ({}));
  if (data.hide) {
    if (session.user.role !== 'ADMIN') return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
    await prisma.chatMessage.update({ where: { id: String(data.hide) }, data: { hidden: true } });
    return NextResponse.json({ ok: true });
  }
  if (data.report) {
    const targetId = String(data.report);
    const open = await prisma.report.findFirst({ where: { userId: session.user.id, targetId, status: 'OPEN' } });
    if (!open) await prisma.report.create({ data: { userId: session.user.id, kind: 'chat', targetId, reason: String(data.reason ?? '').slice(0, 200) || null } });
    return NextResponse.json({ ok: true });
  }
  const ban = await bannedUntil(session.user.id);
  if (ban) return NextResponse.json({ error: `Your chat access is paused until ${ban.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}.` }, { status: 403 });
  const body = String(data.body ?? '').trim().slice(0, 280);
  if (!body) return NextResponse.json({ error: 'Empty message' }, { status: 400 });
  if (await blocked(body)) return NextResponse.json({ error: 'Keep it clean, please.' }, { status: 400 });
  const last = await prisma.chatMessage.findFirst({ where: { userId: session.user.id }, orderBy: { createdAt: 'desc' } });
  if (last && Date.now() - last.createdAt.getTime() < 5000) return NextResponse.json({ error: 'Slow down a little.' }, { status: 429 });
  if (!(await prisma.game.findUnique({ where: { id } }))) return NextResponse.json({ error: 'No such game' }, { status: 404 });
  await prisma.chatMessage.create({ data: { gameId: id, userId: session.user.id, body } });
  return NextResponse.json({ ok: true });
}
