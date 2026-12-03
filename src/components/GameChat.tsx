'use client';
import { useEffect, useRef, useState } from 'react';

type Msg = { id: string; body: string; at: string; who: string; role: string };

/** Game-day chat: refreshes every 8 seconds; signed-in fans can post; admins can hide messages. */
export function GameChat({ gameId, signedIn, admin }: { gameId: string; signedIn: boolean; admin: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const load = async () => { try { const r = await fetch(`/api/games/${gameId}/chat`, { cache: 'no-store' }); if (r.ok) setMsgs(await r.json()); } catch {} };
  useEffect(() => { load(); const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 8000); return () => clearInterval(t); }, [gameId]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [msgs.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    const r = await fetch(`/api/games/${gameId}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: text }) });
    if (r.ok) { setText(''); load(); } else setErr((await r.json().catch(() => ({}))).error ?? 'Could not send');
  };
  const [reported, setReported] = useState<string[]>([]);
  const report = async (id: string) => { await fetch(`/api/games/${gameId}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report: id }) }); setReported((r) => [...r, id]); };
  const hide = async (id: string) => { await fetch(`/api/games/${gameId}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hide: id }) }); load(); };
  return (
    <div className="card"><h2>💬 Game chat</h2>
      <div ref={box} style={{ maxHeight: 320, overflowY: 'auto', display: 'grid', gap: 6, marginBottom: 10 }}>
        {msgs.map((m) => <div key={m.id}><b>{m.who}</b>{m.role === 'COACH' && <span className="sub"> (coach)</span>} <span className="sub">{new Date(m.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span> {admin && <button type="button" className="sub" onClick={() => hide(m.id)} style={{ border: 0, background: 'none', cursor: 'pointer' }}>hide</button>}{signedIn && !admin && (reported.includes(m.id) ? <span className="sub"> · reported</span> : <button type="button" className="sub" onClick={() => report(m.id)} style={{ border: 0, background: 'none', cursor: 'pointer' }} aria-label={`Report message from ${m.who}`}>report</button>)}<div>{m.body}</div></div>)}
        {!msgs.length && <p className="sub">No messages yet. Start the conversation.</p>}
      </div>
      {signedIn ? <form onSubmit={send} style={{ display: 'flex', gap: 8 }}><input value={text} onChange={(e) => setText(e.target.value)} maxLength={280} placeholder="Say something (be kind)" style={{ flex: 1 }} /><button className="btn" disabled={!text.trim()}>Send</button></form>
        : <p className="sub"><a href={`/login?next=/games/${gameId}`}>Sign in</a> to chat.</p>}
      {err && <p className="sub" style={{ color: '#C8102E' }}>{err}</p>}
    </div>
  );
}
