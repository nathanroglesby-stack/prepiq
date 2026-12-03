/* PrepIQ service worker: push notifications, plus offline copies of team, game and "My teams" pages.
   Pages are fetched from the network first; the saved copy is used only when there's no connection. */
const PAGES = 'prepiq-pages';
const OFFLINE_OK = /^\/($|teams\/|games\/|following$|football$|soccer\/|gameday$|schools\/)/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !OFFLINE_OK.test(url.pathname)) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(url.pathname, copy)).catch(() => {}); trim(); }
      return res;
    } catch (e) {
      const hit = (await caches.match(url.pathname)) || (await caches.match(req));
      return hit || new Response('<!doctype html><meta name=viewport content="width=device-width"><title>Offline</title><body style="font-family:sans-serif;padding:24px"><h1>You’re offline</h1><p>This page wasn’t saved on your device. Teams you follow are saved when you open <b>My teams</b> with a connection.</p><p><a href="/following">My teams</a></p>', { headers: { 'Content-Type': 'text/html' } });
    }
  })());
});

/** Keep the offline cache to the 80 most recent pages. */
async function trim() {
  const c = await caches.open(PAGES); const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - 80))) await c.delete(k);
}

self.addEventListener('push', (event) => {
  let data = { title: 'PrepIQ', body: '', url: '/' };
  try { data = { ...data, ...event.data.json() }; } catch (e) {}
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, data: { url: data.url }, icon: '/icon.png', badge: '/icon.png' }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
