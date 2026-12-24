// Skeleton of a reedstrider at size 1, standing on the ground at 0,0,0 and facing -Z. Shape and pose both start from here.
import { lerp, plus, unit, type Point } from './sculpt.ts';

export const NECK = 12;
export const NECK_LENGTH = 1.52;
const BASE: Point = [0, 2.03, -0.5], UP = unit([0, 0.76, -0.65]);

export interface Leg { hip: Point; foot: Point; /** Lengths of thigh, shin and the long bone of the foot. */ thigh: number; shin: number; shank: number; /** Way the middle joint bends, and lean of the shank while standing, in radians. */ bend: 1 | -1; lean: number; side: 1 | -1 }
const leg = (side: 1 | -1, fore: boolean): Leg => fore
  ? { hip: [side * 0.125, 1.8, -0.3], foot: [side * 0.15, 0, -0.35], thigh: 0.46, shin: 0.78, shank: 0.69, bend: 1, lean: -0.02, side }
  : { hip: [side * 0.135, 1.8, 0.33], foot: [side * 0.17, 0, 0.3], thigh: 0.52, shin: 0.84, shank: 0.66, bend: -1, lean: 0.4, side };
/** Fore left, fore right, hind left, hind right. */
export const LEGS: Leg[] = [leg(-1, true), leg(1, true), leg(-1, false), leg(1, false)];

/** Where the middle joint of a leg lies when its ends are fixed. */
export const middle = (hip: Point, ankle: Point, a: number, b: number, pole: Point): Point => {
  const to = plus(ankle, hip, -1), far = Math.min(Math.hypot(...to), (a + b) * 0.999), way = unit(to), along = pole[0] * way[0] + pole[1] * way[1] + pole[2] * way[2], out = unit(plus(pole, way, -along));
  const c = (a * a + far * far - b * b) / (2 * a * far), s = Math.sqrt(Math.max(0, 1 - c * c));
  return plus(plus(hip, way, c * a), out, s * a);
};
export const poleOf = (l: Leg): Point => [l.side * 0.1, 0, l.bend];

const names = ['hips', 'chest', ...Array.from({ length: NECK }, (_, i) => `neck${i}`), 'head', 'throat', 'crest', 'tail0', 'tail1', ...['foreL', 'foreR', 'hindL', 'hindR'].flatMap((n) => [0, 1, 2, 3].map((i) => n + i))];
export const joint = (name: string): number => names.indexOf(name);
export const JOINT_COUNT = names.length;
/** Rows per animal: three per joint, then its face (voice, lids, shade, size) and what its plumes feel of the wind. */
export const ROWS = JOINT_COUNT * 3 + 1;

const HEAD = plus(BASE, UP, NECK_LENGTH);
/** Places on the head, from its joint. */
export const EYE: Point = [0.052, 0.024, -0.075], EYE_RADIUS = 0.027, BILL: Point = [0, -0.105, -0.44];

export const JOINTS: Point[] = names.map((n): Point => {
  if (n === 'hips') return [0, 1.88, 0.26];
  if (n === 'chest') return [0, 1.9, -0.18];
  if (n.startsWith('neck')) return plus(BASE, UP, (NECK_LENGTH * Number(n.slice(4))) / NECK);
  if (n === 'head') return HEAD;
  if (n === 'throat') return plus(HEAD, [0, -0.045, -0.02]);
  if (n === 'crest') return plus(HEAD, [0, 0.05, 0.03]);
  if (n === 'tail0') return [0, 1.9, 0.6];
  if (n === 'tail1') return [0, 1.8, 0.92];
  const l = LEGS[Math.floor((names.indexOf(n) - names.indexOf('foreL0')) / 4)], ankle = plus(l.foot, [0, Math.cos(l.lean), Math.sin(l.lean)], l.shank);
  return [l.hip, middle(l.hip, ankle, l.thigh, l.shin, poleOf(l)), ankle, l.foot][Number(n.slice(-1))];
});

/** A point on the resting line of the neck, 0 at the chest and 1 at the head. */
export const onNeck = (t: number): Point => [0, lerp(BASE[1], HEAD[1], t), lerp(BASE[2], HEAD[2], t)];
