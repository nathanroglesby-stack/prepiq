export const metadata = { title: 'About our data' };

export default function About() {
  return (
    <section className="band"><div className="wrap" style={{ maxWidth: 820 }}>
      <h1>About PrepIQ&apos;s data</h1>
      <p>Scores come from coaches, stat keepers and parents, reviewed by PrepIQ staff before they post, and from licensed data partners where noted.</p>
      <p><b>Player privacy:</b> most players are minors, so names show as first initial and last name. A verified player or parent can claim a profile and choose to show a full name.</p>
      <p><b>Recruiting ratings</b> belong to ESPN, Rivals/On3 and 247Sports and are shown under license or with attribution.</p>
      <p>Spot a mistake? Coaches can <a href="/submit">submit a correction</a>.</p>
    </div></section>
  );
}
