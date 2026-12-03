/* PrepIQ covers football, boys and girls soccer, and boys and girls basketball. Each school's program in a
   sport is its own team row (School.sport), so team pages, follows, alerts and coach scorekeeping work per program. */
export const SPORTS = {
  football: { label: 'Football', short: 'Football', home: '/football', teams: '/teams', playoffs: '/playoffs', icon: '🏈', season: 'fall' },
  'boys-basketball': { label: 'Boys basketball', short: 'Boys hoops', home: '/basketball/boys', teams: '/basketball/boys/teams', playoffs: '/basketball/boys/playoffs', icon: '🏀', season: 'winter' },
  'girls-basketball': { label: 'Girls basketball', short: 'Girls hoops', home: '/basketball/girls', teams: '/basketball/girls/teams', playoffs: '/basketball/girls/playoffs', icon: '🏀', season: 'winter' },
  'boys-soccer': { label: 'Boys soccer', short: 'Boys soccer', home: '/soccer/boys', teams: '/soccer/boys/teams', playoffs: '/soccer/boys/playoffs', icon: '⚽', season: 'winter' },
  'girls-soccer': { label: 'Girls soccer', short: 'Girls soccer', home: '/soccer/girls', teams: '/soccer/girls/teams', playoffs: '/soccer/girls/playoffs', icon: '⚽', season: 'winter' },
} as const;
export type Sport = keyof typeof SPORTS;
/** Every sport, in menu order. */
export const SPORT_KEYS = Object.keys(SPORTS) as Sport[];
export const isSoccer = (s: string | null | undefined) => s === 'boys-soccer' || s === 'girls-soccer';
export const isBasketball = (s: string | null | undefined) => s === 'boys-basketball' || s === 'girls-basketball';
/** The family a sport belongs to, for stats, scoring buttons and period names. */
export const kindOf = (s: string | null | undefined): 'football' | 'soccer' | 'basketball' => (isSoccer(s) ? 'soccer' : isBasketball(s) ? 'basketball' : 'football');
export const sportOf = (s: string | null | undefined): Sport => (s && s in SPORTS ? (s as Sport) : 'football');
export const soccerSport = (g: string): Sport | null => (g === 'boys' ? 'boys-soccer' : g === 'girls' ? 'girls-soccer' : null);
export const basketballSport = (g: string): Sport | null => (g === 'boys' ? 'boys-basketball' : g === 'girls' ? 'girls-basketball' : null);
/** Football team pages say "football"; others say "boys soccer", "girls basketball"… */
export const sportLabel = (s: string | null | undefined) => SPORTS[sportOf(s)].label;
/** "points" for football and basketball, "goals" for soccer. */
export const scoreWord = (s: string | null | undefined) => (isSoccer(s) ? 'goals' : 'points');
