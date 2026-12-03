import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { sportLabel } from '@/lib/sport';

export const metadata = { title: 'Media day kit' };

export default async function MediaKit({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const s = await prisma.school.findUnique({ where: { slug } });
  if (!s) notFound();
  const items = [
    ['Schedule poster', `/teams/${slug}/media/schedule`, `${slug}-schedule.png`],
    ['Roster graphic', `/teams/${slug}/media/roster`, `${slug}-roster.png`],
  ];
  return (
    <section className="band"><div className="wrap">
      <p className="sub" style={{ margin: 0 }}><Link href={`/teams/${slug}`}>← {s.name} {sportLabel(s.sport).toLowerCase()}</Link></p>
      <h1>Media day kit</h1>
      <p className="note">Ready-to-post graphics sized 1080×1350 for Instagram and Facebook. They update automatically as scores and rosters change, so download a fresh copy before posting. Player names follow PrepIQ&apos;s privacy rule (first initial unless the family has claimed the profile).</p>
      <div className="grid2">{items.map(([label, src, file]) => <div className="card" key={src}><h2>{label}</h2>
        <img src={src} alt={`${s.name} ${label.toLowerCase()}`} style={{ width: '100%', borderRadius: 10, border: '1px solid var(--line)' }} loading="lazy" />
        <p><a className="btn" href={src} download={file}>Download</a></p></div>)}</div>
    </div></section>
  );
}
