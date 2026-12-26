// How the young grazer grows up: with every visit of a friend and with everything it has shown them. And the flowers in its moss.
import { CONFIG } from '../config.ts';
import { clamp, smooth } from './grazer.ts';

const { grow: G, flowers: F } = CONFIG.wildlife.grazers.young;

/** Room for so many flowers on one of them. */
export const WORN = F.most;

/** A seed that a friend has put into the moss on its back. */
export interface Worn { /** Kind of the seed. */ kind: string; /** '#rrggbb' */ colour: string; /** Seconds since then. */ age: number }

/** How far it has grown up, 0..1. `visits`: days on which its friend has come back. `shown`: how many hidden places it has shown them. */
export const maturity = (visits: number, shown: number): number => clamp(visits * G.visit + shown * G.find, 0, 1);

/** Whether someone has been away for long enough that it counts as another visit. */
export const isVisit = (away: number): boolean => away >= G.apart * 3600;

/** How far a flower has come, 0..1: a bud within moments, then it opens slowly. */
export const opened = (age: number): number => 0.3 * smooth(0, 2.5, age) + 0.7 * smooth(2.5, F.minutes * 60, age);

/** Reads what was kept on an earlier visit, `away` seconds ago. Leaves out whatever makes no sense. */
export const recallWorn = (kept: unknown, away: number, known: (kind: string) => boolean): Worn[] => (Array.isArray(kept) ? kept : []).flatMap((w: Partial<Worn> | null) => {
  const { kind, colour, age } = w ?? {};
  return typeof kind === 'string' && known(kind) && typeof colour === 'string' && /^#[0-9a-f]{6}$/.test(colour) && Number.isFinite(age) && age! >= 0 ? [{ kind, colour, age: Math.min(1e6, age! + away) }] : [];
}).slice(0, F.most);
