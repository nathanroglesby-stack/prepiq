import Link from 'next/link';

/** Boys/girls switch that keeps you on the same section (scores, teams, playoffs). */
export function GenderTabs({ base, g, sub, icon }: { base: string; g: string; sub: string; icon: string }) {
  return (
    <div className="chips" style={{ marginTop: 0 }}>
      <Link className="chip" aria-current={g === 'boys'} href={`${base}/boys${sub}`}>{icon} Boys</Link>
      <Link className="chip" aria-current={g === 'girls'} href={`${base}/girls${sub}`}>{icon} Girls</Link>
    </div>
  );
}
