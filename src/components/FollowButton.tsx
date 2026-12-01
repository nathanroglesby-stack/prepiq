import { toggleFollow } from '@/app/follow/actions';

export function FollowButton({ schoolId, following, back, count }: { schoolId: string; following: boolean; back: string; count: number }) {
  return (
    <form action={toggleFollow} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <input type="hidden" name="schoolId" value={schoolId} /><input type="hidden" name="back" value={back} />
      <button className={following ? 'btn ghost' : 'btn'} aria-pressed={following}>{following ? '★ Following' : '☆ Follow'}</button>
      <span style={{ fontSize: 14, opacity: 0.85 }}>{count} {count === 1 ? 'follower' : 'followers'}</span>
    </form>
  );
}
