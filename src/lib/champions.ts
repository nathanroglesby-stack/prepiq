/* Florida high school football state champions, 2015-2025 (data/champions.json). */
import data from '../../data/champions.json';

export type Title = { year: number; cls: string; winner: string; loser: string; score: string };
export const CHAMPIONS_SOURCE: string = (data as any).source;
export const FOOTBALL_TITLES: Title[] = ((data as any).football as [number, string, string, string, string][]).map(([year, cls, winner, loser, score]) => ({ year, cls, winner, loser, score }));
const norm = (s: string) => s.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Titles won by a school with this exact name. */
export const titlesFor = (name: string) => FOOTBALL_TITLES.filter((t) => norm(t.winner) === norm(name));
export const appearancesFor = (name: string) => FOOTBALL_TITLES.filter((t) => norm(t.winner) === norm(name) || norm(t.loser) === norm(name));
