'use client';
import { useState } from 'react';

/** Share a game: the phone's share sheet when available, otherwise copy the link. The link previews with a score card image. */
export function ShareButton({ title, path, imagePath }: { title: string; path: string; imagePath?: string }) {
  const [msg, setMsg] = useState('');
  const share = async () => {
    const url = location.origin + path;
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url); setMsg('Link copied');
    } catch { setMsg(''); }
  };
  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
      <button type="button" className="btn ghost" onClick={share} style={{ background: '#fff' }}>📤 Share</button>
      {imagePath && <a className="btn ghost" href={imagePath} download="prepiq-score.png" style={{ background: '#fff' }}>🖼 Score image</a>}
      {msg && <span className="sub" style={{ color: '#fff' }}>{msg}</span>}
    </span>
  );
}
