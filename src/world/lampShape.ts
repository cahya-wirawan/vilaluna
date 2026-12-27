// The lamp flowers of those who lived here before: a stalk that bends over at its top, and a flower like a bell that hangs from it and
// glows at night. The small ones on the ledge, the old ones in the canyon and the one to carry all grow here. No browser code, so
// tests can use it.
import { CONFIG } from '../config.ts';

export type V3 = [number, number, number];
type Place = { x: number; y: number; z: number };

/** Surfaces that are put together from rows of points. `sign` and `sky` are for the materials. */
export class Skin {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly sign: number[] = [];
  readonly sky: number[] = [];
  readonly index: number[] = [];

  grid(rows: number, sides: number, point: (r: number, k: number) => { at: V3; sign: number[]; sky: number }): void {
    const { position, normal, sign, sky, index } = this;
    const base = position.length / 3, at: V3[] = [];
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= sides; k++) { const p = point(r, k % sides); at.push(p.at); position.push(...p.at); sign.push(...p.sign); sky.push(p.sky); }
    // Whichever way round it was put together: its outside looks out.
    const inside = at.reduce((m, p) => [m[0] + p[0] / at.length, m[1] + p[1] / at.length, m[2] + p[2] / at.length], [0, 0, 0]);
    let volume = 0;
    // Smooth normals across the seam too.
    const sum = at.map((): V3 => [0, 0, 0]), id = (r: number, k: number) => r * (sides + 1) + (k % sides), key = (v: V3) => v.map((c) => c.toFixed(4)).join(), same = new Map<string, number>();
    for (let r = 1; r <= rows; r++) for (let k = 1; k <= sides; k++) for (const [a, b, c] of [[id(r - 1, k - 1), id(r - 1, k), id(r, k - 1)], [id(r - 1, k), id(r, k), id(r, k - 1)]]) {
      const [p, q, s] = [at[a], at[b], at[c]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [s[0] - p[0], s[1] - p[1], s[2] - p[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      volume += n.reduce((v, c, d) => v + c * (p[d] - inside[d]), 0);
      if (Math.hypot(...n) < 1e-9) continue;
      for (const i of [a, b, c]) for (let d = 0; d < 3; d++) sum[i][d] += n[d];
    }
    // All corners at the same place share one normal, also where a row is a single point.
    at.forEach((p, i) => { const first = same.get(key(p)); if (first === undefined) same.set(key(p), i); else if (first !== i) for (let d = 0; d < 3; d++) { sum[first][d] += sum[i][d]; } });
    const out = volume < 0 ? -1 : 1;
    at.forEach((p) => { const n = sum[same.get(key(p))!], l = (Math.hypot(...n) || 1) * out; normal.push(n[0] / l, n[1] / l, n[2] / l); });
    for (let r = 1; r <= rows; r++) for (let k = 1; k <= sides; k++) { const e = base + r * (sides + 1) + k, f = e - sides - 1; index.push(...(out > 0 ? [f - 1, f, e - 1, f, e, e - 1] : [f - 1, e - 1, f, f, e - 1, e])); }
  }
}

/**
 * `high`: from the ground to the top. `lean`: which way it bends over, in radians. `bow`: how far. `bell`, `thick`: larger or
 * smaller than those on the ledge. `wild`: how much its stalk wavers on its way up, 1 for one that nobody has looked after.
 */
export interface LampForm extends Place { high: number; lean: number; bow?: number; bell?: number; thick?: number; wild?: number }

const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A number from 0 to 1 that belongs to this flower, a different one for every `n`. No two of them grow alike. */
const own = (l: LampForm, n: number): number => { const v = Math.sin(l.lean * 127.1 + l.high * 74.7 + n * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Its joints, as shares of the way up. Leaves grow there, and the stalk goes on in a slightly different direction. */
const joints = (l: LampForm): number[] => [0.17, 0.35, 0.51].map((t, i) => t + (own(l, i) - 0.5) * 0.07);

const STEPS = 72, grown = new Map<string, V3[]>();
/**
 * The middle of a stalk, from its foot to where the bell hangs, as it has grown: out of the ground at an angle, then up toward the
 * light, a little to and fro from joint to joint, and at its end bent over by the weight of the flower.
 */
const growth = (l: LampForm): V3[] => {
  const { high, bow = 0.4, wild = 1 } = l, key = [high, l.lean, bow, wild].join();
  let way = grown.get(key);
  if (way) return way;
  const at = joints(l), arch = 1 - (1.75 * bow * (0.82 + 0.4 * own(l, 16))) / (high * 1.18), hangs = 2.5 + 0.42 * own(l, 17), first = -(0.34 + 0.2 * own(l, 4)) * wild, later = 0.16 + 0.12 * own(l, 5), aside = (own(l, 6) - 0.5) * 0.7 * wild, zig = [0, 1, 2, 3].map((k) => (k % 2 ? 1 : -1) * (0.15 + 0.12 * own(l, 7 + k)) * wild), zag = [0, 1, 2, 3].map((k) => (own(l, 12 + k) - 0.5) * 0.62 * wild);
  way = [[0, 0, 0]];
  for (let i = 1; i <= STEPS; i++) {
    const t = (i - 0.5) / STEPS, bend = soft(arch - 0.12, 1, t), step = (list: number[]) => at.reduce((v, joint, k) => v + (list[k + 1] - list[k]) * soft(joint - 0.05, joint + 0.1, t), list[0]) * (1 - bend);
    // Angles from straight up: toward the side on which the flower hangs, and across that.
    const over = first * (1 - soft(0, 0.42, t)) + later * soft(0.15, 0.7, t) + step(zig) + (hangs - later) * bend ** 1.3, across = aside * (1 - soft(0.05, 0.6, t)) + step(zag) - aside * 0.5 * soft(0.4, 0.8, t) * (1 - bend), p = way[i - 1];
    way.push([p[0] + Math.sin(over) * Math.cos(across), p[1] + Math.cos(over) * Math.cos(across), p[2] + Math.sin(across)]);
  }
  const size = high / Math.max(...way.map((p) => p[1]));
  way = way.map(([x, y, z]): V3 => [x * size, y * size, z * size]);
  grown.set(key, way);
  return way;
};
/** The middle of the stalk, `t` from 0 at its foot to 1 where the bell hangs. */
const stalk = (l: LampForm, t: number): V3 => {
  const way = growth(l), k = Math.min(STEPS - 1e-6, Math.max(0, t * STEPS)), i = Math.floor(k), a = way[i], b = way[i + 1], f = k - i;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};
const placed = (l: LampForm, [x, y, z]: V3): V3 => { const c = Math.cos(l.lean), s = Math.sin(l.lean); return [l.x + x * c + z * s, l.y - 0.06 + y, l.z - x * s + z * c]; };

/** Places all along the stalk, for a hand that looks for it. */
export const stemOf = (l: LampForm): Place[] => Array.from({ length: 17 }, (_, i) => { const [x, y, z] = placed(l, stalk(l, i / 16)); return { x, y, z }; });
/** Where the bell hangs from the stalk. */
export const tipOf = (l: LampForm): Place => { const [x, y, z] = placed(l, stalk(l, 1)); return { x, y, z }; };
/** The middle of the bell, where its light comes from. */
export const lightOf = (l: LampForm): Place => { const t = tipOf(l); return { ...t, y: t.y - 0.2 * (l.bell ?? 1) }; };

/**
 * The bell of five petals, from its top to its hem and back up within: radius and how far down between two petals, the same in the
 * middle of a petal, and how far inside. The petals curl out at their tips.
 */
const BELL: readonly (readonly [r: number, down: number, tipR: number, tipDown: number, inner: number])[] = [
  [0, 0, 0, 0, 0], [0.05, 0.008, 0.052, 0.008, 0], [0.096, 0.04, 0.102, 0.04, 0.05], [0.124, 0.1, 0.136, 0.1, 0.14], [0.132, 0.16, 0.15, 0.175, 0.26], [0.138, 0.195, 0.176, 0.26, 0.38], [0.15, 0.215, 0.262, 0.322, 0.5],
  [0.14, 0.211, 0.244, 0.314, 0.9], [0.11, 0.15, 0.12, 0.17, 1], [0, 0.07, 0, 0.07, 1],
];
/** How far down each row is as light sees it: from the top to the hem, 0..1. */
const SHINES = [0, 0.03, 0.14, 0.34, 0.58, 0.8, 1, 0.98, 0.56, 0.24], PETALS = 5;
/** The pistil: how far down, and its radius. */
const PISTIL: readonly (readonly [down: number, r: number])[] = [[0.1, 0.004], [0.2, 0.011], [0.29, 0.012], [0.33, 0.026], [0.352, 0.018], [0.36, 0]];
/** A bud that has not opened yet, on a stalk of its own: how far out and up from the joint, and its radius. */
const BUD: readonly (readonly [out: number, up: number, r: number])[] = [[0, 0, 0.013], [0.05, 0.075, 0.01], [0.115, 0.13, 0.009], [0.175, 0.135, 0.009], [0.21, 0.105, 0.014], [0.226, 0.075, 0.034], [0.234, 0.035, 0.043], [0.238, -0.01, 0.036], [0.24, -0.05, 0.016], [0.241, -0.068, 0]];
/** A leaf: how long it is, how high it arches, how wide it is, and how far it bends to one side. */
type Leaf = [from: number, turn: number, long: number, arch: number, wide: number, bend: number];
/** What grows on a flower besides its bell: `old` ones have a thick tuft around the foot and a bud, those on the `ledge` a smaller tuft, and the one in the `hand` only what is on its stalk. */
type Leaves = 'old' | 'ledge' | 'hand';
/** Leaves grow in a spiral, each about 137 degrees further around than the one before. Those around the foot are the longest, and toward the flower they get smaller. */
const leavesOf = (l: LampForm, kind: Leaves): Leaf[] => {
  const at = joints(l), r = (n: number) => own(l, 60 + n), from = r(0) * 6.283, size = (l.high / 2.75) ** 0.75, foot = { old: 9, ledge: 6, hand: 0 }[kind];
  // The outer ones of the tuft lie low, the inner ones are younger, shorter and stand up.
  const tuft = Array.from({ length: foot }, (_, i): Leaf => { const k = i / Math.max(1, foot - 1); return [0.008 + 0.05 * k, from + i * 2.4 + 0.5 * (r(i + 1) - 0.5), (1.18 - 0.62 * k) * (0.8 + 0.4 * r(i + 11)), (0.26 + 0.26 * k) * (0.8 + 0.4 * r(i + 21)), (0.094 - 0.03 * k) * (0.85 + 0.3 * r(i + 31)), 0.6 * (r(i + 41) - 0.5)]; });
  // Two at every joint, one of them larger, and one between two joints.
  const [a, b, c] = at, high = [a, a + 0.008, (a + b) / 2, b, b + 0.008, (b + c) / 2, c + 0.09, c].slice(kind === 'hand' ? 2 : 0), long = kind === 'hand' ? 0.42 : 0.56;
  const stem = high.map((t, i): Leaf => { const k = i / (high.length - 1), pair = t === a + 0.008 || t === b + 0.008 ? 0.72 : 1; return [t, from + (i + foot) * 2.4 + 0.4 * (r(i + 51) - 0.5), long * (1 - 0.5 * k) * pair * (0.85 + 0.3 * r(i + 61)), 0.27 * (1 - 0.45 * k) * pair, 0.062 * (1 - 0.42 * k) * pair, 0.6 * (r(i + 71) - 0.5)]; });
  return [...tuft, ...stem].map(([t, turn, far, arch, wide, bend]) => [t, turn, far * size, arch * size, wide * size, bend]);
};

/**
 * Adds a flower. Its points know how far up the stalk or down the bell they are (0..1), whether they belong to the bell, the number
 * `i`, and how far inside the bell they are. A leaf is not of the bell, and yet all the way inside. `leaves`: see above.
 */
export const addLamp = (skin: Skin, l: LampForm, i: number, { rows = 15, around = 7, facets = 20, leaves }: { rows?: number; around?: number; facets?: number; leaves?: Leaves } = {}): void => {
  const { bell = 1, thick = 1 } = l, path = (t: number) => stalk(l, t);
  const knots = joints(l);
  skin.grid(rows, around, (r, k) => {
    const t = r / rows, a = path(Math.max(0, t - 0.015)), b = path(Math.min(1, t + 0.015)), p = path(t), w = (k / around) * Math.PI * 2, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, [dx, dy, dz] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len, (b[2] - a[2]) / len], flat = Math.hypot(dx, dy) || 1;
    // Thicker at its foot, a little at every joint, and once more right above the flower.
    const wide = (0.034 - 0.021 * t) * thick * (1 + 0.55 * Math.exp(-t * 22) + knots.reduce((v, q) => v + 0.34 * Math.exp(-(((t - q) / 0.016) ** 2)), 0) + 0.3 * soft(0.95, 1, t));
    // Its end goes into the top of the bell.
    const end = r === rows, c = Math.cos(w) * wide * (end ? 0.3 : 1), s = Math.sin(w) * wide * (end ? 0.3 : 1), on = end ? 0.03 * bell : 0, [ux, uy] = [-dy / flat, dx / flat];
    return { at: placed(l, [p[0] + dx * on + ux * c - uy * dz * s, p[1] + dy * on + uy * c + ux * dz * s, p[2] + dz * on + flat * s]), sign: [t, 0, i, 0], sky: 0.9 };
  });
  const [ex, ey, ez] = path(1), hang = (a: number, r: number, down: number): V3 => placed(l, [ex + Math.cos(a) * r * bell, ey - 0.02 - down * bell, ez + Math.sin(a) * r * bell]);
  skin.grid(BELL.length - 1, facets, (r, k) => {
    const a = -(k / facets) * Math.PI * 2, [r0, d0, r1, d1, inner] = BELL[r], petal = (0.5 + 0.5 * Math.cos(a * PETALS)) ** 0.62;
    return { at: hang(a, r0 + (r1 - r0) * petal, d0 + (d1 - d0) * petal), sign: [SHINES[r], 1, i, inner], sky: 0.9 };
  });
  skin.grid(PISTIL.length - 1, 5, (r, k) => ({ at: hang(-(k / 5) * Math.PI * 2, PISTIL[r][1], PISTIL[r][0]), sign: [0.6, 1, i, 1], sky: 0.8 }));
  // Five green tips hold the petals.
  skin.grid(2, PETALS * 2, (r, k) => { const tip = k % 2 === 0; return { at: hang(-((k + 1) / (PETALS * 2)) * Math.PI * 2, [0.012, tip ? 0.112 : 0.098, tip ? 0.152 : 0.108][r], [-0.022, 0.018, tip ? 0.1 : 0.036][r]), sign: [0.8, 0, i, 0], sky: 0.9 }; });
  if (!leaves) return;
  for (const [from, turn, long, arch, wide, bend] of leavesOf(l, leaves)) {
    const [sx, sy, sz] = path(from), steps = 8;
    // A flat blade with a keel, that rises, bends over and hangs down at its end.
    skin.grid(steps, 4, (r, k) => {
      const t = r / steps, a = turn + bend * t * 1.6, c = Math.cos(a), s = Math.sin(a), out = (Math.sin(t * 1.9) / Math.sin(1.9)) * long * 0.94, up = arch * Math.sin(t * 2.5) * (1 - 0.25 * t), half = wide * Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI) ** 0.8 * (r === steps ? 0 : 1);
      // Its edges are a little wavy, and it turns on its way out.
      const side = [half, 0, -half, 0][k], lift = [0.12 * half, -0.34 * half, 0.12 * half, -0.2 * half - 0.004][k] + side * bend * 0.9 * t + Math.sin(t * 11 + k) * 0.05 * half;
      return { at: placed(l, [sx + c * out - s * side, sy + up + lift, sz + s * out + c * side]), sign: [0.45 + 0.2 * t, 0, i, 1], sky: 0.9 };
    });
  }
  if (leaves !== 'old') return;
  // One that has not opened yet, on the side where there is no leaf.
  const [bx, by, bz] = path(knots[2]), a = leavesOf(l, 'old').at(-1)![1] + 2.6, c = Math.cos(a), s = Math.sin(a), big = (0.85 + 0.4 * own(l, 50)) * (l.high / 2.75) ** 0.8;
  skin.grid(BUD.length - 1, 6, (r, k) => {
    const [out, up, wide] = BUD[r], before = BUD[Math.max(0, r - 1)], after = BUD[Math.min(BUD.length - 1, r + 1)], dx = after[0] - before[0], dy = after[1] - before[1], d = Math.hypot(dx, dy), w = (k / 6) * Math.PI * 2, u = Math.cos(w) * wide, v = Math.sin(w) * wide, o = (out - (dy / d) * u) * big;
    return { at: placed(l, [bx + c * o - s * v * big, by + (up + (dx / d) * u) * big, bz + s * o + c * v * big]), sign: [0.6, 0, i, 1], sky: 0.9 };
  });
};

/** How far along a look a lamp comes closest to it, or null if a hand would miss it. `stem`: places along its stalk, `heart`: the middle of its bell, `bell`: how large that is. */
export const lampAlong = ({ stem, heart, bell }: { stem: readonly Place[]; heart: Place; bell: number }, eye: Place, ahead: Place, reach: number): number | null => {
  const [post, round] = CONFIG.lamps.close;
  let best: number | null = null, least = 1;
  const look = (p: Place, close: number) => {
    const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, along = x * ahead.x + y * ahead.y + z * ahead.z, off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)) / close;
    if (along > 0.2 && along < reach && off < least) { least = off; best = along; }
  };
  look(heart, round * Math.max(0.7, bell / CONFIG.lamps.bell));
  for (const p of stem) look(p, post);
  return best;
};
