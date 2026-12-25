// What guests leave in a garden: first a trace, later a nest. Everything is made of small pieces that lie on the ground where
// they belong, and all of it is drawn as one mesh, which is made anew whenever something has changed.
import { random } from '../world/noise.ts';
import type { Guest } from '../world/guests.ts';
import { clamp, cross, lerp, plus, Sculpture, unit, type Four, type Point } from './sculpt.ts';

export const SIGN = { print: 0, slime: 1, down: 2, dust: 3, silk: 4, pearl: 5, straw: 6, leaf: 7, petal: 8, dark: 9, bare: 10 };

/** One guest's trace or nest. `at`: its middle, on the ground. */
export interface Sign { guest: Guest; nest: boolean; at: { x: number; y: number; z: number } }
/** Half of its width in metres, for pictures and for the grass that lies flat around it. */
export const reachOf = ({ guest, nest }: Pick<Sign, 'guest' | 'nest'>): number => nest ? { moths: 0.3, snail: 0.16, tumbler: 0.34, bloomtail: 0.32 }[guest] : { moths: 0.4, snail: 0.7, tumbler: 0.45, bloomtail: 0.5 }[guest];

const luck = (at: Sign['at']) => random(Math.abs(Math.round(at.x * 97 + at.z * 389)) + 11);
/** A place in front of the door of a bloomtail's nest. */
export const doorOf = (at: Sign['at']): { x: number; z: number } => { const a = luck(at)() * 6.283; return { x: at.x + Math.cos(a), z: at.z + Math.sin(a) }; };

/** Places on the ground around the middle of a sign. */
class Bed {
  readonly S: Sculpture;
  readonly rnd: () => number;
  private readonly sign: Sign;
  private readonly origin: Point;
  private readonly ground: (x: number, z: number) => number;

  constructor(S: Sculpture, sign: Sign, origin: Point, ground: (x: number, z: number) => number) {
    this.S = S; this.sign = sign; this.origin = origin; this.ground = ground;
    // The same place always gets the same nest.
    this.rnd = luck(sign.at);
  }

  /** A point `high` above the ground, `x` and `z` away from the middle. */
  lay(x: number, z: number, high = 0): Point {
    const { at } = this.sign, [ox, oy, oz] = this.origin;
    return [at.x + x - ox, this.ground(at.x + x, at.z + z) + high - oy, at.z + z - oz];
  }

  /** Which way is up there. */
  up(x: number, z: number): Point {
    const e = 0.12, a = this.lay(x - e, z), b = this.lay(x + e, z), c = this.lay(x, z - e), d = this.lay(x, z + e);
    return unit([-(b[1] - a[1]) / (2 * e), 1, -(d[1] - c[1]) / (2 * e)]);
  }

  /** A flat round mark: `long` ahead and `wide` across. */
  mark(kind: number, x: number, z: number, yaw: number, long: number, wide: number, sides = 6): void {
    const { S } = this, n = this.up(x, z), chance = this.rnd(), c = Math.cos(yaw), s = Math.sin(yaw), middle = S.point(this.lay(x, z, 0.014), n, { part: [kind, 0, 0, 1], more: [chance, 0, 0, 0] });
    const rim = Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2, u = Math.cos(a) * wide, v = Math.sin(a) * long; return S.point(this.lay(x + u * c - v * s, z - u * s - v * c, 0.011), n, { part: [kind, 1, 0, 1], more: [chance, 0, 0, 0] }); });
    rim.forEach((r, i) => S.index.push(middle, r, rim[(i + 1) % sides]));
  }

  /** A patch of soft bare ground, in which feet leave their marks. It is ragged at its edge. */
  bare(yaw: number, long: number, wide: number): void {
    const { S, rnd } = this, c = Math.cos(yaw), s = Math.sin(yaw), sides = 18, ragged = Array.from({ length: sides }, () => 0.75 + 0.5 * rnd());
    S.sheet(4, sides, (t, k) => {
      const i = Math.round(k * sides) % sides, a = (i / sides) * Math.PI * 2, r = Math.max(0.001, t) * lerp(1, ragged[i], t), u = Math.cos(a) * wide * r, v = Math.sin(a) * long * r, x = u * c - v * s, z = -u * s - v * c;
      return { p: this.lay(x, z, 0.007 - 0.012 * t ** 4), n: this.up(x, z), tag: { part: [SIGN.bare, t, 0, 1], more: [0.5, 0, 0, 0] } };
    });
  }

  /** The print of a small paw: a pad and its toes. */
  paw(x: number, z: number, yaw: number, size: number, toes = 4): void {
    this.mark(SIGN.print, x, z, yaw, size * 0.8, size * 0.9);
    for (let i = 0; i < toes; i++) { const a = yaw + ((i - (toes - 1) / 2) / toes) * -1.9, r = size * 1.75; this.mark(SIGN.print, x - Math.sin(a) * r, z - Math.cos(a) * r, a, size * 0.5, size * 0.34, 5); }
  }

  /** A tuft of down: soft blades from one point. */
  tuft(p: Point, size: number, blades: number, lie = 0.35): void {
    const { S, rnd } = this;
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2 + rnd() * 0.8, l = size * (0.7 + 0.6 * rnd()), way: Point = [Math.cos(a), lie + rnd() * 0.6, Math.sin(a)], side = unit(cross(way, [0, 1, 0])), w = l * 0.25, chance = rnd();
      S.blade(2, (t) => ({ p: plus(plus(p, unit(way), l * t), [0, 1, 0], l * 0.22 * Math.sin(t * Math.PI)), side: [side[0] * w * Math.sin(Math.PI * (0.25 + 0.75 * t)), side[1] * w, side[2] * w * Math.sin(Math.PI * (0.25 + 0.75 * t))], n: unit([way[0] * 0.4, 1, way[2] * 0.4]) }), (t, across) => ({ part: [SIGN.down, t, across, lerp(0.65, 1, t)], more: [chance, 0, 0, 0] }));
    }
  }

  /** A leaf or a petal from `p` along `way`. `bites`: where something has eaten from it, 0..1 along its edge. */
  leaf(kind: number, p: Point, way: Point, up: Point, long: number, wide: number, bend: number, shade = 1, bites: readonly number[] = []): void {
    const { S } = this, chance = this.rnd(), side = unit(cross(way, up)), rows = bites.length ? 14 : 4;
    S.sheet(rows, 2, (t, k) => {
      const across = k * 2 - 1, eaten = bites.reduce((most, b, i) => Math.max(most, (i % 2 ? -across : across) > 0.5 ? 1 - Math.abs(t - b) / 0.11 : 0), 0), w = wide * Math.sin(Math.PI * clamp(0.06 + t * 0.94)) ** 0.8 * (1 - 0.75 * Math.sqrt(Math.max(0, eaten)));
      const q = plus(plus(plus(p, way, long * t), side, w * across), up, bend * long * Math.sin(t * Math.PI * 0.8) + across * across * wide * 0.25);
      return { p: q, n: unit(plus(up, side, -across * 0.35)), tag: { part: [kind, t, across, shade], more: [chance, 0, 0, 0] } };
    });
  }

  /** Something round: `r` wide and `high` tall, standing or hanging at `p`. `hang`: how much it swings. */
  drop(kind: number, p: Point, r: number, high: number, fine: number, hang = 0, more: Four = [this.rnd(), 0, 0, 0]): void {
    this.S.sheet(fine, fine + 1, (t, k) => {
      const a = t * Math.PI, b = k * Math.PI * 2, taper = 1 - 0.3 * (1 - t) * (hang ? 1 : 0), n: Point = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      return { p: plus(p, [n[0] * r * taper, n[1] * high, n[2] * r * taper]), n, tag: { part: [kind, t, k, 1], more: [more[0], hang, more[2], more[3]] } };
    });
  }

  /** A thin line through some points. */
  line(kind: number, points: readonly Point[], r: number, hang: readonly number[] = []): void {
    const last = points.length - 1, chance = this.rnd();
    this.S.sheet(last, 3, (t, k) => {
      const i = Math.round(t * last), way = unit(plus(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)], -1)), a = k * Math.PI * 2, u = unit(cross(way, [0.3, 0.1, 0.95])), w = cross(way, u), n = unit(plus([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], w, Math.sin(a)));
      return { p: plus(points[i], n, r * (1 - 0.6 * t)), n, tag: { part: [kind, t, k * 2 - 1, 0.8], more: [chance, hang[i] ?? 0, 0, 0] } };
    });
  }
}

type Make = (bed: Bed) => void;
const TRACE: Record<Guest, Make> = {
  /** Dust from many wings, and one wing that somebody has lost. */
  moths: (b) => {
    const { S, rnd } = b;
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.283, r = 0.1 + 0.5 * Math.sqrt(rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.009 + 0.012 * rnd(), t = rnd() * 6.283, p = b.lay(x, z, 0.02 + 0.03 * rnd()), n = unit([rnd() - 0.5, 1, rnd() - 0.5]), u = unit(cross(n, [Math.cos(t), 0, Math.sin(t)])), w = cross(n, u), chance = rnd();
      const c = [plus(p, u, s), plus(p, w, s * 0.7), plus(p, u, -s), plus(p, w, -s * 0.7)].map((q) => S.point(q, n, { part: [SIGN.dust, 0, 0, 1], more: [chance, 0, 0, 0] }));
      S.index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    }
    const a = rnd() * 6.283, way = unit([Math.cos(a), 0.12, Math.sin(a)]);
    b.leaf(SIGN.dust, b.lay(Math.cos(a + 1) * 0.3, Math.sin(a + 1) * 0.3, 0.03), way, unit([0.1, 1, 0.1]), 0.22, 0.05, 0.05);
  },
  /** A silver trail that winds between the reeds. */
  snail: (b) => {
    const turn = b.rnd() * 6.283, c = Math.cos(turn), s = Math.sin(turn), at = (t: number): [number, number] => { const u = (t - 0.5) * 2.1, v = 0.24 * Math.sin(t * 7.2) + 0.1 * Math.sin(t * 15 + 1); return [u * c - v * s, u * s + v * c]; };
    b.S.sheet(44, 2, (t, k) => { const [x, z] = at(t), [x1, z1] = at(t + 0.01), l = Math.hypot(x1 - x, z1 - z) || 1, w = (k * 2 - 1) * 0.03 * Math.sin(Math.PI * clamp(0.04 + t * 0.92)) ** 0.4; return { p: b.lay(x - ((z1 - z) / l) * w, z + ((x1 - x) / l) * w, 0.013), n: b.up(x, z), tag: { part: [SIGN.slime, t, k * 2 - 1, 1], more: [0.5, 0, 0, 0] } }; });
  },
  /** Tufts of down, and the marks of short hops. */
  tumbler: (b) => {
    const { rnd } = b, turn = rnd() * 6.283;
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + rnd(), r = 0.08 + 0.4 * Math.sqrt((i + rnd()) / 9); b.tuft(b.lay(Math.cos(a) * r, Math.sin(a) * r, 0.015), 0.055 + 0.035 * rnd(), 6); }
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) { const d = (i - 1.5) * 0.34, x = -Math.sin(turn) * d + Math.cos(turn) * side * 0.055, z = -Math.cos(turn) * d - Math.sin(turn) * side * 0.055; b.mark(SIGN.print, x, z, turn, 0.05, 0.022); }
  },
  /** Small paws in two rows, a leaf with bites in it, and a petal that belongs to no plant around. */
  bloomtail: (b) => {
    const { rnd } = b, turn = rnd() * 6.283, c = Math.cos(turn), s = Math.sin(turn);
    b.bare(turn, 0.62, 0.2);
    for (let i = 0; i < 8; i++) { const d = (i - 3.5) * 0.14, side = (i % 2 ? 1 : -1) * 0.062 + 0.035 * Math.sin(i * 0.8); b.paw(-s * d + c * side, -c * d - s * side, turn - 0.1 * Math.cos(i * 0.8), 0.023); }
    const a = turn + 0.35, x = Math.cos(a) * 0.3, z = -Math.sin(a) * 0.3;
    b.leaf(SIGN.leaf, b.lay(x, z, 0.025), unit([Math.cos(a - 0.7), 0.08, Math.sin(a - 0.7)]), unit([0.12, 1, -0.1]), 0.24, 0.055, 0.09, 1, [0.36, 0.52, 0.62, 0.8]);
    b.leaf(SIGN.petal, b.lay(-x * 0.9, -z * 0.8, 0.02), unit([Math.cos(a + 2), 0.1, Math.sin(a + 2)]), unit([-0.1, 1, 0.1]), 0.12, 0.036, 0.16);
  },
};
const NEST: Record<Guest, Make> = {
  /** Thin stalks that bend over, with a cocoon at the end of each. */
  moths: (b) => {
    const { rnd } = b, turn = rnd() * 6.283;
    for (let i = 0; i < 5; i++) {
      const a = turn + i * 1.2566 + (rnd() - 0.5) * 0.5, r = 0.2 + 0.07 * rnd(), x = Math.cos(a) * r, z = Math.sin(a) * r, high = 0.36 + 0.17 * rnd(), out = 0.12 + 0.05 * rnd(), [fx, fy, fz] = b.lay(x, z), dx = Math.cos(a + 0.6), dz = Math.sin(a + 0.6), bow = (u: number, v: number): Point => [fx + dx * u, fy + v, fz + dz * u];
      b.line(SIGN.straw, [bow(0, -0.02), bow(-0.012, high * 0.4), bow(-0.004, high * 0.75), bow(out * 0.3, high * 0.97), bow(out * 0.7, high), bow(out, high * 0.93)], 0.006);
      const l = 0.035 + 0.03 * rnd(), size = 0.03 + 0.008 * rnd(), tip = bow(out, high * 0.93);
      b.line(SIGN.silk, [tip, plus(tip, [0, -l, 0])], 0.0018, [0, 0.4]);
      b.drop(SIGN.silk, plus(tip, [0, -l - size * 1.6, 0]), size, size * 1.7, 7, 1);
    }
  },
  /** Pearls of glass in a coil, each with a spark in it. */
  snail: (b) => {
    const { rnd } = b;
    for (let i = 0; i < 11; i++) { const a = i * 0.98 + 0.4, r = 0.018 + i * 0.0115, size = 0.024 + 0.006 * Math.sin(i * 0.5) + 0.003 * rnd(); b.drop(SIGN.pearl, b.lay(Math.cos(a) * r, Math.sin(a) * r, size * 0.75 + (i < 3 ? 0.012 : 0)), size, size, 7); }
  },
  /** A bowl of straw, lined with down. */
  tumbler: (b) => {
    const { S, rnd } = b, R = 0.29;
    for (let i = 0; i < 84; i++) {
      const a = i * 2.39996, k = (i + 0.5) / 84, r = R * (0.72 + 0.34 * k), high = 0.02 + 0.13 * k * (0.75 + 0.5 * rnd()), l = 0.14 + 0.08 * rnd(), lift = (rnd() - 0.4) * 0.5, at = (t: number): Point => { const u = a + ((t - 0.5) * l) / r; return b.lay(Math.cos(u) * (r + 0.012 * Math.sin(t * 5)), Math.sin(u) * r, high + (t - 0.5) * l * lift); }, chance = rnd();
      S.blade(3, (t) => { const p = at(t); return { p, side: [0, 0.007, 0], n: unit([p[0] - b.lay(0, 0)[0], 0.25, p[2] - b.lay(0, 0)[2]]) }; }, (t, across) => ({ part: [SIGN.straw, t, across, lerp(0.45, 1, k)], more: [chance, 0, 0, 0] }));
    }
    for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 0.21 * Math.sqrt((i + 0.5) / 30); b.tuft(b.lay(Math.cos(a) * r, Math.sin(a) * r, 0.025 + r * 0.25), 0.07, 6, 0.4); }
  },
  /** A round hut of leaves with a dark door, and some seeds put by in front of it. */
  bloomtail: (b) => {
    const { S, rnd } = b, door = rnd() * 6.283, R = 0.25, H = 0.31, away = (a: number) => Math.abs(((a - door) % 6.283 + 9.425) % 6.283 - 3.1416);
    S.sheet(5, 12, (t, k) => { const a = k * Math.PI * 2, u = t * 1.45, n: Point = [Math.cos(a) * Math.cos(u), Math.sin(u), Math.sin(a) * Math.cos(u)]; return { p: b.lay(n[0] * R * 0.86, n[2] * R * 0.86, n[1] * H * 0.86), n, tag: { part: [SIGN.dark, t, k, 1], more: [0, 0, 0, 0] } }; });
    for (const [row, count, base, long] of [[0, 13, 0.02, 0.2], [1, 11, 0.36, 0.19], [2, 8, 0.78, 0.17]]) for (let i = 0; i < count; i++) {
      const a = ((i + row * 0.5) / count) * Math.PI * 2 + (rnd() - 0.5) * 0.12, u = base + (rnd() - 0.5) * 0.06, off = away(a);
      if (row < 2 && off < (row ? 0.3 : 0.48)) continue; // the door
      const n: Point = [Math.cos(a) * Math.cos(u), Math.sin(u), Math.sin(a) * Math.cos(u)], p = b.lay(n[0] * R, n[2] * R, n[1] * H + 0.01), rise = unit([-Math.cos(a) * Math.sin(u + 0.25), Math.cos(u + 0.25), -Math.sin(a) * Math.sin(u + 0.25)]);
      b.leaf(SIGN.leaf, p, rise, n, long, 0.066, 0.1, 0.62 + 0.14 * row + 0.1 * rnd());
    }
    // The tips of the last leaves stand up like a tuft.
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.4; b.leaf(SIGN.leaf, b.lay(Math.cos(a) * 0.02, Math.sin(a) * 0.02, H * 0.93), unit([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), unit([-Math.cos(a), 0.5, -Math.sin(a)]), 0.11, 0.022, 0.1, 0.95); }
    for (let i = 0; i < 5; i++) { const a = door + (i - 2) * 0.24, r = R + 0.07 + 0.035 * ((i * 2) % 3); b.drop(SIGN.pearl, b.lay(Math.cos(a) * r, Math.sin(a) * r, 0.014), 0.014, 0.016, 5, 0, [0.9, 0, 0, 0]); }
    for (let i = 0; i < 2; i++) { const a = door + (i ? -0.75 : 0.7), way = a + 1.9; b.leaf(SIGN.petal, b.lay(Math.cos(a) * (R + 0.07), Math.sin(a) * (R + 0.07), 0.015), unit([Math.cos(way), 0.1, Math.sin(way)]), [0, 1, 0], 0.11, 0.034, 0.14); }
  },
};

/** Puts all signs into one sculpture. `origin`: the point that everything is measured from. */
export const layOut = (signs: readonly Sign[], origin: Point, ground: (sign: Sign) => (x: number, z: number) => number): Sculpture => {
  const S = new Sculpture();
  for (const s of signs) (s.nest ? NEST : TRACE)[s.guest](new Bed(S, s, origin, ground(s)));
  return S;
};
