import Link from 'next/link';
import { prisma } from '@/lib/db';

export const metadata = { title: 'Your county' };

export default async function Counties() {
  const rows = await prisma.school.groupBy({ by: ['county'], where: { state: 'FL', county: { not: null } }, _count: { _all: true }, orderBy: { county: 'asc' } });
  return (
    <section className="band"><div className="wrap">
      <h1>Pick your county</h1>
      <p className="sub">Every sport&apos;s scores, schedules and teams for one county.</p>
      <div className="chips">{rows.map((r) => <Link key={r.county} className="chip" href={`/county/${encodeURIComponent(r.county!)}`}>{r.county} <span className="sub">({r._count._all})</span></Link>)}</div>
    </div></section>
  );
}
