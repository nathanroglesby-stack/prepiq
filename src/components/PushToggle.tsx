'use client';
import { useEffect, useState } from 'react';

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
function b64(s: string) { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))); }

/* Turns phone/desktop push notifications on or off for this browser. */
export default function PushToggle() {
  const [state, setState] = useState<'loading' | 'unsupported' | 'off' | 'on' | 'blocked' | 'nokey'>('loading');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      if (!KEY) return setState('nokey');
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('blocked');
      const reg = await navigator.serviceWorker.register('/sw.js');
      setState((await reg.pushManager.getSubscription()) ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, []);
  async function turnOn() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'blocked' : 'off'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(KEY) });
      const res = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
      setState(res.ok ? 'on' : 'off');
    } finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
      setState('off');
    } finally { setBusy(false); }
  }
  const msg: Record<string, string> = {
    loading: 'Checking…', unsupported: 'This browser can’t receive push notifications. On iPhone, add PrepIQ to your Home Screen first (Share → Add to Home Screen), then open it from there.',
    blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.', nokey: 'Push notifications aren’t set up on this site yet.',
    on: 'Push notifications are on for this device.', off: 'Get an alert on this device when a team you follow has a new game or a final score.',
  };
  return (
    <div className="card"><h2>Phone &amp; desktop alerts</h2><p className="sub">{msg[state]}</p>
      {state === 'off' && <button className="btn" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on push notifications'}</button>}
      {state === 'on' && <button className="btn ghost" onClick={turnOff} disabled={busy}>{busy ? 'Turning off…' : 'Turn off on this device'}</button>}
    </div>
  );
}
