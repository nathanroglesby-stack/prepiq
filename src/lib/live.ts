/* Shared helpers for sideline (live) scoring. */
import { prisma } from '@/lib/db';

export const SCORE_KINDS = {
  TD: { points: 6, label: 'Touchdown', notify: true },
  FG: { points: 3, label: 'Field goal', notify: true },
  SAFETY: { points: 2, label: 'Safety', notify: true },
  TWO: { points: 2, label: '2-point conversion', notify: true },
  PAT: { points: 1, label: 'Extra point', notify: false },
} as const;
export type ScoreKind = keyof typeof SCORE_KINDS;

export function periodLabel(q: number | null | undefined) {
  if (!q) return '';
  return q <= 4 ? `Q${q}` : q === 5 ? 'OT' : `${q - 4}OT`;
}

/** Admins can score any game; coaches can score games involving their school. Checked against the
    database (not the session) so a role change takes effect without signing out. */
export async function canScore(userId: string | undefined, game: { homeId: string; awayId: string }) {
  if (!userId) return false;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, schoolId: true } });
  if (!u) return false;
  if (u.role === 'ADMIN') return true;
  return u.role === 'COACH' && !!u.schoolId && (u.schoolId === game.homeId || u.schoolId === game.awayId);
}
