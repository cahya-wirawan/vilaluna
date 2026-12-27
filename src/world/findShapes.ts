// What lies in the hidden places, put together from small pieces on the ground. All of them are one mesh, of which only the
// nearest one is drawn.
import { clamp, cross, lerp, plus, Sculpture, unit, type Point, type Tag } from '../wildlife/sculpt.ts';
import { FINDS, type Find, type FindName } from './finds.ts';
import { random } from './noise.ts';

/** What a piece is made of. */
export const FIND = { soil: 0, crumb: 1, blade: 2, wing: 3, amber: 4, stem: 5, cap: 6, water: 7, petal: 8, lamp: 9, down: 10, mound: 11, speck: 12, leaf: 13, straw: 14 };
/** Kinds of ground. */
export const BED = { earth: 0, moss: 1, glass: 2, mud: 3 };
type Ground = (x: number, z: number) => number;
const TAU = Math.PI * 2;

/**
 * Every point also knows where it comes from: the place out of which it grows, and how late. Points of the flower have their
 * place in the closed bud there instead.
 *
 * aPart: material, along, across, shade. aMore: chance, two numbers that depend on the material, and how far it rises with the
 * breath of the ground, or -1 for the flower.
 */
export class Plot extends Sculpture {
  readonly base: number[] = [];
  anchor: Point = [0, 0, 0];
  delay = 0;
  readonly rnd: () => number;
  private readonly at: { x: number; z: number; y: number };
  private readonly ground: Ground;

  constructor(at: { x: number; z: number; y: number }, ground: Ground, seed: number) {
    super();
    this.at = at; this.ground = ground; this.rnd = random(seed);
  }

  override point(p: Point, n: Point, tag: Tag, from: Point = this.anchor): number {
    this.base.push(...from, this.delay);
    return super.point(p, n, tag);
  }

  /** A point `high` above the ground, `x` and `z` away from the middle. */
  lay(x: number, z: number, high = 0): Point { return [x, this.ground(this.at.x + x, this.at.z + z) - this.at.y + high, z]; }

  /** Which way is up there. */
  up(x: number, z: number): Point {
    const e = 0.15, a = this.lay(x - e, z), b = this.lay(x + e, z), c = this.lay(x, z - e), d = this.lay(x, z + e);
    return unit([-(b[1] - a[1]) / (2 * e), 1, -(d[1] - c[1]) / (2 * e)]);
  }

  /** From here on, pieces grow out of this place. */
  from(p: Point, delay = 0): void { this.anchor = p; this.delay = delay; }

  /** The ground that has been laid open. Its edge is ragged. */
  bare(kind: number, r: number, rows = 5, sides = 26): void {
    const ragged = Array.from({ length: sides }, () => 0.82 + 0.34 * this.rnd());
    this.from([0, 0, 0]);
    this.sheet(rows, sides, (t, k) => {
      const i = Math.round(k * sides) % sides, a = (i / sides) * TAU, d = Math.max(0.001, t) * r * lerp(1, ragged[i], t), x = Math.cos(a) * d, z = Math.sin(a) * d;
      return { p: this.lay(x, z, 0.02 - 0.03 * t ** 5), n: this.up(x, z), tag: { part: [FIND.soil, t, kind, 1], more: [0.5, d, 0, 0] } };
    });
  }

  /** Blades from one point: a tuft of moss, or of down. */
  tuft(kind: number, p: Point, size: number, blades: number, steps = 1, lie = 0.5, heave = 0, shade = 1): void {
    const { rnd } = this, turn = rnd() * TAU;
    for (let i = 0; i < blades; i++) {
      const a = turn + (i / blades) * TAU + rnd() * 0.8, l = size * (0.7 + 0.6 * rnd()), way: Point = [Math.cos(a), lie + rnd() * (kind === FIND.down ? 1.9 : 0.7), Math.sin(a)], side = unit(cross(way, [0, 1, 0])), w = l * (kind === FIND.down ? 0.042 : 0.16), chance = rnd(), dir = unit(way);
      this.blade(steps + 1, (t) => ({ p: plus(plus(p, dir, l * t), [0, 1, 0], l * 0.2 * Math.sin(t * Math.PI)), side: [side[0] * w * Math.sin(Math.PI * (0.25 + 0.7 * t)), 0, side[2] * w * Math.sin(Math.PI * (0.25 + 0.7 * t))], n: unit([way[0] * 0.5, 1, way[2] * 0.5]) }), (t, across) => ({ part: [kind, t, across, shade], more: [chance, 0, 0, heave] }));
    }
  }

  /** Moss that has been pushed aside. It flies out of the middle and comes to lie around the edge. */
  crumbs(r: number, count: number): void {
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      const a = (i + rnd()) / count * TAU, d = r * (0.92 + 0.34 * rnd() ** 1.5), x = Math.cos(a) * d, z = Math.sin(a) * d, b = a + (rnd() - 0.5) * 1.4, from = r * 0.6 * rnd();
      this.from(this.lay(Math.cos(b) * from, Math.sin(b) * from, -0.05), 0.55 * rnd());
      this.tuft(FIND.crumb, this.lay(x, z, 0.005), 0.05 + 0.05 * rnd(), 5, 0, 0.4);
    }
  }

  /** A leaf or a petal along a curve. `at(t)`: its midrib, `wide(t)`: half of its width, `across`: to which side. */
  leaf(kind: number, rows: number, at: (t: number) => Point, wide: (t: number) => number, across: Point, cup: number, shade = 1, closed?: (t: number, k: number) => Point): void {
    const chance = this.rnd();
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= 2; c++) {
      const t = r / rows, k = c - 1, along = unit(plus(at(Math.min(1, t + 0.02)), at(Math.max(0, t - 0.02)), -1)), up = unit(cross(across, along)), w = wide(t), p = plus(plus(at(t), across, w * k), up, cup * w * k * k);
      const i = this.point(p, unit(plus(up, across, -k * cup * 0.9)), { part: [kind, t, k, shade], more: [chance, 0, 0, closed ? -1 : 0] }, closed ? closed(t, k) : undefined);
      if (r && c) this.index.push(i - 4, i - 3, i - 1, i - 1, i - 3, i);
    }
  }

  /** Something round, `r` wide and `high` tall. */
  drop(kind: number, p: Point, r: number, high: number, fine: number, more: Tag['more'], closed?: Point): void {
    const from = this.anchor;
    if (closed) this.anchor = closed;
    this.sheet(fine, fine + 1, (t, k) => { const a = t * Math.PI, b = k * TAU, n: Point = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; return { p: plus(p, [n[0] * r, n[1] * high, n[2] * r]), n, tag: { part: [kind, t, k, 1], more } }; });
    this.anchor = from;
  }

  /** A thin round stem from one place to another. */
  stem(kind: number, points: readonly Point[], r: number, sides: number, more: Tag['more']): void {
    const last = points.length - 1;
    this.sheet(last, sides, (t, k) => {
      const i = Math.round(t * last), way = unit(plus(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)], -1)), a = k * TAU, u = unit(cross(way, [0.3, 0.1, 0.95])), w = cross(way, u), n: Point = [u[0] * Math.cos(a) + w[0] * Math.sin(a), u[1] * Math.cos(a) + w[1] * Math.sin(a), u[2] * Math.cos(a) + w[2] * Math.sin(a)];
      return { p: plus(points[i], n, r * (1 - 0.55 * t)), n, tag: { part: [kind, t, k * 2 - 1, 0.6 + 0.4 * t], more } };
    });
  }

  /** Bright dust that rises from `p` while something is awake. */
  specks(count: number, place: () => { x: number; z: number; heave: number }, high: readonly [number, number], size: number): void {
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      const { x, z, heave } = place(), p = this.lay(x, z, 0.02), s = size * (0.6 + 0.8 * rnd()), chance = rnd(), rise = lerp(high[0], high[1], rnd()), a = rnd() * Math.PI, u: Point = [Math.cos(a), 0, Math.sin(a)];
      this.from(p, 0);
      const c = ([[u, s], [[0, 1, 0], s * 1.5], [u, -s], [[0, 1, 0], -s * 1.5]] as const).map(([way, d], k) => this.point(plus(p, way, d), [-u[2], 0.4, u[0]], { part: [FIND.speck, k % 2, 0, 1], more: [chance, rise, 0, heave] }));
      this.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
  }
}

const MAKE: Record<FindName, (S: Plot, r: number) => void> = {
  /** Small moths that sleep with folded wings, close together in soft old down. */
  moths: (S, r) => {
    const { rnd } = S;
    S.bare(BED.earth, r);
    for (let i = 0; i < 46; i++) { const a = i * 2.4 + rnd(), d = r * 0.8 * Math.sqrt((i + 0.5) / 46), p = S.lay(Math.cos(a) * d, Math.sin(a) * d, 0.015); S.from(p, 0.1 + 0.3 * rnd()); if (i % 4 === 2) S.tuft(FIND.down, p, 0.06 + 0.02 * rnd(), 26, 0, 0.05); else S.tuft(FIND.blade, p, 0.06 + 0.03 * rnd(), 5, 0, 0.25); }
    for (let i = 0; i < 17; i++) {
      const a = i * 2.39996, d = r * 0.6 * Math.sqrt((i + 0.4) / 17), x = Math.cos(a) * d, z = Math.sin(a) * d, p = S.lay(x, z, 0.055), chance = (i + 0.5) / 17, yaw = a + 1.9 + (rnd() - 0.5) * 1.4;
      S.from(p, 0.1 + 0.4 * rnd());
      // Wings are laid out by the shader, which is told where on a wing each point is.
      const put = (u: number, v: number, along: number, side: number): number => S.point(p, [0, 1, 0], { part: [FIND.wing, along, side, 1], more: [chance, u, v, 0] }, [p[0], p[1], p[2]]);
      S.delay = yaw; // their own number: nothing about them grows
      const body = [put(0, 0.06, 0, 0), put(0.011, 0, 0, 0), put(0, -0.07, 0, 0), put(-0.011, 0, 0, 0)];
      S.index.push(body[0], body[1], body[2], body[0], body[2], body[3]);
      for (const [root, sweep, long, wide] of [[0.032, 0.075, 0.135, 0.03], [0, -0.004, 0.12, 0.027], [-0.03, -0.072, 0.1, 0.024]]) for (const side of [-1, 1]) {
        const c = [[0, 0], [0.4, 0.85], [0.78, 0.8], [1, 0.1], [0.82, -0.7], [0.42, -0.8]].map(([u, w]) => put(long * u, root + sweep * u ** 1.2 + wide * w, u, side));
        for (let k = 2; k < c.length; k++) S.index.push(c[0], c[k - 1], c[k]);
      }
    }
    S.crumbs(r, 44);
  },

  /** A whole forest that would fit under a hat: trees like those of the canyon, a hand high, around a pond. */
  grove: (S, r) => {
    const { rnd } = S, pond = { x: 0.2, z: -0.12, r: 0.15 }, taken: { x: number; z: number; r: number }[] = [{ ...pond, r: pond.r + 0.02 }];
    S.bare(BED.moss, r);
    S.from(S.lay(pond.x, pond.z), 0.05);
    S.sheet(2, 16, (t, k) => { const a = k * TAU, d = pond.r * Math.max(0.001, t) * (1 + 0.14 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 3)); return { p: S.lay(pond.x + Math.cos(a) * d, pond.z + Math.sin(a) * d * 0.8, 0.026 - 0.006 * t), n: [0, 1, 0], tag: { part: [FIND.water, t, 0, 1], more: [0.3, d, 0, 0] } }; });
    for (let count = 0, tries = 0; count < 25 && tries < 900; tries++) {
      const i = count;
      const a = rnd() * TAU, d = r * 0.84 * Math.sqrt(rnd()), x = Math.cos(a) * d, z = Math.sin(a) * d, type = i < 2 ? 0 : i % 5 === 1 ? 2 : i % 5 === 3 ? 1 : 0;
      const h = (i < 2 ? 0.3 - i * 0.04 : lerp(0.1, 0.2, rnd())) * (type === 2 ? 0.8 : 1), w = type === 2 ? 0.03 : h * 0.4;
      if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < (t.r + w) * 0.86)) continue;
      taken.push({ x, z, r: w });
      count++;
      const foot = S.lay(x, z, 0.01), lean = (rnd() - 0.5) * 0.12 * h, chance = rnd(), top: Point = [foot[0] + lean, foot[1] + h, foot[2] + lean * 0.6], far = Math.hypot(x, z);
      S.from(foot, 0.15 + 0.45 * (i / 25));
      S.stem(FIND.stem, [foot, plus(midway(foot, top, 0.5), [lean * 0.4, 0, 0]), top], 0.0085 + h * 0.03, 4, [chance, far, 0, 0]);
      if (type === 2) { S.leaf(FIND.cap, 4, (t) => plus(top, [lean * t, -h * 0.55 + h * 1.05 * t, 0]), (t) => 0.045 * Math.sin(Math.PI * clamp(0.05 + t * 0.95)) ** 0.8, unit([Math.cos(a), 0, Math.sin(a)]), 0.35, 1); continue; }
      const sides = type ? 6 : 9, ragged = Array.from({ length: sides }, () => 0.86 + 0.28 * rnd());
      S.sheet(2, sides, (t, k) => {
        const j = Math.round(k * sides) % sides, b = (j / sides) * TAU, e = Math.max(0.001, t) * w * (t > 0.9 ? ragged[j] : 1), fall = type ? 0.85 * w * t * t : 0.3 * w * t * t, n = unit([Math.cos(b) * t * (type ? 1.5 : 0.6), 1, Math.sin(b) * t * (type ? 1.5 : 0.6)]);
        return { p: [top[0] + Math.cos(b) * e, top[1] + 0.12 * w - fall, top[2] + Math.sin(b) * e], n, tag: { part: [FIND.cap, t, j / sides, 1], more: [chance, far, type, 0] } };
      });
      // Lanterns below some of the caps.
      if (type || i < 2) for (let l = 0; l < 3; l++) { const b = l * 2.1 + chance * 6, p: Point = [top[0] + Math.cos(b) * w * 0.66, top[1] - w * (type ? 0.72 : 0.32), top[2] + Math.sin(b) * w * 0.66]; S.drop(FIND.lamp, p, 0.0085, 0.011, 3, [chance, far, 0, 0]); }
    }
    for (let i = 0; i < 40; i++) { const a = rnd() * TAU, d = r * 0.9 * Math.sqrt(rnd()), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - pond.x, z - pond.z) < pond.r + 0.02) continue; const p = S.lay(x, z, 0.012); S.from(p, 0.5 * rnd()); S.tuft(FIND.blade, p, 0.03 + 0.02 * rnd(), 4, 0, 0.9); }
    S.crumbs(r, 46);
  },

  /** It has fallen long ago, and it is still warm. */
  star: (S, r) => {
    const { rnd } = S;
    S.bare(BED.glass, r, 6, 28);
    /** A long crystal with flat faces from `foot` along `way`. `main`: 1 for the large one. */
    const shard = (foot: Point, way: Point, long: number, wide: number, sides: number, main: number) => {
      const u = unit(cross(way, [0.31, 0.2, 0.93])), v = cross(way, u), chance = rnd(), rim = (k: number, t: number, w: number): Point => { const a = (k / sides) * TAU, e = w * (0.82 + 0.3 * Math.sin(k * 2.4 + chance * 6)); return plus(plus(plus(foot, way, long * t), u, Math.cos(a) * e), v, Math.sin(a) * e); };
      const low = Array.from({ length: sides }, (_, k) => rim(k, 0.2, wide)), high = Array.from({ length: sides }, (_, k) => rim(k, 0.66, wide * 0.8)), tip = plus(foot, way, long);
      const face = (a: Point, b: Point, c: Point, ta: number, tb: number, tc: number) => { const n = unit(cross(plus(b, a, -1), plus(c, a, -1))), put = (p: Point, t: number) => S.point(p, n, { part: [FIND.amber, t, 0, 1], more: [chance, main, 0, 0] }); S.index.push(put(a, ta), put(b, tb), put(c, tc)); };
      for (let k = 0; k < sides; k++) { const l = (k + 1) % sides; face(foot, low[l], low[k], 0, 0.2, 0.2); face(low[k], low[l], high[l], 0.2, 0.2, 0.66); face(low[k], high[l], high[k], 0.2, 0.66, 0.66); face(high[k], high[l], tip, 0.66, 0.66, 1); }
    };
    S.from([0, -0.12, 0], 0.15);
    shard([0.02, -0.06, 0.03], unit([-0.42, 1, -0.24]), 0.36, 0.088, 7, 1);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, d = 0.13 + 0.032 * i, p = S.lay(Math.cos(a) * d, Math.sin(a) * d, -0.015); S.from(plus(p, [0, -0.08, 0]), 0.2 + 0.3 * rnd()); shard(p, unit([Math.cos(a) * 0.7 + rnd() * 0.3, 0.75 + rnd() * 0.5, Math.sin(a) * 0.7]), 0.06 + 0.07 * rnd(), 0.016 + 0.014 * rnd(), 5, 0); }
    S.specks(34, () => { const a = rnd() * TAU, d = 0.3 * Math.sqrt(rnd()); return { x: Math.cos(a) * d, z: Math.sin(a) * d, heave: 0 }; }, [0.5, 1.5], 0.008);
    S.crumbs(r, 40);
  },

  /** One large flower. Its bud opens for two. */
  flower: (S, r) => {
    const { rnd } = S, H = 0.46;
    S.bare(BED.moss, r * 0.8, 3, 18);
    S.from([0, 0, 0], 0.1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rnd() * 0.3, out: Point = [Math.cos(a), 0, Math.sin(a)], l = 0.3 + 0.1 * rnd(), ground = S.lay(out[0] * l, out[2] * l)[1];
      S.leaf(FIND.leaf, 5, (t) => [out[0] * (0.02 + l * t), 0.02 + 0.15 * Math.sin(t * 2.5) + ground * t, out[2] * (0.02 + l * t)], (t) => 0.075 * Math.sin(Math.PI * clamp(0.06 + t * 0.94)) ** 0.7, [-out[2], 0, out[0]], 0.4, 0.75 + 0.25 * rnd());
    }
    const stalk = [0, 0.33, 0.66, 1].map((t): Point => [0.03 * Math.sin(t * 2.6), H * t, 0.02 * Math.sin(t * 3)]), heart = stalk[3];
    S.stem(FIND.stem, stalk, 0.017, 5, [0.2, 0, 1, 0]);
    // Outer and inner petals. In the bud they stand up and lie around each other.
    for (const [count, long, wide, low, spread, bud] of [[7, 0.25, 0.07, 0.005, 1, 0.052], [6, 0.18, 0.052, 0.03, 0.72, 0.036]]) for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (count === 6 ? 0.4 : 0), out: Point = [Math.cos(a), 0, Math.sin(a)], side: Point = [-out[2], 0, out[0]];
      const at = (t: number): Point => [heart[0] + out[0] * (0.012 + long * spread * Math.sin(t * 1.35)), heart[1] + low + long * (0.5 * t - 0.34 * t * t * spread + (1 - spread) * t), heart[2] + out[2] * (0.012 + long * spread * Math.sin(t * 1.35))];
      const closed = (t: number, k: number): Point => { const b = a + k * 1.0 * Math.sin(Math.PI * clamp(0.1 + t * 0.9)) + t * 0.9, d = bud * Math.sin(Math.PI * clamp(0.14 + t * 0.83)) + 0.003; return [heart[0] + Math.cos(b) * d, heart[1] - 0.004 + long * 0.86 * t, heart[2] + Math.sin(b) * d]; };
      S.leaf(FIND.petal, 5, at, (t) => wide * Math.sin(Math.PI * clamp(0.1 + t * 0.88)) ** 0.75, side, 0.5, count === 6 ? 1 : 0.9, closed);
    }
    for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 0.012 + 0.005 * i, tip: Point = [heart[0] + Math.cos(a) * d, heart[1] + 0.1 + 0.03 * rnd(), heart[2] + Math.sin(a) * d]; S.drop(FIND.lamp, tip, 0.0085, 0.013, 3, [rnd(), 0, 1, -1], [heart[0], heart[1] + 0.02, heart[2]]); }
    S.specks(24, () => { const a = rnd() * TAU, d = 0.12 * Math.sqrt(rnd()); return { x: heart[0] + Math.cos(a) * d, z: heart[2] + Math.sin(a) * d, heave: 0 }; }, [0.9, 1.7], 0.007);
    S.crumbs(r, 34);
  },

  /** Generations of grazers have rested here. The moss has kept their shape. */
  bed: (S, r) => {
    const { rnd } = S;
    S.bare(BED.moss, r, 6, 30);
    for (let i = 0; i < 230; i++) {
      const a = i * 2.39996, k = (i + 0.5) / 230, d = r * (0.6 + 0.4 * k), high = 0.02 + 0.15 * k * (0.35 + 0.8 * rnd()), l = 0.26 + 0.3 * rnd(), lift = (rnd() - 0.4) * 0.7, chance = rnd(), at = (t: number): Point => { const u = a + ((t - 0.5) * l) / d; return S.lay(Math.cos(u) * (d + 0.02 * Math.sin(t * 5)), Math.sin(u) * (d + 0.02 * Math.sin(t * 5)), high + lift * (t - 0.5) * 0.3); };
      S.from(at(0.5), 0.5 * rnd());
      S.blade(3, (t) => { const p = at(t); return { p, side: [0, 0.0062, 0], n: unit([p[0], 0.5, p[2]]) }; }, (t, across) => ({ part: [chance < 0.45 ? FIND.straw : FIND.blade, t, across, lerp(0.55, 1, k)], more: [chance, 0, 0, 0] }));
    }
    for (let i = 0; i < 48; i++) { const a = i * 2.4, d = r * 0.68 * Math.sqrt((i + 0.5) / 48), p = S.lay(Math.cos(a) * d, Math.sin(a) * d, 0.02); S.from(p, 0.4 * rnd()); S.tuft(i % 3 ? FIND.blade : FIND.down, p, i % 3 ? 0.08 : 0.07 + 0.04 * rnd(), i % 3 ? 6 : 34, i % 3 ? 1 : 0, i % 3 ? 0.3 : 0.05); }
    S.crumbs(r, 40);
  },

  /** It is too large for a grazer, and it has more toes. Rain has filled it. */
  print: (S, r) => {
    const { rnd } = S;
    S.bare(BED.mud, r, 6, 32);
    const pools: [x: number, z: number, long: number, wide: number, turn: number][] = [[0, 0.3, 0.46, 0.4, 0], [-0.56, -0.26, 0.27, 0.15, 0.62], [-0.2, -0.56, 0.29, 0.16, 0.2], [0.23, -0.55, 0.29, 0.16, -0.22], [0.58, -0.24, 0.26, 0.15, -0.64]];
    for (const [x0, z0, long, wide, turn] of pools) {
      const c = Math.cos(turn), s = Math.sin(turn), chance = rnd(), place = (a: number, e: number): [number, number] => { const u = Math.cos(a) * wide * e * (1 + 0.05 * Math.sin(a * 3 + chance * 6)), v = Math.sin(a) * long * e * (1 + (z0 < 0 ? 0.12 * -Math.sin(a) : 0)); return [x0 + u * c + v * s, z0 - u * s + v * c]; };
      S.from(S.lay(x0, z0), 0.2 + 0.25 * chance);
      S.sheet(3, 20, (t, k) => { const [x, z] = place(k * TAU, Math.max(0.001, t)); return { p: S.lay(x, z, 0.028), n: level(S, x, z), tag: { part: [FIND.water, t, 1, 1], more: [chance, Math.hypot(x, z), 0, 0] } }; });
      // Mud has welled up around it.
      S.sheet(4, 20, (t, k) => { const [x, z] = place(k * TAU, 1 + (t - 0.12) * 0.46 * (z0 < 0 ? 1.3 : 0.7) * (1 + 0.35 * Math.sin(k * 29 + chance * 9) * t)), [cx, cz] = place(k * TAU, 0), out = unit([x - cx, 0, z - cz]), h = Math.sin(Math.PI * clamp(t * 0.96 + 0.1)) ** 1.2; return { p: S.lay(x, z, 0.01 + 0.026 * h), n: unit(plus([0, 1, 0], out, (t - 0.42) * 0.9)), tag: { part: [FIND.soil, 0.3 + 0.5 * t, BED.mud, 0.75 + 0.25 * h], more: [0.5, Math.hypot(x, z), 1, 0] } }; });
    }
    S.crumbs(r, 48);
  },

  /** A low mound that rises and falls. */
  breath: (S, r) => {
    const { rnd } = S, H = 0.17, swell = (d: number) => (d < r ? 0.5 + 0.5 * Math.cos((Math.PI * d) / r) : 0), top = (x: number, z: number, high = 0): Point => S.lay(x, z, H * swell(Math.hypot(x, z)) + high);
    S.from([0, 0, 0]);
    S.sheet(7, 28, (t, k) => { const a = k * TAU, d = Math.max(0.001, t) * r * (1 + 0.05 * Math.sin(a * 5) * t), x = Math.cos(a) * d, z = Math.sin(a) * d, tilt = (0.5 * H * Math.PI * Math.sin((Math.PI * Math.min(d, r)) / r)) / r; return { p: top(x, z, 0.012 - 0.04 * t ** 6), n: unit(plus(S.up(x, z), [Math.cos(a), 0, Math.sin(a)], tilt)), tag: { part: [FIND.mound, t, k, 1], more: [0.5, d, 0, swell(d)] } }; });
    const pores: [number, number][] = [[0.06, 0.02], ...Array.from({ length: 6 }, (_, i): [number, number] => { const a = i * 1.047 + 0.3, d = r * (0.36 + 0.14 * (i % 2)); return [Math.cos(a) * d, Math.sin(a) * d]; })];
    for (const [x0, z0] of pores) { const chance = rnd(), w = 0.032 + 0.016 * chance; S.from(top(x0, z0), 0.3 + 0.3 * chance); S.sheet(3, 9, (t, k) => { const a = k * TAU, d = w * (0.35 + 1.3 * t), h = 0.045 * Math.sin(Math.PI * clamp(0.25 + 0.75 * t)); return { p: top(x0 + Math.cos(a) * d, z0 + Math.sin(a) * d, 0.012 + h - (t === 0 ? 0.03 : 0)), n: unit([Math.cos(a) * (t - 0.4), 0.8, Math.sin(a) * (t - 0.4)]), tag: { part: [FIND.lamp, t, k, 0.9], more: [chance, 0, 2, swell(Math.hypot(x0, z0))] } }; }); }
    for (let i = 0; i < 150; i++) { const a = i * 2.39996, d = r * 0.98 * Math.sqrt((i + 0.5) / 150), x = Math.cos(a) * d, z = Math.sin(a) * d; if (pores.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.075)) continue; const p = top(x, z, 0.008); S.from(p, 0.4 * rnd()); S.tuft(FIND.blade, p, 0.05 + 0.035 * rnd(), 5, 0, 0.7, swell(d)); }
    S.specks(26, () => { const [x, z] = pores[Math.floor(rnd() * pores.length)]; return { x: x + (rnd() - 0.5) * 0.03, z: z + (rnd() - 0.5) * 0.03, heave: swell(Math.hypot(x, z)) }; }, [0.5, 1.2], 0.0085);
    S.crumbs(r, 44);
  },
};
const midway = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const level = (S: Plot, x: number, z: number): Point => { const n = S.up(x, z); return unit([n[0] * 0.4, 1, n[2] * 0.4]); };

export interface FindParts { position: number[]; normal: number[]; part: number[]; more: number[]; base: number[]; index: number[]; /** Where each of them begins in the list of corners, and how many it has. */ ranges: Record<FindName, { start: number; count: number }> }

/** All of them, each around its own middle. */
export const shapeFinds = (finds: readonly Find[], ground: Ground): FindParts => {
  const all: FindParts = { position: [], normal: [], part: [], more: [], base: [], index: [], ranges: {} as FindParts['ranges'] };
  finds.forEach((f) => {
    const S = new Plot(f, ground, 4001 + FINDS.indexOf(f.name) * 97), first = all.position.length / 3, start = all.index.length;
    MAKE[f.name](S, f.r);
    for (const k of ['position', 'normal', 'part', 'more', 'base'] as const) for (const v of S[k]) all[k].push(v);
    for (const i of S.index) all.index.push(i + first);
    all.ranges[f.name] = { start, count: S.index.length };
  });
  return all;
};
