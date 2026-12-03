/* Shared helpers for sideline (live) scoring. */
import { prisma } from '@/lib/db';
import { isBasketball, isSoccer } from '@/lib/sport';

export const SCORE_KINDS = {
  TD: { points: 6, label: 'Touchdown', notify: true },
  FG: { points: 3, label: 'Field goal', notify: true },
  SAFETY: { points: 2, label: 'Safety', notify: true },
  TWO: { points: 2, label: '2-point conversion', notify: true },
  PAT: { points: 1, label: 'Extra point', notify: false },
} as const;
export const SOCCER_KINDS = {
  GOAL: { points: 1, label: 'Goal', notify: true },
  PK: { points: 1, label: 'Penalty kick goal', notify: true },
  OG: { points: 1, label: 'Own goal (credited)', notify: true },
} as const;
/** Basketball: every basket is a button, but only period changes and the final send alerts (too many baskets). */
export const BASKETBALL_KINDS = {
  FG2: { points: 2, label: '2-pointer', notify: false },
  FG3: { points: 3, label: '3-pointer', notify: false },
  FT: { points: 1, label: 'Free throw', notify: false },
} as const;
export type ScoreKind = keyof typeof SCORE_KINDS | keyof typeof SOCCER_KINDS | keyof typeof BASKETBALL_KINDS;
export const kindsFor = (sport: string) => (isSoccer(sport) ? SOCCER_KINDS : isBasketball(sport) ? BASKETBALL_KINDS : SCORE_KINDS) as Record<string, { points: number; label: string; notify: boolean }>;

/** Football: Q1–Q4 then OT. Soccer: 1st half, 2nd half, OT1, OT2, then penalty kicks. */
export function periodLabel(q: number | null | undefined, sport = 'football') {
  if (!q) return '';
  if (isSoccer(sport)) return q === 1 ? '1st half' : q === 2 ? '2nd half' : q === 3 ? 'OT1' : q === 4 ? 'OT2' : 'PKs';
  return q <= 4 ? `Q${q}` : q === 5 ? 'OT' : `${q - 4}OT`;
}
/** Number of regulation periods; anything above it is overtime. */
export const regPeriods = (sport: string) => (isSoccer(sport) ? 2 : 4);
export const startLabel = (sport: string) => (isSoccer(sport) ? 'Kickoff' : 'Kickoff');
export function nextPeriodLabel(q: number, sport: string) {
  if (isSoccer(sport)) return q === 1 ? 'Halftime' : q === 2 ? 'Go to overtime' : q === 3 ? 'Second OT' : q === 4 ? 'Penalty kicks' : 'Next';
  return q === 1 ? 'End Q1' : q === 2 ? 'Halftime' : q === 3 ? 'End Q3' : q === 4 ? 'Go to overtime' : 'Next OT period';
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
