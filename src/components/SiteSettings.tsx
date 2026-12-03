'use client';
/* Display settings (dark mode, larger text), remembered on this device, plus the offline helper:
   registers the service worker that keeps copies of recently viewed team and game pages. */
import { useEffect, useState } from 'react';

type Theme = 'auto' | 'light' | 'dark';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

/** Runs before the page paints (inlined in <head>) so there's no flash of the wrong theme. */
export const settingsScript = `try{var t=localStorage.getItem('prepiq-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;if(localStorage.getItem('prepiq-text')==='lg')document.documentElement.dataset.text='lg'}catch(e){}`;

export function SiteSettings() {
  const [theme, setTheme] = useState<Theme>('auto');
  const [big, setBig] = useState(false);
  useEffect(() => {
    const t = get('prepiq-theme'); setTheme(t === 'light' || t === 'dark' ? t : 'auto'); setBig(get('prepiq-text') === 'lg');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  const pickTheme = (t: Theme) => { setTheme(t); set('prepiq-theme', t); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; };
  const toggleText = () => { const n = !big; setBig(n); set('prepiq-text', n ? 'lg' : 'normal'); if (n) document.documentElement.dataset.text = 'lg'; else delete document.documentElement.dataset.text; };
  const btn = (on: boolean) => ({ background: on ? '#fff' : 'transparent', color: on ? '#08482A' : '#CFE2D5', border: '1px solid #ffffff44', borderRadius: 999, padding: '6px 12px', font: 'inherit', fontWeight: 700, cursor: 'pointer', minHeight: 36 });
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label="Display settings">
      <span>Display:</span>
      {(['auto', 'light', 'dark'] as Theme[]).map((t) => <button key={t} type="button" aria-pressed={theme === t} onClick={() => pickTheme(t)} style={btn(theme === t)}>{t === 'auto' ? 'Match device' : t === 'light' ? '☀️ Light' : '🌙 Dark'}</button>)}
      <button type="button" aria-pressed={big} onClick={toggleText} style={btn(big)}>A+ Larger text</button>
    </div>
  );
}

/** On "My teams": saves the followed teams' pages (and their next games) for offline viewing. */
export function OfflineSave({ urls }: { urls: string[] }) {
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'none'>('idle');
  useEffect(() => {
    if (!('caches' in window) || !urls.length) { setState('none'); return; }
    setState('saving');
    caches.open('prepiq-pages').then((c) => Promise.allSettled(urls.map((u) => c.add(new Request(u, { credentials: 'same-origin' }))))).then(() => setState('done')).catch(() => setState('none'));
  }, [urls.join('|')]);
  if (state === 'none' || state === 'idle') return null;
  return <p className="sub">{state === 'saving' ? 'Saving your teams for offline…' : '✓ Your teams’ pages and schedules are saved on this device, so they open even without a signal at the stadium.'}</p>;
}
