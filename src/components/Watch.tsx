/* "Watch" link for a game. Uses the game's own stream link when we have one (NFHS Network event page);
   otherwise links to an NFHS Network search for the home school, where the stream appears once it is scheduled. */
export function nfhsSearch(name: string) {
  return `https://www.nfhsnetwork.com/search?query=${encodeURIComponent(name)}`;
}

export function Watch({ streamUrl, homeName, status, small }: { streamUrl: string | null; homeName: string; status: string; small?: boolean }) {
  const final = status === 'FINAL';
  const href = streamUrl ?? nfhsSearch(homeName);
  const label = streamUrl ? (final ? 'Watch replay' : 'Watch live') : 'Find stream';
  return (
    <a className={`watch${streamUrl ? '' : ' alt'}${small ? ' sm' : ''}`} href={href} target="_blank" rel="noopener noreferrer"
       title={streamUrl ? 'Watch on NFHS Network (subscription required)' : `Search NFHS Network for ${homeName}`}>
      ▶ {label}
    </a>
  );
}
