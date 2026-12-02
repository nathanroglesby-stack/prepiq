/* Followers get an in-site notification (bell) and, if they turned it on, a push notification.
   Takes a PrismaClient so the seed script can use it too. */
import type { PrismaClient } from '@prisma/client';
import webpush from 'web-push';

let vapidReady: boolean | null = null;
function vapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  vapidReady = !!(pub && priv);
  if (vapidReady) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@prepiq.app', pub!, priv!);
  return vapidReady;
}

export type Alert = { title: string; body: string; url: string };

/** Notify everyone who follows any of the given schools (each user once). */
export async function notifyFollowers(prisma: PrismaClient, schoolIds: string[], alert: Alert) {
  const follows = await prisma.follow.findMany({ where: { schoolId: { in: schoolIds } }, select: { userId: true } });
  const userIds = [...new Set(follows.map((f) => f.userId))];
  if (!userIds.length) return 0;
  await prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, ...alert })) });
  if (vapid()) {
    const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
    const payload = JSON.stringify(alert);
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
      }
    }));
  }
  await sendTexts(prisma, userIds, alert);
  return userIds.length;
}

/** Text-message alerts through Twilio, for followers who turned them on (needs TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN and TWILIO_FROM in the environment; otherwise nothing is sent). */
async function sendTexts(prisma: PrismaClient, userIds: string[], alert: Alert) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) return;
  const users = await prisma.user.findMany({ where: { id: { in: userIds }, smsAlerts: true, phone: { not: null } }, select: { phone: true } });
  const site = process.env.SITE_URL || 'https://prepiq-beta.vercel.app';
  const text = `PrepIQ: ${alert.title}${alert.body ? ` — ${alert.body}` : ''} ${site}${alert.url}\nReply STOP to opt out.`.slice(0, 320);
  const auth = 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64');
  await Promise.all(users.map((u) => fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: u.phone!, From: from, Body: text }),
  }).catch(() => {})));
}

type GameLite = { id: string; status: string; homeScore: number | null; awayScore: number | null; date: Date; round: string | null;
  home: { id: string; name: string }; away: { id: string; name: string } };

export function finalAlert(g: GameLite): Alert {
  return { title: `Final: ${g.away.name} ${g.awayScore}, ${g.home.name} ${g.homeScore}`, body: g.round ?? 'Final score', url: `/games/${g.id}` };
}

export function scheduledAlert(g: GameLite): Alert {
  const when = g.date.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  return { title: `Game added: ${g.away.name} at ${g.home.name}`, body: `${g.round ?? 'Game'} · ${when}`, url: `/games/${g.id}` };
}
