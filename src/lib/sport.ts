/* PrepIQ covers football plus boys and girls soccer. Each school's program in a sport is its own
   team row (School.sport), so team pages, follows, alerts and coach scorekeeping work per program. */
export const SPORTS = {
  football: { label: 'Football', short: 'Football', home: '/football', teams: '/teams', icon: '🏈' },
  'boys-soccer': { label: 'Boys soccer', short: 'Boys soccer', home: '/soccer/boys', teams: '/soccer/boys/teams', icon: '⚽' },
  'girls-soccer': { label: 'Girls soccer', short: 'Girls soccer', home: '/soccer/girls', teams: '/soccer/girls/teams', icon: '⚽' },
} as const;
export type Sport = keyof typeof SPORTS;
export const isSoccer = (s: string | null | undefined) => s === 'boys-soccer' || s === 'girls-soccer';
export const sportOf = (s: string | null | undefined): Sport => (s && s in SPORTS ? (s as Sport) : 'football');
export const soccerSport = (g: string): Sport | null => (g === 'boys' ? 'boys-soccer' : g === 'girls' ? 'girls-soccer' : null);
/** Football team pages say "football"; soccer pages say "boys soccer"/"girls soccer". */
export const sportLabel = (s: string | null | undefined) => SPORTS[sportOf(s)].label;
