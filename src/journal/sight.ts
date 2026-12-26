// Finds out what a picture shows. No graphics in here: tools/test-journal.ts runs it without a browser.
import { CONFIG } from '../config.ts';

const J = CONFIG.journal;
export interface Point { x: number; y: number; z: number }

/** Something in the world that a page is about. */
export interface Subject {
  page: string;
  /** Its middle, and half of its size in metres. */
  at: Point;
  r: number;
  /** So much of the picture's height it has to fill, at least. */
  least: number;
  /** How much rather a picture is about this than about something else. */
  weight?: number;
}
/** Something in the sky: a direction, and half of its size in radians. */
export interface Aloft { page: string; towards: Point; r: number; least: number; weight?: number; /** It stands in front of whatever is further away than this. Most things in the sky are behind everything. */ before?: number }
/** Something that is all around. */
export interface Around { page: string; weight: number }

export interface Scenery { subjects: readonly Subject[]; aloft: readonly Aloft[]; around: readonly Around[] }

/** Where the camera is and what it covers. The three directions are at right angles to each other. */
export interface View { eye: Point; right: Point; up: Point; ahead: Point; /** Half of the height and of the width of the picture, one metre away. */ high: number; wide: number }

/** Metres to the first solid thing, or null. */
export type Cast = (from: Point, towards: Point, reach: number) => number | null;

export interface Sight { page: string; score: number }
export interface Seen { /** The best first. */ found: Sight[]; /** Right in the middle, but too small to be the subject of a picture. */ small: string | null }

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Where a direction meets the picture, from -1 to 1 both ways, and what a size at that distance is worth. Null: behind the camera. */
const project = (v: View, to: Point): { x: number; y: number; deep: number } | null => {
  const deep = dot(to, v.ahead);
  return deep < 0.12 ? null : { x: dot(to, v.right) / (deep * v.wide), y: dot(to, v.up) / (deep * v.high), deep };
};

export const see = (v: View, { subjects, aloft, around }: Scenery, cast: Cast): Seen => {
  const wide = v.wide / v.high, closest = new Map<string, { score: number; clear: () => boolean }[]>(), hints: { page: string; off: number; clear: () => boolean }[] = [];
  /** `share`: how much of the picture's height it fills. */
  const offer = (page: string, x: number, y: number, share: number, least: number, weight: number, clear: () => boolean) => {
    // How far its nearest edge is from the middle. Something large may well reach out of the picture.
    const off = Math.max(0, Math.hypot(x * wide, y) - share * 0.5);
    if (Math.abs(x) > 1 + Math.max(0, share - 0.7) || Math.abs(y) > 1 + Math.max(0, share - 0.7) || off > J.edge) return;
    if (share < least) { if (share > least * J.hint && off < 0.35) hints.push({ page, off, clear }); return; }
    const score = weight * (1 - 0.6 * off) * (0.4 + 0.6 * Math.min(1, share / 0.5)), all = closest.get(page) ?? [];
    all.push({ score, clear });
    closest.set(page, all);
  };
  for (const s of subjects) {
    const to = { x: s.at.x - v.eye.x, y: s.at.y - v.eye.y, z: s.at.z - v.eye.z }, p = project(v, to);
    if (!p) continue;
    const d = Math.hypot(to.x, to.y, to.z);
    offer(s.page, p.x, p.y, s.r / (Math.max(p.deep, s.r * 0.4) * v.high), s.least, s.weight ?? 1, () => {
      const hit = cast(v.eye, { x: to.x / d, y: to.y / d, z: to.z / d }, d);
      return hit === null || hit > d - s.r - J.slack;
    });
  }
  for (const s of aloft) {
    const p = project(v, s.towards);
    if (p) offer(s.page, p.x, p.y, Math.tan(Math.min(1.2, s.r)) / v.high, s.least, s.weight ?? 1, () => cast(v.eye, s.towards, s.before ?? J.far) === null);
  }
  const found: Sight[] = around.map(({ page, weight }) => ({ page, score: weight }));
  for (const [page, all] of closest) {
    // Looking for walls in between costs the most, so only the best few are asked.
    const best = all.sort((a, b) => b.score - a.score).slice(0, J.tries).find((s) => s.clear());
    if (!best) continue;
    const other = found.find((f) => f.page === page);
    if (other) other.score = Math.max(other.score, best.score); else found.push({ page, score: best.score });
  }
  const small = hints.sort((a, b) => a.off - b.off).slice(0, J.tries).find((h) => !found.some((f) => f.page === h.page) && h.clear());
  return { found: found.sort((a, b) => b.score - a.score), small: small?.page ?? null };
};

/** What the picture is about: rather something new. `kept`: whether a page has its picture already. */
export const choose = (found: readonly Sight[], kept: (page: string) => boolean): Sight | null => {
  let best: Sight | null = null, most = 0;
  for (const s of found) { const v = s.score * (kept(s.page) ? 1 : J.fresh); if (v > most) { most = v; best = s; } }
  return best;
};
