// How the young grazer grows up: with every visit of a friend, with everything it has shown them, and then with every morning.
// How the little one grows after it. And the flowers in their moss.
import { CONFIG } from '../config.ts';
import { clamp, smooth } from './grazer.ts';

const Y = CONFIG.wildlife.grazers.young, { grow: G, older: O, adult: A, little: L, flowers: F } = Y;

/** Room for so many flowers on one of them. */
export const WORN = F.most;

/** A seed that a friend has put into the moss on its back. */
export interface Worn { /** Kind of the seed. */ kind: string; /** '#rrggbb' */ colour: string; /** Seconds since then. */ age: number }

/** How far its childhood has come, 0..1. `visits`: days on which its friend has come back. `shown`: how many hidden places it has shown them. */
export const maturity = (visits: number, shown: number): number => clamp(visits * G.visit + shown * G.find, 0, 1);
/** Where it stands in its life: 0 a small child, 1 as large as a child gets, 2 grown up. `dawns`: mornings since it has had a friend. */
export const ageOf = (visits: number, shown: number, dawns: number): number => clamp(maturity(visits, shown) + dawns * O.dawn, 0, 2);
/** From here on it belongs to the grown ones. */
export const GROWN = 1.95;
export type Stage = 'child' | 'half' | 'grown';
export const stageOf = (age: number): Stage => (age >= GROWN ? 'grown' : age > 1.25 ? 'half' : 'child');

/** What a body is like: its size, how large the head is for that, how much moss grows on it, and how wide the trunk is. */
export interface Build { size: number; head: number; moss: number; slim: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t, three = ([a, b, c]: readonly number[], t: number) => (t < 1 ? mix(a, b, t) : mix(b, c, t - 1));
export const buildOf = (age: number): Build => ({ size: three([Y.size, G.size, O.size], age), head: three([Y.head, G.head, O.head], age), moss: mix(Y.moss[0], Y.moss[1], Math.min(1, age)), slim: three(O.slim, age) });
/** The same for the little one. `dawns`: mornings since it was born. */
export const littleBuild = (dawns: number): Build => {
  const [first, last] = L.dawns, t = dawns < first ? dawns / first : 1 + Math.min(1, (dawns - first) / (last - first));
  return { size: three(L.size, t), head: three(L.head, t), moss: three(L.moss, t), slim: 1 };
};

/** How it lives at this age: how far it strays, how far away the places are that it shows, how far ahead it goes, and how much rarer its games are. */
export const habitsOf = (age: number): { stray: number; within: number; ahead: number; plays: number } => {
  const t = clamp(age - 1, 0, 1);
  return { stray: mix(Y.stray, A.stray, t), within: mix(Y.showWithin, A.within, t), ahead: mix(Y.ahead, A.ahead, t), plays: mix(1, A.plays, t) };
};

/** Whether someone has been away for long enough that it counts as another visit. */
export const isVisit = (away: number): boolean => away >= G.apart * 3600;

/** What is kept of growing up: the mornings that the young one has seen since it has a friend, the great bud, and the mornings of the little one. */
export interface KeptChildhood { dawns: number; bud: { days: number; place: number; seen: boolean } | null; little: number | null }

/** Reads it again, and leaves out whatever makes no sense. `visit`: somebody comes back after a while. At least one morning has passed since then, but the bud waits for them. */
export const recallChildhood = (kept: unknown, visit: boolean): KeptChildhood => {
  const { dawns, bud, little } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<keyof KeptChildhood, unknown>>, B = CONFIG.bud, more = visit ? 1 : 0;
  const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, 1e5) + more : null), { days, place, seen } = (typeof bud === 'object' && bud !== null ? bud : {}) as Record<string, unknown>, young = count(little);
  return {
    dawns: count(dawns) ?? 0, little: young,
    bud: young === null && typeof days === 'number' && days >= 0 && Number.isInteger(place) && B.places[place as number] ? { days: Math.min(days + more, Math.max(Math.min(days, 1e3), B.days)), place: place as number, seen: seen === true } : null,
  };
};

/** How far a flower has come, 0..1: a bud within moments, then it opens slowly. */
export const opened = (age: number): number => 0.3 * smooth(0, 2.5, age) + 0.7 * smooth(2.5, F.minutes * 60, age);

/** Reads what was kept on an earlier visit, `away` seconds ago. Leaves out whatever makes no sense. */
export const recallWorn = (kept: unknown, away: number, known: (kind: string) => boolean): Worn[] => (Array.isArray(kept) ? kept : []).flatMap((w: Partial<Worn> | null) => {
  const { kind, colour, age } = w ?? {};
  return typeof kind === 'string' && known(kind) && typeof colour === 'string' && /^#[0-9a-f]{6}$/.test(colour) && Number.isFinite(age) && age! >= 0 ? [{ kind, colour, age: Math.min(1e6, age! + away) }] : [];
}).slice(0, F.most);
