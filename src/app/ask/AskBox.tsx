'use client';
import { useState } from 'react';

type Msg = { role: 'q' | 'a'; text: string };

export default function AskBox() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const question = q.trim(); if (!question || busy) return;
    setMsgs((m) => [...m, { role: 'q', text: question }]); setQ(''); setBusy(true);
    try {
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) });
      const data = await res.json();
      setMsgs((m) => [...m, { role: 'a', text: data.answer ?? data.error ?? 'Something went wrong.' }]);
    } catch { setMsgs((m) => [...m, { role: 'a', text: 'Ask PrepIQ is unavailable right now.' }]); }
    setBusy(false);
  }
  return (
    <div className="card">
      <div className="chat" aria-live="polite">
        {!msgs.length && <div className="a">Ask about any team, coach, record, playoff game or ranked recruit. Try: Which Florida teams are unbeaten?</div>}
        {msgs.map((m, i) => <div key={i} className={m.role}>{m.text}</div>)}
        {busy && <div className="a">Thinking…</div>}
      </div>
      <form onSubmit={ask} style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'end' }}>
        <label style={{ flex: 1 }}>Your question<input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} /></label>
        <button className="btn" disabled={busy}>Ask</button>
      </form>
    </div>
  );
}
