// What waits on the floating rocks, put together from small pieces: boughs, strings, moss, a nest, cups, and a tree full of moths.
import { CONFIG } from '../config.ts';
import { clamp, cross, lerp, plus, smooth, unit, type Point } from '../wildlife/sculpt.ts';
import { Plot } from './findShapes.ts';
import { cupPlan, harpPlan, poolPlan, SKY_ROCKS, smallTree, type SkyName, type SkySpot } from './skyPlan.ts';

/** What a piece is made of. Blades and down have the same numbers as in the hidden places, for `Plot` builds them. */
export const SKY = { string: 0, cup: 1, blade: 2, wing: 3, dew: 4, bark: 5, stream: 6, water: 7, mouth: 8, lamp: 9, down: 10, moss: 11, speck: 12, leaf: 13, straw: 14 };
const R = CONFIG.skyRocks, TAU = Math.PI * 2, UP: Point = [0, 1, 0];

/** Pictures that show in the stars of the pool: lines from star to star, between -1 and 1. */
export const DREAM_LINES = 14;
export const DREAMS: readonly (readonly [number, number, number, number])[][] = [
  // A grazer.
  [[-0.78, -0.42, -0.5, -0.62], [-0.5, -0.62, -0.36, -0.34], [-0.36, -0.34, -0.1, -0.2], [-0.1, -0.2, 0.3, -0.3], [0.3, -0.3, 0.68, -0.12], [0.68, -0.12, 0.9, 0.16], [0.68, -0.12, 0.6, 0.6], [0.4, 0.12, 0.34, 0.6], [-0.2, 0.12, -0.16, 0.62], [-0.36, 0, -0.42, 0.6], [-0.36, 0, 0.4, 0.12], [-0.78, -0.42, -0.72, -0.26], [-0.72, -0.26, -0.36, 0], [-0.5, -0.62, -0.36, -0.86]],
  // A sky ray.
  [[0, -0.62, 0.2, -0.36], [0, -0.62, -0.2, -0.36], [0.2, -0.36, 0.94, 0.02], [-0.2, -0.36, -0.94, 0.02], [0.94, 0.02, 0.4, 0.08], [-0.94, 0.02, -0.4, 0.08], [0.4, 0.08, 0.1, 0.26], [-0.4, 0.08, -0.1, 0.26], [0.1, 0.26, -0.1, 0.26], [0, 0.26, 0.06, 0.6], [0.06, 0.6, -0.04, 0.92]],
  // A moth with six wings.
  [[0, -0.36, 0, 0.44], [0, -0.26, 0.66, -0.82], [0.66, -0.82, 0.76, -0.4], [0.76, -0.4, 0, -0.06], [0, -0.26, -0.66, -0.82], [-0.66, -0.82, -0.76, -0.4], [-0.76, -0.4, 0, -0.06], [0, 0, 0.88, 0.08], [0, 0, -0.88, 0.08], [0, 0.2, 0.5, 0.72], [0, 0.2, -0.5, 0.72], [0.88, 0.08, 0.5, 0.72], [-0.88, 0.08, -0.5, 0.72]],
  // A lily that floats on its thread.
  [[0, 0.92, 0.1, 0.5], [0.1, 0.5, 0, 0.06], [0, 0.06, 0.46, -0.16], [0.46, -0.16, 0.74, -0.6], [0, 0.06, -0.46, -0.16], [-0.46, -0.16, -0.74, -0.6], [0, 0.06, 0.2, -0.4], [0.2, -0.4, 0.26, -0.86], [0, 0.06, -0.2, -0.4], [-0.2, -0.4, -0.26, -0.86], [0.1, 0.5, 0.56, 0.62], [0.1, 0.5, -0.36, 0.72]],
];

/**
 * Every point has the place that it belongs to (`base`: where a leaf or a wing is held, or the joint of a cup).
 *
 * part: material, along, across, shade. more: chance, two numbers that depend on the material, and which of the eight it is.
 */
class Piece extends Plot {
  /** What was built before this counts from far away as well. */
  core = 0;
  detail(): void { this.core = this.index.length; }

  /** A round bough along a line. `thick(t)`: its radius. */
  bough(points: readonly Point[], thick: (t: number) => number, sides: number, chance: number, shade = 1, kind = SKY.bark): void {
    const last = points.length - 1;
    let u: Point = unit(cross(unit(plus(points[1], points[0], -1)), [0.31, 0.12, 0.94]));
    const frames = points.map((_, i) => { const way = unit(plus(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)], -1)); u = unit(plus(u, way, -(u[0] * way[0] + u[1] * way[1] + u[2] * way[2]))); return { u, v: cross(way, u) }; });
    let long = 0;
    const lengths = points.map((p, i) => (i ? (long += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2])) : 0));
    this.sheet(last, sides, (t, k) => {
      const i = Math.round(t * last), { u: a, v: b } = frames[i], w = k * TAU, n: Point = [a[0] * Math.cos(w) + b[0] * Math.sin(w), a[1] * Math.cos(w) + b[1] * Math.sin(w), a[2] * Math.cos(w) + b[2] * Math.sin(w)], ridge = 1 + 0.09 * Math.sin(w * 3 + lengths[i] * 3.1 + chance * 9) + 0.05 * Math.sin(w * 5 - lengths[i] * 5.3);
      return { p: plus(points[i], n, thick(t) * ridge), n, tag: { part: [kind, t, k, shade], more: [chance, lengths[i], thick(t), 0] } };
    });
  }

  /** Roots that hold on to the rock around a foot. */
  roots(x: number, z: number, count: number, long: number, thick: number, turn = 0): void {
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * TAU + this.rnd() * 0.5, l = long * (0.7 + 0.6 * this.rnd()), bend = (this.rnd() - 0.5) * 0.9;
      this.bough([0, 0.2, 0.42, 0.66, 1].map((t) => { const b = a + bend * t; return this.lay(x + Math.cos(b) * l * t, z + Math.sin(b) * l * t, thick * (1.3 * (1 - t) ** 2 + 0.3 - 0.5 * t)); }), (t) => thick * (1 - 0.75 * t), 5, this.rnd(), 0.85);
    }
  }

  /** Tufts of moss on a ring around the middle. */
  mat(count: number, from: number, to: number, size: number, blades = 5, keep: (x: number, z: number) => boolean = () => true): void {
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + rnd() * 0.4, d = lerp(from, to, Math.sqrt((i + 0.5) / count)), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!keep(x, z)) continue;
      const p = this.lay(x, z, -0.005);
      this.from(p);
      this.tuft(SKY.blade, p, size * (0.7 + 0.6 * rnd()), blades, 1, 0.55);
    }
  }

  /** Small lights on short stalks. */
  bud(p: Point, high: number, r: number): void {
    const { rnd } = this, chance = rnd(), top: Point = [p[0] + (rnd() - 0.5) * 0.3 * high, p[1] + high, p[2] + (rnd() - 0.5) * 0.3 * high];
    this.from(p);
    this.stem(SKY.bark, [p, plus([(p[0] + top[0]) / 2, (p[1] + top[1]) / 2, (p[2] + top[2]) / 2], [top[2] - p[2], 0, p[0] - top[0]], 0.3), top], r * 0.35, 3, [chance, 0, 0.01, 0]);
    this.drop(SKY.lamp, top, r, r * 1.35, 4, [chance, 0, 0, 0]);
  }

  /** A small leaf that hangs or stands out from `p`. */
  frond(p: Point, out: Point, long: number, wide: number, fall: number, shade = 1): void {
    const way = unit(out), across = unit(cross(way, UP));
    this.from(p);
    this.leaf(SKY.leaf, 3, (t) => plus(plus(p, way, long * t), UP, -fall * t * t * long), (t) => wide * Math.sin(Math.PI * clamp(0.1 + t * 0.9)) ** 0.8, across, 0.35, shade);
  }
}

const MAKE: Record<SkyName, (S: Piece, s: SkySpot) => void> = {
  /** Two living boughs that have grown together, and what is stretched between them. */
  harp: (S, s) => {
    const { rnd } = S, { arch, board, strings } = harpPlan(s);
    S.bough(arch, (t) => 0.21 - 0.27 * t + 0.235 * t * t, 9, 0.3);
    S.bough(board, (t) => 0.1 - 0.03 * t, 7, 0.7);
    // A thinner one winds around the arch.
    const wound = arch.filter((_, i) => i % 2 === 0).map((p, i): Point => { const a = i * 0.72, r = 0.19 - 0.05 * Math.sin((i / 20) * Math.PI); return plus(p, [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.5, Math.sin(a) * r]); });
    S.bough(wound, (t) => 0.05 - 0.028 * t, 5, 0.9);
    strings.forEach(({ top, foot }, i) => {
      const way = unit(plus(top, foot, -1)), long = Math.hypot(top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]);
      S.from(foot);
      for (let k = 0; k <= 12; k++) for (const side of [-1, 1]) { const t = k / 12, p = S.point(plus(foot, way, long * t), way, { part: [SKY.string, t, side, 1], more: [i / strings.length, i, long, 0] }); if (k && side > 0) S.index.push(p - 3, p - 2, p - 1, p - 1, p - 2, p); }
    });
    S.roots(1.62, 0, 5, 0.8, 0.09, 0.3);
    S.roots(-1.62, 0, 5, 0.7, 0.08, 1.1);
    for (let i = 0; i < 86; i++) {
      const at = arch[4 + Math.floor((i / 86) * 34)], a = rnd() * TAU, up = 0.1 + rnd() * 0.9, out: Point = [Math.cos(a) * 0.8, up, Math.sin(a)];
      S.frond(plus(at, unit(out), 0.1), out, 0.17 + 0.15 * rnd(), 0.045 + 0.03 * rnd(), 0.5 + rnd() * 0.8, 0.75 + 0.25 * rnd());
    }
    // Small lights hang from it.
    for (let i = 0; i < 9; i++) { const p = arch[7 + i * 3], l = 0.12 + 0.2 * rnd(), z = (i % 2 ? 1 : -1) * (0.13 + 0.06 * rnd()), chance = rnd(), end = plus(p, [0, -l, z]); S.from(plus(p, [0, 0, z * 0.8])); S.stem(SKY.bark, [plus(p, [0, 0, z * 0.8]), end], 0.005, 3, [chance, 0, 0.01, 0]); S.drop(SKY.lamp, end, 0.024, 0.036, 4, [chance, 0, 0, 0]); }
    S.detail();
    strings.forEach(({ top, foot }, i) => { for (const p of [top, foot]) S.drop(SKY.lamp, p, 0.017, 0.017, 3, [i / strings.length, 1, i, 0]); });
    S.mat(110, 0.3, s.r + 0.3, 0.12);
    for (const p of board) { S.from(p); S.tuft(SKY.blade, plus(p, UP, 0.06), 0.09, 6, 1, 0.8); }
  },

  /** Woven from straw, with down inside. */
  nest: (S) => {
    const { rnd } = S, wide = R.size.nest, profile: readonly [number, number][] = [[1.02, -0.4], [1.12, 0.06], [1.1, 0.22], [0.98, 0.36], [0.86, 0.37], [0.76, 0.3], [0.6, 0.18], [0.35, 0.13], [0.001, 0.12]], n = profile.length - 1;
    /** Its rim is level, however the rock leans. */
    const lay = (x: number, z: number, up: number): Point => [x, up + Math.min(0, S.lay(x, z)[1]) * smooth(0.12, 0, up), z];
    S.from([0, 0, 0]);
    S.sheet(n, 28, (t, k) => {
      const i = Math.round(t * n), [d, y] = profile[i], a = k * TAU, e = d * wide * (1 + 0.03 * Math.sin(a * 3 + 1)), [o, p] = [profile[Math.max(0, i - 1)], profile[Math.min(n, i + 1)]], slope = unit([p[1] - o[1], -(p[0] - o[0]) * wide, 0]);
      return { p: lay(Math.cos(a) * e, Math.sin(a) * e, y + 0.02 * Math.sin(a * 5) * (y > 0.25 ? 1 : 0)), n: unit([Math.cos(a) * slope[0], Math.abs(slope[1]) + 0.05, Math.sin(a) * slope[0]]), tag: { part: [SKY.straw, 0.35, k, lerp(0.42, 0.5, smooth(5, 8, i))], more: [0, i / n, 1, 0] } };
    });
    // Straws and thin twigs, in and out of one another. Some stick out.
    for (let i = 0; i < 560; i++) {
      const a = i * 2.39996, k = (i + 0.5) / 560, high = -0.3 + 0.72 * k ** 0.8, bulge = high < 0.2 ? lerp(1.07, 1.16, clamp((high + 0.3) / 0.45)) : lerp(1.16, 0.96, smooth(0.2, 0.42, high)), d = wide * bulge * (k > 0.78 && rnd() < 0.45 ? 0.84 : 1), l = 0.4 + 0.5 * rnd(), lift = (rnd() - 0.45) * 0.75, chance = rnd(), loose = rnd() < 0.16 ? 0.16 : 0.03, wave = rnd() * 6;
      const at = (t: number): Point => { const u = a + ((t - 0.5) * l) / d, e = d * (1 + loose * Math.max(0, t - 0.45) + 0.012 * Math.sin(t * 9 + wave)); return lay(Math.cos(u) * e, Math.sin(u) * e, high + lift * (t - 0.5) * 0.4); };
      const thick = 0.0095 + 0.009 * chance;
      S.from(at(0.5));
      S.blade(4, (t) => { const p = at(t); return { p, side: [0, thick * (1 - 0.5 * t), 0], n: unit([p[0], 0.45, p[2]]) }; }, (t, across) => ({ part: [SKY.straw, t, across, lerp(0.62, 1, k)], more: [chance, k, 0, 0] }));
    }
    for (let i = 0; i < 16; i++) { const a = i * 2.4 + 0.3, d = wide * 1.13, p = lay(Math.cos(a) * d, Math.sin(a) * d, 0.08 + 0.26 * rnd()); S.frond(p, [Math.cos(a + 1.2), 0.25, Math.sin(a + 1.2)], 0.2 + 0.1 * rnd(), 0.042, 0.3, 0.9); }
    S.detail();
    for (let i = 0; i < 46; i++) { const a = i * 2.4, d = wide * 0.72 * Math.sqrt((i + 0.5) / 46), p = lay(Math.cos(a) * d, Math.sin(a) * d, 0.12 + 0.17 * (d / wide / 0.72) ** 3); S.from(p); S.tuft(SKY.down, p, 0.085 + 0.04 * rnd(), 24, 0, 0.1); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; S.bud(S.lay(Math.cos(a) * wide * 1.24, Math.sin(a) * wide * 1.24), 0.09 + 0.1 * rnd(), 0.017); }
    S.mat(70, wide * 1.15, wide * 1.15 + 0.75, 0.11);
  },

  /** Still water with a bank of moss. */
  pool: (S, s) => {
    const { rnd } = S, { level, shore, edge, bank } = poolPlan(s), P = R.pool;
    S.from([0, level, 0]);
    S.sheet(5, 36, (t, k) => { const a = k * TAU, d = Math.max(0.001, t) * (shore(a) + 0.02); return { p: [Math.cos(a) * d, level, Math.sin(a) * d], n: UP, tag: { part: [SKY.water, t, k, 1], more: [0.5, d, 0, 0] } }; });
    const tilt = (a: number, e: number): Point => { const p = bank(a, Math.max(0, e - 0.04)), q = bank(a, Math.min(1, e + 0.04)), l = bank(a - 0.06, e), r = bank(a + 0.06, e), n = unit(cross(plus(r, l, -1), plus(q, p, -1))); return n[1] < 0 ? [-n[0], -n[1], -n[2]] : n; };
    S.sheet(8, 44, (t, k) => { const a = k * TAU, e = t ** 1.3; return { p: plus(bank(a, e), UP, t === 0 ? -0.05 : 0), n: tilt(a, e), tag: { part: [SKY.moss, t, k, 1], more: [0.5, (edge(a) - P.water) * e, 0, 0] } }; });
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + 0.9, p = bank(a, 0.06 + 0.2 * rnd()); S.bud(p, 0.1 + 0.14 * rnd(), 0.018 + 0.008 * rnd()); }
    // A few leaves lean over the water.
    for (let i = 0; i < 26; i++) { const a = 1.1 + i * 0.075 + (i % 2 ? 2.6 : 0), p = bank(a, 0.08 + 0.12 * rnd()), b = a + Math.PI + (rnd() - 0.5) * 1.4; S.frond(p, [Math.cos(b), 1.3 + rnd(), Math.sin(b)], 0.24 + 0.2 * rnd(), 0.03 + 0.015 * rnd(), 0.9, 0.85); }
    S.detail();
    for (let i = 0; i < 210; i++) { const e = 0.03 + 0.95 * rnd() ** 1.2, p = bank(i * 2.39996, e); S.from(p); S.tuft(SKY.blade, plus(p, UP, -0.005), 0.07 + 0.06 * rnd(), 5, 1, 0.6, 0, 1); }
  },

  /** Moss at the feet of the lilies, and bright dust above them. The lilies themselves are plants like all others. */
  lily: (S) => {
    const { rnd } = S;
    for (const [x, z, size] of R.lilies) { S.roots(x, z, 5, 0.34 * size, 0.026, rnd() * 6); for (let i = 0; i < 5; i++) { const a = i * 1.3 + rnd(), d = 0.12 + 0.2 * rnd(); S.bud(S.lay(x + Math.cos(a) * d, z + Math.sin(a) * d), 0.05 + 0.07 * rnd(), 0.013); } }
    S.specks(46, () => { const [x, z] = R.lilies[Math.floor(rnd() * R.lilies.length)]; return { x: x + (rnd() - 0.5) * 0.7, z: z + (rnd() - 0.5) * 0.7, heave: 0 }; }, [1.4, 3.4], 0.009);
    S.detail();
    S.mat(170, 0, 2.1, 0.11);
  },

  /** A small tree. Its leaves have wings. */
  sleepers: (S, s) => {
    const { rnd } = S, { boughs, perches } = smallTree(s);
    boughs.forEach(({ points, from, to }, i) => S.bough(points, (t) => lerp(from, to, t) * (i ? 1 : 1 + 0.5 * (1 - t) ** 6), i ? (i % 4 === 1 ? 5 : 3) : 8, (i * 0.37) % 1));
    const [fx, , fz] = boughs[0].points[1];
    S.roots(fx, fz, 6, 0.75, 0.065);
    perches.forEach(({ at, yaw }, i) => {
      const chance = (i * 0.618034) % 1;
      S.from(at);
      S.delay = yaw;
      // The shader lays the wings out. It is told where on a wing each point is: how far out, how far ahead, and on which side.
      const put = (u: number, v: number, along: number, side: number): number => S.point(at, UP, { part: [SKY.wing, along, side, 1], more: [chance, u, v, 0] });
      const b = [put(0, 0.05, 0, 0), put(0.012, 0, 0, 0), put(0, -0.07, 0, 0), put(-0.012, 0, 0, 0)];
      S.index.push(b[0], b[1], b[2], b[0], b[2], b[3]);
      for (const [root, sweep, long, wide] of [[0.024, 0.066, 0.195, 0.058], [-0.026, -0.072, 0.152, 0.046]]) for (const side of [-1, 1]) {
        const c = [[0, 0], [0.38, 0.9], [0.76, 0.85], [1, 0.05], [0.8, -0.75], [0.4, -0.85]].map(([u, w]) => put(long * u, root + sweep * u ** 1.2 + wide * w, u, side));
        for (let k = 2; k < c.length; k++) S.index.push(c[0], c[k - 1], c[k]);
      }
    });
    S.delay = 0;
    S.detail();
    S.mat(110, 0.1, s.r + 0.2, 0.12);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, d = 0.35 + 0.1 * i; S.bud(S.lay(Math.cos(a) * d, Math.sin(a) * d), 0.06 + 0.08 * rnd(), 0.016); }
  },

  /** A cushion of moss with a back. Whoever sits there looks to where the great fan tree stands. */
  seat: (S, s) => {
    const { rnd } = S, r = s.r, high = (x: number, z: number): number => {
      const d = Math.hypot(x, z), side = Math.abs(Math.atan2(x, -z)), round = Math.exp(-(((d - 0.68) / (d < 0.68 ? 0.17 : 0.2)) ** 2)), back = 0.42 * smooth(1.7, 0.55, side) * round, arm = 0.2 * smooth(2.55, 1.5, side) * round;
      return 0.3 * smooth(r, r * 0.6, d) * (1 - 0.14 * smooth(0.4, 0, d)) + back * (1 + 0.06 * Math.sin(x * 11)) + arm;
    };
    const put = (x: number, z: number, more = 0): Point => S.lay(x, z, high(x, z) + more), tilt = (x: number, z: number): Point => { const e = 0.03, a = put(x - e, z), b = put(x + e, z), c = put(x, z - e), d = put(x, z + e); return unit([-(b[1] - a[1]) / (2 * e), 1, -(d[1] - c[1]) / (2 * e)]); };
    S.from([0, 0, 0]);
    S.sheet(18, 48, (t, k) => { const a = k * TAU, d = Math.max(0.001, t) * r * (1 + 0.04 * Math.sin(a * 5) * t), x = Math.cos(a) * d, z = Math.sin(a) * d; return { p: put(x, z, -0.03 * t ** 6), n: tilt(x, z), tag: { part: [SKY.moss, t, k, 1], more: [0.5, d, 0, 0] } }; });
    for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + (i / 25 - 0.5) * 3.6, d = 0.8 + 0.14 * rnd(), x = Math.cos(a) * d, z = Math.sin(a) * d; S.frond(put(x, z), [Math.cos(a), 1.5 + rnd(), Math.sin(a)], 0.3 + 0.24 * rnd(), 0.05, 0.75, 0.9); }
    for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i / 11 - 0.5) * 3.3, d = 0.74 + 0.1 * rnd(); S.bud(put(Math.cos(a) * d, Math.sin(a) * d), 0.1 + 0.16 * rnd(), 0.021); }
    S.detail();
    for (let i = 0; i < 420; i++) { const a = i * 2.39996, d = r * 0.99 * Math.sqrt((i + 0.5) / 420), x = Math.cos(a) * d, z = Math.sin(a) * d, p = put(x, z, -0.004); S.from(p); S.tuft(SKY.blade, p, 0.055 + 0.035 * rnd(), 5, 0, 0.75); }
    S.mat(60, r, r + 0.7, 0.11);
  },

  /** A stalk that winds up, and cups on it that lean over one another. */
  cups: (S, s) => {
    const { rnd } = S, { stalk, cups, basin } = cupPlan(s);
    S.bough(stalk, (t) => 0.062 - 0.045 * t, 7, 0.4);
    S.roots(stalk[1][0], stalk[1][2], 6, 0.5, 0.045);
    const tip = stalk[stalk.length - 1];
    for (let i = 0; i < 7; i++) { const a = i * 0.9; S.frond(plus(tip, UP, -0.05), [Math.cos(a), 1.1, Math.sin(a)], 0.34, 0.055, 0.9); }
    cups.forEach(({ at, joint, pour, to, r }, i) => {
      const chance = (i * 0.618034) % 1, aim = Math.atan2(pour[2], pour[0]), y = joint[1] - 0.02, near = stalk.reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best));
      S.bough([near, [(near[0] + joint[0]) / 2, y - 0.035, (near[2] + joint[2]) / 2], joint], (t) => 0.026 - 0.008 * t, 5, chance);
      S.frond(near, [joint[0] - near[0], 0.12, joint[2] - near[2]], 0.5, 0.1, 0.45, 0.85);
      S.from(joint);
      // The bowl, from its foot to the lip, which has a small spout where it pours.
      const profile: readonly [number, number][] = [[0.001, -0.175], [0.34, -0.165], [0.68, -0.12], [0.9, -0.05], [1, 0], [1.1, 0.022]], n = profile.length - 1;
      S.sheet(n, 18, (t, k) => {
        const j = Math.round(t * n), [d, h] = profile[j], a = k * TAU, spout = Math.exp(-((Math.atan2(Math.sin(a - aim), Math.cos(a - aim)) / 0.34) ** 2)) * smooth(0.5, 1, t), e = d * r * (1 + 0.24 * spout), lean = clamp(1.25 - t * 1.05, 0.12, 1);
        return { p: [at[0] + Math.cos(a) * e, at[1] + h * (r / 0.17) - 0.022 * spout, at[2] + Math.sin(a) * e], n: unit([Math.cos(a) * (1 - lean * 0.8), -lean, Math.sin(a) * (1 - lean * 0.8)]), tag: { part: [SKY.cup, t, k, 1], more: [chance, i, aim, 0] } };
      });
      S.sheet(2, 14, (t, k) => { const a = k * TAU, e = Math.max(0.001, t) * r * 0.985; return { p: [at[0] + Math.cos(a) * e, at[1] - 0.014, at[2] + Math.sin(a) * e], n: UP, tag: { part: [SKY.dew, t, k, 1], more: [chance, i, aim, 0] } }; });
      // Its water on the way down, as a ribbon that turns towards whoever looks.
      const lip = plus(plus(at, pour, r * 1.2), UP, -0.06), end = plus(to, UP, i + 1 < cups.length ? -0.03 : 0.02);
      for (let k = 0; k <= 7; k++) for (const side of [-1, 1]) { const t = k / 7, q: Point = [lerp(lip[0], end[0], t ** 0.8), lerp(lip[1], end[1], t ** 1.7), lerp(lip[2], end[2], t ** 0.8)], p = S.point(q, unit([end[0] - lip[0], (end[1] - lip[1]) * 1.4, end[2] - lip[2]]), { part: [SKY.stream, t, side, 1], more: [chance, i, r, 0] }); if (k && side > 0) S.index.push(p - 3, p - 2, p - 1, p - 1, p - 2, p); }
    });
    // Where the last one pours: a hollow in the moss.
    S.from(basin);
    S.sheet(4, 20, (t, k) => { const a = k * TAU, d = lerp(0.2, 0.46, t) * (1 + 0.07 * Math.sin(a * 3)), h = 0.05 * Math.sin(Math.PI * clamp(0.2 + t)), x = basin[0] + Math.cos(a) * d, z = basin[2] + Math.sin(a) * d; return { p: [x, lerp(basin[1] + h, S.lay(x, z)[1] - 0.03, t * t), z], n: unit([Math.cos(a) * (t - 0.25), 0.8, Math.sin(a) * (t - 0.25)]), tag: { part: [SKY.moss, t * 0.85, k, 1], more: [0.5, d, 0, 0] } }; });
    S.sheet(2, 16, (t, k) => { const a = k * TAU, d = Math.max(0.001, t) * 0.23; return { p: [basin[0] + Math.cos(a) * d, basin[1] + 0.012, basin[2] + Math.sin(a) * d], n: UP, tag: { part: [SKY.dew, t, k, 1], more: [0.5, R.cups.count, 0, 0] } }; });
    S.detail();
    for (let i = 0; i < 26; i++) { const c = cups[i % cups.length], a = i * 2.4, e = c.r * 1.1, chance = rnd(); S.from(c.joint, Math.atan2(c.pour[2], c.pour[0])); S.drop(SKY.lamp, [c.at[0] + Math.cos(a) * e, c.at[1] + 0.006, c.at[2] + Math.sin(a) * e], 0.009, 0.011, 3, [chance, 2, i % cups.length, 0]); }
    S.mat(120, 0.1, s.r + 0.5, 0.12, 5, (x, z) => Math.hypot(x - basin[0], z - basin[2]) > 0.3);
  },

  /** A mound with a mouth, warm inside. */
  vent: (S, s) => {
    const { rnd } = S, r = s.r, high = (d: number) => 0.33 * smooth(r, 0.36, d);
    S.from([0, 0, 0]);
    S.sheet(6, 34, (t, k) => { const a = k * TAU, d = lerp(0.36, r * (1 + 0.06 * Math.sin(a * 4)), t), x = Math.cos(a) * d, z = Math.sin(a) * d; return { p: S.lay(x, z, high(d) - 0.05 * t ** 6), n: unit([Math.cos(a) * 0.45 * Math.sin(Math.PI * t), 1, Math.sin(a) * 0.45 * Math.sin(Math.PI * t)]), tag: { part: [SKY.moss, t, k, 1], more: [0.5, d, 1 - t, 0] } }; });
    // Lips in folds, and the throat between them.
    const profile: readonly [number, number][] = [[0.46, 0.27], [0.42, 0.37], [0.36, 0.42], [0.29, 0.4], [0.24, 0.3], [0.2, 0.17], [0.12, 0.08], [0.001, 0.06]], n = profile.length - 1;
    S.sheet(n, 40, (t, k) => { const i = Math.round(t * n), [d, y] = profile[i], a = k * TAU, fold = 1 + 0.085 * Math.sin(a * 8) * smooth(1, 0.35, t), [o, p] = [profile[Math.max(0, i - 1)], profile[Math.min(n, i + 1)]], q = unit([p[1] - o[1], -(p[0] - o[0]), 0]); return { p: S.lay(Math.cos(a) * d * fold, Math.sin(a) * d * fold, y + 0.014 * Math.cos(a * 8)), n: unit([Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]]), tag: { part: [SKY.mouth, t, k, 1], more: [0.5, d, 1, 0] } }; });
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, d = r * (0.62 + 0.1 * (i % 2)), c = S.lay(Math.cos(a) * d, Math.sin(a) * d, high(d)); S.from(c); S.sheet(3, 10, (t, k) => { const b = k * TAU, e = lerp(0.085, 0.012, t), h = 0.05 * Math.sin(Math.PI * clamp(0.12 + 0.8 * t)); return { p: plus(c, [Math.cos(b) * e, h, Math.sin(b) * e]), n: unit([Math.cos(b) * (0.5 - t), 0.8, Math.sin(b) * (0.5 - t)]), tag: { part: [SKY.mouth, t * 0.95, k, 1], more: [0.5, d, 0.6, 0] } }; }); }
    S.specks(84, () => { const a = rnd() * TAU, d = 0.24 * Math.sqrt(rnd()); return { x: Math.cos(a) * d, z: Math.sin(a) * d, heave: 0 }; }, [3, 10], 0.011);
    S.detail();
    for (let i = 0; i < 170; i++) { const a = i * 2.39996, d = lerp(0.47, r, Math.sqrt((i + 0.5) / 170)), p = S.lay(Math.cos(a) * d, Math.sin(a) * d, high(d) - 0.004); S.from(p); S.tuft(SKY.blade, p, 0.075 + 0.05 * rnd(), 5, 1, 0.6); }
    for (let i = 0; i < 10; i++) { const a = i * 0.63, d = r * (0.95 + 0.2 * rnd()); S.bud(S.lay(Math.cos(a) * d, Math.sin(a) * d), 0.09 + 0.12 * rnd(), 0.019); }
    S.mat(50, r, r + 0.6, 0.11);
  },
};

export interface SkyParts { position: number[]; normal: number[]; part: number[]; more: number[]; base: number[]; index: number[]; /** Where each of them begins in the list of corners, how many count from far away, and how many it has. */ ranges: Record<SkyName, { start: number; core: number; count: number }> }

/** All of them, each around its own middle. */
export const shapeSkyRocks = (spots: readonly SkySpot[]): SkyParts => {
  const all: SkyParts = { position: [], normal: [], part: [], more: [], base: [], index: [], ranges: {} as SkyParts['ranges'] };
  spots.forEach((s, who) => {
    const S = new Piece(s, (x, z) => s.ground(x, z), 7001 + SKY_ROCKS.indexOf(s.name) * 131), first = all.position.length / 3, start = all.index.length;
    MAKE[s.name](S, s);
    for (let i = 3; i < S.more.length; i += 4) S.more[i] = who;
    for (const k of ['position', 'normal', 'part', 'more', 'base'] as const) for (const v of S[k]) all[k].push(v);
    for (const i of S.index) all.index.push(i + first);
    all.ranges[s.name] = { start, core: S.core, count: S.index.length };
  });
  return all;
};

