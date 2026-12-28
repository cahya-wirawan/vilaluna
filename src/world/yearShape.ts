// The small tree on the high meadow, grown from one seed number. It carries something else in each season: blossoms, drops of
// light, pods, or chimes of ice. All of that is in one mesh, and the shader shows what belongs to the time of the year.
// Nothing here draws anything.
import { CONFIG } from '../config.ts';
import { cross, lerp, plus, Sculpture, smooth, unit, type Point, type Tag } from '../wildlife/sculpt.ts';
import { random } from './noise.ts';
import type { Season } from './seasons.ts';

const T = CONFIG.seasons.tree, TAU = Math.PI * 2;
/** What a piece is made of. */
export const YEAR = { wood: 0, leaf: 1, petal: 2, drop: 3, husk: 4, core: 5, ice: 6, thread: 7, flake: 8, litter: 9 };
type Ground = (x: number, z: number) => number;

/**
 * aPart: material, along, across, shade. aMore: chance, when its turn comes (0..1), and two numbers that depend on the material.
 * aBase: where the piece hangs or grows, and a number that depends on the material.
 */
class Grown extends Sculpture {
  readonly base: number[] = [];

  put(p: Point, n: Point, tag: Tag, from: Point, own = 0): number {
    this.base.push(...from, own);
    return this.point(p, n, tag);
  }
}

interface Limb { points: Point[]; radius: (t: number) => number; sides: number; order: number }
/** A place where something can hang or grow: at a twig, which goes this way. */
interface Perch { at: Point; way: Point; low: boolean }

export interface YearParts {
  position: number[]; normal: number[]; part: number[]; more: number[]; base: number[]; index: number[];
  /** Near and from further away: where each begins in the index, and how long it is. */
  ranges: { start: number; count: number }[];
  /** Places of what the tree carries in each season, in the order in which their turn comes. */
  items: Record<Season, Point[]>;
}

/** `level` 0: from near by. 1: from further away, with the same branches. */
const grow = (S: Grown, level: number, height: Ground): YearParts['items'] => {
  const rnd = random(T.seed), fine = level === 0, perches: Perch[] = [], limbs: Limb[] = [];
  const any = (a: number, b: number) => lerp(a, b, rnd());
  /** A line that wanders. `lift(t)`: how much it bends up or down on its way. */
  const wander = (from: Point, way: Point, length: number, steps: number, wild: number, lift: (t: number) => number): Point[] => {
    const points = [from], a = rnd() * TAU, b = rnd() * TAU;
    let p = from, d = unit(way);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, swing = Math.sin(t * 4.4 + a) * wild, turn = Math.cos(t * 3.6 + b) * wild;
      d = unit([d[0] + swing, d[1] + lift(t), d[2] + turn]);
      p = plus(p, d, length / steps);
      points.push(p);
    }
    return points;
  };
  const wayAt = (points: Point[], i: number) => unit(plus(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)], -1));
  /** Somewhere to the side of a line, `round` it. */
  const aside = (way: Point, round: number, spread: number): Point => { const u = unit(cross(way, [0.21, 0.13, 0.97])), w = cross(way, u); return unit([0, 1, 2].map((k) => way[k] * Math.cos(spread) + (u[k] * Math.cos(round) + w[k] * Math.sin(round)) * Math.sin(spread)) as unknown as Point); };

  // The trunk leans away from the wind and winds back up.
  const trunk = wander([0, -0.12, 0], [0.42, 1, 0.14], T.trunk, 13, 0.1, (t) => 0.02 + 0.05 * t);
  limbs.push({ points: trunk, radius: (t) => lerp(T.thick, T.thick * 0.5, t ** 0.8) * (1 + 1.1 * (1 - smooth(0, 0.2, t)) ** 2), sides: fine ? 14 : 7, order: 0 });
  const top = trunk.at(-1)!, boughs = 6;
  let round = 0.6;
  for (let b = 0; b < boughs; b++) {
    round += 2.39996 + any(-0.25, 0.25);
    const crown = b === boughs - 1, i = crown ? 13 : 8 + Math.round((b / (boughs - 2)) * 5), from = trunk[i], thick = T.thick * lerp(0.36, 0.3, b / boughs), length = crown ? 0.75 : any(1.0, 1.45) * lerp(1.12, 0.82, b / boughs);
    const way: Point = crown ? [0.1, 1, -0.25] : [Math.cos(round), any(0.28, 0.5), Math.sin(round)];
    const bough = wander(from, way, length, 9, 0.12, (t) => (crown ? 0.03 : t < 0.55 ? -0.05 : 0.09));
    limbs.push({ points: bough, radius: (t) => lerp(thick, thick * 0.34, t ** 0.75), sides: fine ? 8 : 5, order: 1 });
    let turn = rnd() * TAU;
    for (let k = 0; k < 6; k++) {
      turn += 2.39996;
      const j = k === 5 ? 9 : 3 + k + (rnd() < 0.5 ? 0 : 1), slim = thick * 0.42, side = k === 5 ? wayAt(bough, 9) : aside(wayAt(bough, j), turn, any(0.7, 1.1));
      const branch = wander(bough[j], [side[0], side[1] * 0.5 + 0.22, side[2]], any(0.42, 0.72) * (k === 5 ? 0.8 : 1), 6, 0.16, (t) => (t < 0.6 ? -0.05 : 0.12));
      limbs.push({ points: branch, radius: (t) => lerp(slim, slim * 0.36, t), sides: fine ? 5 : 3, order: 2 });
      let spin = rnd() * TAU;
      for (let q = 0; q < 5; q++) {
        spin += 2.39996;
        const m = q === 4 ? 6 : 2 + q, dir = q === 4 ? wayAt(branch, 6) : aside(wayAt(branch, m), spin, any(0.6, 1.05));
        const twig = wander(branch[m], [dir[0], dir[1] * 0.6 + 0.12, dir[2]], any(0.16, 0.3), 3, 0.2, () => 0.02);
        limbs.push({ points: twig, radius: (t) => lerp(slim * 0.4, 0.0022, t), sides: 3, order: 3 });
        for (let e = 1; e <= 3; e++) perches.push({ at: twig[e], way: wayAt(twig, e), low: e === 3 });
      }
    }
  }
  // Roots that lie on the ground before they go into it.
  for (let r = 0; r < 6; r++) {
    const a = r * 1.05 + any(-0.3, 0.3), long = any(0.55, 1.15), curl = any(-0.8, 0.8), first = height(0, 0);
    const points = Array.from({ length: 8 }, (_, i): Point => { const t = i / 7, d = 0.05 + long * t, x = Math.cos(a + curl * t * t) * d, z = Math.sin(a + curl * t * t) * d; return [x, height(x, z) - first + 0.055 * (1 - t) ** 1.5 + 0.012 - 0.05 * t ** 4, z]; });
    limbs.push({ points, radius: (t) => lerp(0.055, 0.008, t ** 0.7), sides: fine ? 6 : 3, order: 1 });
  }

  // Wood: rings of points along each line. The trunk has strands that wind around each other.
  for (const { points, radius, sides, order } of limbs) {
    if (!fine && order === 3) continue;
    const last = points.length - 1, step = fine || order < 2 ? 1 : 2, chance = rnd(), knot = rnd() * TAU, start = S.position.length / 3;
    let u = unit(cross(wayAt(points, 0), [0.31, 0.17, 0.93])), rows = 0;
    for (let i = 0; i <= last; i += step) {
      const t = i / last, way = wayAt(points, i), r = radius(t);
      u = unit(plus(u, way, -(u[0] * way[0] + u[1] * way[1] + u[2] * way[2])));
      const w = cross(way, u);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * TAU, strand = order === 0 ? Math.sin(a * 3 + t * 5.2 + knot) * 0.17 + Math.sin(a * 5 - t * 3.1) * 0.07 : Math.sin(a * 2 + t * 4 + knot) * 0.08;
        const n: Point = [0, 1, 2].map((c) => u[c] * Math.cos(a) + w[c] * Math.sin(a)) as unknown as Point, p = plus(points[i], n, r * (1 + strand));
        S.put(p, unit(plus(n, way, 0.1)), { part: [YEAR.wood, t, k / sides, order === 0 ? 0.72 + 0.28 * smooth(-0.2, 0.15, strand) : 0.9], more: [chance, order / 3, Math.min(1, r / 0.09), order] }, p);
      }
      if (rows++) for (let k = 0; k < sides; k++) { const o = start + (rows - 1) * (sides + 1) + k; S.index.push(o - sides - 1, o, o - sides, o - sides, o, o + 1); }
    }
  }

  // Leaves and blossoms at every twig. From further away there are half as many, and they are larger.
  const middle = plus(top, [0, 0.55, 0]), big = fine ? 1 : 1.5;
  perches.forEach(({ at, way, low }, i) => {
    const out = unit(plus(at, middle, -1)), shade = lerp(0.55, 1, smooth(0.35, 1.5, Math.hypot(at[0] - middle[0], (at[1] - middle[1]) * 1.4, at[2] - middle[2])));
    for (let k = 0; k < 2; k++) {
      const chance = rnd(), a = rnd() * TAU, long = any(0.075, 0.125) * big, dir = unit(plus(plus(aside(way, a, 1.05), out, 0.55), [0, -0.12, 0])), side = unit(cross(dir, [0, 1, 0])), up = unit(cross(side, dir)), wide = long * any(0.27, 0.35), bent = any(0.1, 0.34), curl = any(-0.12, 0.12);
      if (!fine && (i + k) % 2) continue;
      const tag = (t: number, x: number): Tag => ({ part: [YEAR.leaf, t, x, shade], more: [chance, 0, 0, 0] });
      // Round below, with a long tip that hangs down, and a fold along the middle.
      const rib = (t: number): Point => plus(plus(plus(at, dir, long * t), up, long * (0.12 * t - (0.12 + bent) * t * t)), side, long * curl * t * t), n = (t: number, x: number) => unit(plus(plus(up, side, x * 0.42), dir, (0.12 + bent) * t));
      const rows = (fine ? [[0.16, 0.68], [0.4, 1], [0.7, 0.62]] : [[0.4, 1]]).map(([t, w]) => [-1, 0, 1].map((x) => S.put(plus(plus(rib(t), side, x * w * wide), up, Math.abs(x) * w * wide * 0.3), n(t, x), tag(t, x), at)));
      const foot = S.put(at, up, tag(0, 0), at), tip = S.put(rib(1), n(1, 0), tag(1, 0), at), last = rows[rows.length - 1];
      S.index.push(foot, rows[0][0], rows[0][1], foot, rows[0][1], rows[0][2], last[0], tip, last[1], last[1], tip, last[2]);
      for (let r = 1; r < rows.length; r++) for (const x of [0, 1]) S.index.push(rows[r - 1][x], rows[r][x], rows[r - 1][x + 1], rows[r - 1][x + 1], rows[r][x], rows[r][x + 1]);
    }
    const chance = rnd(), size = any(0.032, 0.05) * big, face = unit(plus(plus(out, [0, 0.5, 0]), aside(way, rnd() * TAU, 1.2), 0.5)), u = unit(cross(face, [0.2, 0.1, 0.95])), w = cross(face, u), spin = rnd() * TAU;
    if (low && rnd() < 0.4) return;
    if (!fine && i % 2) return;
    for (let k = 0; k < 5; k++) {
      const around = (d: number, r: number, high: number): Point => { const a = spin + (k / 5) * TAU + d; return plus(plus(plus(at, u, Math.cos(a) * r * size), w, Math.sin(a) * r * size), face, high * size); };
      const tag = (t: number, x: number): Tag => ({ part: [YEAR.petal, t, x, lerp(0.75, 1, shade)], more: [chance, k / 5, 0, 0] });
      const c = [S.put(plus(at, face, size * 0.1), face, tag(0, 0), at), S.put(around(-0.52, 0.72, 0.3), unit(plus(face, u, 0.2)), tag(0.7, -1), at), S.put(around(0, 1, 0.42), face, tag(1, 0), at), S.put(around(0.52, 0.72, 0.3), unit(plus(face, w, 0.2)), tag(0.7, 1), at)];
      S.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  });

  // What hangs from the twigs that end lowest, all around the crown.
  const ends = perches.filter((p) => p.low).sort((a, b) => a.at[1] - b.at[1]).slice(0, 110), taken: Point[] = [];
  const hang = (count: number, apart: number): Point[] => {
    const picked: Point[] = [];
    for (let tries = 0; picked.length < count && tries < 4000; tries++) {
      const { at } = ends[Math.floor(rnd() * ends.length)];
      if (at[1] > 0.95 && !taken.includes(at) && picked.every((p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) > apart)) picked.push(at);
      if (tries % 500 === 499) apart *= 0.8;
    }
    taken.push(...picked);
    // Their turn goes around the tree.
    return picked.sort((a, b) => Math.atan2(a[2] - middle[2], a[0] - middle[0]) - Math.atan2(b[2] - middle[2], b[0] - middle[0]));
  };
  const items: YearParts['items'] = { green: hang(T.drops, 0.36), seeds: hang(T.pods, 0.42), frost: hang(T.chimes, 0.3), buds: [] };
  items.buds = items.green.filter((_, i) => i % 3 === 0);
  const sheet = (rows: number, columns: number, at: (t: number, k: number) => { p: Point; n: Point; tag: Tag; own?: number }, from: Point): void => {
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const v = at(r / rows, c / columns), i = S.put(v.p, v.n, v.tag, from, v.own);
      if (r && c) S.index.push(i - columns - 2, i - columns - 1, i - 1, i - 1, i - columns - 1, i);
    }
  };
  /** A round thing below `p`. `wide(t)`: how wide it is on its way down. */
  const turned = (kind: number, p: Point, long: number, wide: (t: number) => number, rows: number, sides: number, more: Tag['more'], from: Point) => sheet(rows, sides, (t, k) => {
    const a = k * TAU, r = wide(t), e = 0.04, slant = (wide(Math.min(1, t + e)) - wide(Math.max(0, t - e))) / (2 * e * long);
    return { p: [p[0] + Math.cos(a) * r, p[1] - long * t, p[2] + Math.sin(a) * r], n: unit([Math.cos(a), slant, Math.sin(a)]), tag: { part: [kind, t, k * 2 - 1, 1], more } };
  }, from);
  const thread = (p: Point, long: number, more: Tag['more'], owner: number, width = 0.0022) => {
    for (const [x, z] of [[1, 0], [0, 1]]) {
      const c = ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).map(([s, t]) => S.put([p[0] + x * s * width, p[1] - long * t, p[2] + z * s * width], [z, 0.2, x], { part: [YEAR.thread, t, owner, 1], more }, p));
      S.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  };
  items.green.forEach((p, i) => {
    const long = any(0.07, 0.26), r = any(0.02, 0.03), more: Tag['more'] = [rnd(), i / T.drops, long, 0];
    if (fine) thread(p, long, more, YEAR.drop);
    turned(YEAR.drop, [p[0], p[1] - long, p[2]], r * 3.1, (t) => r * Math.sin(Math.PI * t ** 1.7), fine ? 7 : 4, fine ? 8 : 4, more, p);
  });
  items.seeds.forEach((p, i) => {
    const long = any(0.04, 0.09), tall = any(0.12, 0.16), wide = tall * 0.4, more: Tag['more'] = [rnd(), i / T.pods, long, 0], y = p[1] - long, spin = rnd() * TAU;
    if (fine) thread(p, long, more, YEAR.husk, 0.003);
    // Five papery leaves that close to a lantern around the seeds.
    for (let k = 0; k < 5; k++) {
      const a = spin + (k / 5) * TAU, half = Math.PI / 5;
      sheet(fine ? 5 : 3, 2, (t, x) => { const b = a + (x * 2 - 1) * half * 1.02, r = wide * Math.sin(Math.PI * (0.06 + 0.86 * t)) ** 0.8 * (1 - 0.1 * Math.abs(x * 2 - 1)); return { p: [p[0] + Math.cos(b) * r, y - tall * t, p[2] + Math.sin(b) * r], n: unit([Math.cos(b), 0.3 - t * 0.6, Math.sin(b)]), tag: { part: [YEAR.husk, t, x * 2 - 1, 1], more: [more[0], more[1], long, a] } }; }, p);
    }
    turned(YEAR.core, [p[0], y - tall * 0.22, p[2]], tall * 0.5, (t) => wide * 0.5 * Math.sin(Math.PI * t) ** 0.7, fine ? 5 : 3, fine ? 7 : 4, more, p);
  });
  items.frost.forEach((p, i) => {
    const long = any(0.03, 0.16), tall = lerp(0.3, 0.12, i / T.chimes) * any(0.85, 1.15), r = any(0.008, 0.0125), more: Tag['more'] = [rnd(), i / T.chimes, long, 0];
    if (fine) thread(p, long, more, YEAR.ice, 0.0016);
    turned(YEAR.ice, [p[0], p[1] - long, p[2]], tall, (t) => r * smooth(0, 0.12, t) * (1 - t) ** 0.6, fine ? 5 : 3, fine ? 6 : 3, more, p);
  });
  if (!fine) return items;
  // Flakes let go when the tree wakes: petals, sparks of light, down or ice. And petals that already lie in the grass.
  for (let i = 0; i < T.flakes; i++) {
    const { at } = perches[Math.floor(rnd() * perches.length)], chance = rnd(), turn = rnd(), size = any(0.7, 1.3);
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => S.put([at[0] + x * 0.02, at[1] + y * 0.02, at[2]], [0, 1, 0], { part: [YEAR.flake, x, y, 1], more: [chance, turn, size, at[1]] }, at));
    S.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  for (let i = 0; i < T.litter; i++) {
    const a = rnd() * TAU, d = 0.25 + 2.3 * Math.sqrt(rnd()), x = Math.cos(a) * d + 0.4, z = Math.sin(a) * d, y = height(x, z) - height(0, 0) + any(0.015, 0.05), at: Point = [x, y, z], b = rnd() * TAU, size = any(0.017, 0.027), chance = rnd(), tilt = any(-0.4, 0.4);
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => S.put([x + (Math.cos(b) * u - Math.sin(b) * v) * size, y + tilt * u * size, z + (Math.sin(b) * u + Math.cos(b) * v) * size], unit([0.2 * u, 1, 0.2 * v]), { part: [YEAR.litter, u, v, 1], more: [chance, 0, 0, 0] }, at));
    S.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  return items;
};

/** `height`: of the ground around the foot of the tree, x and z away from it. */
export const growYearTree = (height: Ground): YearParts => {
  const S = new Grown(), items = grow(S, 0, height), near = S.index.length;
  grow(S, 1, height);
  return { position: S.position, normal: S.normal, part: S.part, more: S.more, base: S.base, index: S.index, ranges: [{ start: 0, count: near }, { start: near, count: S.index.length - near }], items };
};
