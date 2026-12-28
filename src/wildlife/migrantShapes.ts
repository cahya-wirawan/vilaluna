// The shapes of the four animals that come for one season only. All of them face -Z.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { random } from '../world/noise.ts';
import { ball, cast, clamp, cross, lerp, limb, melt, openness, plus, Sculpture, slope, smooth, unit, type Field, type Four, type Point, type Tag } from './sculpt.ts';

/** What a point belongs to: `aPart` begins with one of these, followed by along, across and how open it lies. */
export const MIGRANT = { skin: 0, tuft: 1, wing: 2, eye: 3, ribbon: 4, limb: 5, crest: 6, mound: 7 };
export type Migrant = 'whirlet' | 'thrum' | 'keeper' | 'frostwing';
type Eyes = { at: Point; radius: number };
/** One of the two eyes of each kind. */
export const MIGRANT_EYES: Record<Migrant, Eyes> = {
  whirlet: { at: [0.062, 0.05, -0.205], radius: 0.036 },
  thrum: { at: [0.115, 0.075, -0.4], radius: 0.07 },
  keeper: { at: [0.062, 1.012, -0.082], radius: 0.034 },
  frostwing: { at: [0.045, 0.028, -0.275], radius: 0.026 },
};
/** Around which points their heads turn. */
export const MIGRANT_NECKS: Record<Migrant, Point> = { whirlet: [0, 0.02, -0.12], thrum: [0, 0.03, -0.24], keeper: [0, 0.93, 0], frostwing: [0, 0.01, -0.2] };

const tag = (kind: number, along: number, across: number, shade: number, more: Four = [0, 0, 0, 0.5]): Tag => ({ part: [kind, along, across, shade], more });
const line = (from: Point, to: Point, at: number[]): Point[] => at.map((t) => [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)]);

/** Down on a body: small kites that lie along `way`. */
const fur = (S: Sculpture, body: Field, middle: (high: Point) => Point, count: number, rnd: () => number, o: { long: number; wide: number; way: (root: Point) => Point; skip?: (root: Point) => boolean; short?: (root: Point) => number }): void => {
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, k = Math.sqrt(1 - y * y), d: Point = [Math.cos(a) * k, Math.sin(a) * k, y], root = cast(body, middle(d), d, 0.9);
    if (o.skip?.(root)) continue;
    const n = slope(body, root), aim = o.way(root), dot = aim[0] * n[0] + aim[1] * n[1] + aim[2] * n[2], way = unit(plus(plus(aim, n, -dot), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.45)), side = unit(cross(way, n)), chance = rnd(), short = o.short?.(root) ?? 1, long = o.long * lerp(0.75, 1.25, rnd()) * short, wide = o.wide * lerp(0.8, 1.2, rnd()) * (0.5 + 0.5 * short), rise = lerp(0.18, 0.34, rnd()), shade = clamp(0.5 + 0.28 * n[1] + 0.4 * openness(body, root, n, 0.06));
    const mid = plus(plus(root, way, long * 0.45), n, long * rise), tip = plus(plus(root, way, long), n, long * rise * 1.1), soft = unit(plus(n, way, 0.2)), t = (along: number, across: number, dark: number) => tag(MIGRANT.tuft, along, across, shade * dark, [0, 0, 0, chance]);
    const p = S.point(plus(root, n, -0.015), soft, t(0, 0, 0.6)), q = S.point(plus(mid, side, -wide), soft, t(0.5, -1, 0.9)), r = S.point(plus(mid, side, wide), soft, t(0.5, 1, 0.9)), e = S.point(tip, soft, t(1, 0, 1));
    S.index.push(p, q, r, q, e, r);
  }
};

const eyes = (S: Sculpture, who: Migrant, fine: boolean): void => {
  const { at, radius: r } = MIGRANT_EYES[who];
  for (const s of [-1, 1]) { const c: Point = [s * at[0], at[1], at[2]]; S.wrap(ball(c, [r, r, r]), (fine ? [-0.62, 0, 0.62] : [0]).map((k) => plus(c, [0, k * r, 0])).concat(fine ? [] : [plus(c, [0, 0.4 * r, 0])]), fine ? 9 : 5, () => tag(MIGRANT.eye, 0, s, 1)); }
};

/** A wing from its root to its tip. `edge`: the front and the back edge at a share of its length, as x along the wing and z. `which`: 0 for the front pair, 1 for the one behind. */
const wing = (S: Sculpture, root: Point, rows: number, columns: number, which: number, edge: (t: number) => { x: number; front: number; back: number; lift?: number }): void => {
  for (const s of [-1, 1]) S.sheet(rows, columns, (t, u) => {
    const e = edge(t), z = lerp(e.front, e.back, u), bow = Math.sin(u * Math.PI) * 0.03 * Math.sin(t * Math.PI);
    return { p: [root[0] * s + s * e.x, root[1] + (e.lift ?? 0) + bow, root[2] + z], n: [0, 1, 0], tag: tag(MIGRANT.wing, t, u * 2 - 1, 1, [s, which, e.x, 0.5]) };
  });
};

/** A drop with round ears of feather, two pairs of wings like petals, and five long ribbons. About 0.5 long without them. */
const whirlet = (fine: boolean): Sculpture => {
  const S = new Sculpture(), rnd = random(7211), body = melt([
    { blend: 0.09, field: ball([0, 0, 0], [0.085, 0.08, 0.16]) }, { blend: 0.09, field: ball([0, 0.035, -0.165], [0.083, 0.078, 0.088]) }, { blend: 0.08, field: limb([0, 0, 0.08], [0, 0.012, 0.25], 0.05, 0.012) },
    { blend: 0.03, field: ball([0, 0.012, -0.25], [0.022, 0.018, 0.03]) },
  ]);
  S.wrap(body, line([0, 0.03, -0.21], [0, 0.01, 0.23], fine ? [0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 1] : [0, 0.25, 0.6, 1]), fine ? 10 : 6, (p, along, _r, n) => tag(MIGRANT.skin, along, 0, openness(body, p, n, 0.05)), { most: 0.4 });
  eyes(S, 'whirlet', fine);
  // The front wing is a petal with a soft point, the one behind it is rounder.
  wing(S, [0.045, 0.045, -0.06], fine ? 7 : 3, fine ? 4 : 2, 0, (t) => ({ x: 0.47 * t, front: -0.02 - 0.13 * Math.sin(t * Math.PI * 0.62) + 0.12 * t * t, back: 0.03 + 0.15 * Math.sin(Math.PI * clamp(t * 0.9 + 0.06)) ** 0.8 + 0.02 * t }));
  wing(S, [0.04, 0.03, 0.05], fine ? 6 : 3, fine ? 4 : 2, 1, (t) => ({ x: 0.3 * t, front: 0.02 - 0.05 * Math.sin(t * Math.PI), back: 0.04 + 0.2 * Math.sin(Math.PI * clamp(t * 0.8 + 0.12)) ** 0.7 }));
  // Ears like feathers.
  for (const s of [-1, 1]) for (const k of fine ? [0, 1] : [0]) S.blade(fine ? 4 : 2, (t) => ({ p: [s * (0.05 + (0.09 + k * 0.05) * t), 0.095 + (0.15 - k * 0.05) * t - 0.05 * t * t, -0.165 + (0.12 + k * 0.05) * t * t], side: [0.02 * Math.sin(Math.PI * clamp(0.15 + t * 0.8)), 0, 0.012], n: unit([s * 0.4, 0.4, -0.7]) }), (t, across) => tag(MIGRANT.crest, t, across, 1, [s, k, 0, 0.5]));
  // Ribbons. The shader lets them fly behind, and lays them out like a star on the water.
  for (let r = 0; r < 5; r++) { const off = (r - 2) / 2, long = [1.5, 1.95, 2.3, 2.05, 1.4][r]; S.sheet(fine ? 18 : 6, 1, (t, u) => ({ p: [off * 0.02 + (u - 0.5) * 0.05 * Math.sin(Math.PI * clamp(0.12 + t * 0.85)) ** 0.7, 0.01, 0.22 + long * t], n: [0, 1, 0], tag: tag(MIGRANT.ribbon, t, u * 2 - 1, 1, [off, long, 0, (r * 0.37 + 0.1) % 1]) })); }
  if (fine) fur(S, body, (d) => [0, d[2] < 0 ? 0.03 : 0.01, clamp(d[2] * 0.16, -0.16, 0.12)], 190, rnd, { long: 0.055, wide: 0.0075, way: () => [0, -0.1, 1], skip: (p) => p[2] > 0.18 || Math.hypot(Math.abs(p[0]) - 0.062, p[1] - 0.05, p[2] + 0.205) < 0.045 || p[2] < -0.235, short: (p) => (p[2] < -0.16 ? 0.6 : 1) });
  return S;
};

/** A big ball of fur with a round face, short feelers and four clear wings. About 0.95 long. */
const thrum = (fine: boolean): Sculpture => {
  const S = new Sculpture(), rnd = random(7223), body = melt([
    { blend: 0.12, field: ball([0, 0, 0.08], [0.29, 0.28, 0.34]) }, { blend: 0.1, field: ball([0, 0.05, -0.17], [0.23, 0.22, 0.17]) }, { blend: 0.08, field: ball([0, 0.03, -0.33], [0.165, 0.16, 0.13]) },
    ...[-1, 1].map((s) => ({ blend: 0.05, field: ball([s * 0.06, -0.035, -0.425], [0.05, 0.042, 0.045]) })),
  ]);
  S.wrap(body, line([0, 0.03, -0.38], [0, 0, 0.3], fine ? [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1] : [0, 0.33, 0.66, 1]), fine ? 12 : 7, (p, along, _r, n) => tag(MIGRANT.skin, along, 0, openness(body, p, n, 0.07)), { most: 0.6 });
  eyes(S, 'thrum', fine);
  wing(S, [0.1, 0.24, -0.12], fine ? 6 : 3, fine ? 3 : 2, 0, (t) => ({ x: 0.62 * t, front: -0.03 - 0.06 * Math.sin(t * Math.PI) + 0.16 * t, back: 0.03 + 0.2 * Math.sin(Math.PI * clamp(0.1 + t * 0.84)) ** 0.8 + 0.14 * t, lift: 0.1 * t }));
  wing(S, [0.1, 0.22, 0.02], fine ? 5 : 2, fine ? 3 : 1, 1, (t) => ({ x: 0.42 * t, front: 0.01 + 0.12 * t, back: 0.05 + 0.18 * Math.sin(Math.PI * clamp(0.12 + t * 0.8)) ** 0.8 + 0.12 * t, lift: 0.05 * t }));
  for (const s of [-1, 1]) {
    const from: Point = [s * 0.055, 0.16, -0.4], mid: Point = [s * 0.12, 0.3, -0.5], tip: Point = [s * 0.2, 0.31, -0.6];
    S.wrap(melt([{ blend: 0.02, field: limb(from, mid, 0.012, 0.009) }, { blend: 0.02, field: limb(mid, tip, 0.009, 0.012) }, { blend: 0.02, field: ball(tip, [0.022, 0.022, 0.022]) }]), fine ? [from, line(from, mid, [0.5])[0], mid, line(mid, tip, [0.5])[0], tip] : [from, mid, tip], fine ? 5 : 3, (_p, along) => tag(MIGRANT.limb, along, 0, 1, [s, 1, 0, 0.5]), { most: 0.1 });
    // Legs with a knee, drawn in while it flies.
    if (fine) for (const k of [0, 1, 2]) { const hip: Point = [s * 0.13, -0.19, -0.16 + k * 0.14], knee: Point = [s * 0.2, -0.3, -0.19 + k * 0.17], foot: Point = [s * 0.17, -0.42, -0.2 + k * 0.2]; S.wrap(melt([{ blend: 0.02, field: limb(hip, knee, 0.026, 0.018) }, { blend: 0.02, field: limb(knee, foot, 0.018, 0.02) }]), [hip, knee, foot], 5, (_p, along) => tag(MIGRANT.limb, along, 0, 0.7, [s, 0, k / 2, 0.5]), { most: 0.1 }); }
  }
  const face = (p: Point) => smooth(0.15, 0.06, Math.hypot(Math.abs(p[0]) - 0.115, p[1] - 0.075, p[2] + 0.4));
  fur(S, body, (d) => [0, 0.02, clamp(d[2] * 0.3 - 0.02, -0.3, 0.2)], fine ? 760 : 90, rnd, { long: fine ? 0.13 : 0.2, wide: fine ? 0.0125 : 0.045, way: (p) => (p[2] < -0.34 ? [p[0], p[1] * 0.6, 0.5] : [0, -0.25, 1]), skip: (p) => Math.hypot(Math.abs(p[0]) - 0.115, p[1] - 0.075, p[2] + 0.4) < 0.085 || (p[2] < -0.42 && p[1] < 0.03), short: (p) => lerp(1, 0.4, Math.max(face(p), smooth(-0.3, -0.42, p[2]))) });
  return S;
};

/** A neck like a reed, a small head with a seed-shaped nose, and a crest like an umbel. As high as 1 when it stands up. */
const keeper = (fine: boolean): Sculpture => {
  const S = new Sculpture(), rnd = random(7229), at = (t: number): Point => [0, t, 0.03 * Math.sin(t * Math.PI)], stem = [0, 0.16, 0.34, 0.54, 0.74, 0.94];
  const body = melt([
    ...stem.slice(1).map((t, i) => ({ blend: 0.03, field: limb(at(stem[i]), at(t), lerp(0.062, 0.034, stem[i]), lerp(0.062, 0.034, t)) })), { blend: 0.02, field: limb([0, -0.5, 0], [0, 0, 0], 0.06, 0.062) },
    { blend: 0.05, field: ball([0, 1.0, -0.035], [0.07, 0.066, 0.085]) }, { blend: 0.035, field: ball([0, 0.985, -0.13], [0.03, 0.025, 0.05]) },
  ]);
  const neck = line([0, -0.45, 0], [0, 0, 0], [0, 0.6]).concat((fine ? [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95, 1.01] : [0, 0.25, 0.5, 0.75, 0.93, 1.01]).map((t): Point => (t > 0.94 ? [0, t, -0.03] : at(t))));
  S.wrap(body, neck, fine ? 9 : 5, (p, _a, _r, n) => tag(MIGRANT.skin, clamp(p[1]), 0, openness(body, p, n, 0.05)), { most: 0.3, open: [true, false] });
  if (fine) S.wrap(ball([0, 0.985, -0.14], [0.026, 0.021, 0.052]), [[0, 0.985, -0.165], [0, 0.985, -0.13]], 6, (_p, along) => tag(MIGRANT.limb, along, 0, 1, [0, 0, 0, 0.5]));
  eyes(S, 'keeper', fine);
  // The crest: thin stalks with a soft tuft at the end. The shader lays them on its back, or spreads them.
  const rays = fine ? 9 : 5;
  for (let i = 0; i < rays; i++) {
    const a = ((i / (rays - 1)) * 2 - 1) * 1.15, long = 0.25 * (1 - 0.22 * Math.abs(a) / 1.15) * lerp(0.92, 1.08, rnd()), way: Point = [Math.sin(a) * 0.9, Math.cos(a), 0.12], from: Point = [Math.sin(a) * 0.03, 1.05, 0], side = unit(cross(way, [0, 0, 1])), chance = rnd();
    S.blade(fine ? 5 : 2, (t) => ({ p: plus(from, way, long * t), side: plus([0, 0, 0], side, t < 0.55 ? 0.006 : 0.03 * Math.sin(Math.PI * clamp((t - 0.5) / 0.55))), n: [0, 0.2, -1] }), (t, across) => tag(MIGRANT.crest, t, across, 1, [Math.sin(a), Math.cos(a), long, chance]));
  }
  // A ring of moss around the hole.
  const M = fine ? 14 : 8;
  S.sheet(M, fine ? 3 : 2, (t, u) => { const a = t * Math.PI * 2, r = lerp(0.055, 0.25, u) * (1 + 0.1 * Math.sin(a * 3 + 1)), y = 0.055 * Math.sin(Math.PI * clamp(u * 0.9 + 0.12)) - 0.025 * u; return { p: [Math.cos(a) * r, y, Math.sin(a) * r], n: unit([Math.cos(a) * (u - 0.35), 0.8, Math.sin(a) * (u - 0.35)]), tag: tag(MIGRANT.mound, t, u, lerp(0.5, 1, u)) }; });
  if (fine) for (let i = 0; i < 30; i++) { const a = rnd() * 6.283, r = lerp(0.09, 0.2, rnd()), h = lerp(0.03, 0.075, rnd()), out: Point = [Math.cos(a), 0, Math.sin(a)]; S.blade(2, (t) => ({ p: [out[0] * (r + 0.05 * t * t), 0.035 + h * t, out[2] * (r + 0.05 * t * t)], side: [-out[2] * 0.009, 0, out[0] * 0.009], n: unit([out[0], 0.7, out[2]]) }), (t) => tag(MIGRANT.mound, t, 1, lerp(0.6, 1.1, t))); }
  return S;
};

/** A moon moth: a body in thick white fur, feelers like combs, broad front wings, and wings behind that end in long tails. About 1.9 wide. */
const frostwing = (fine: boolean): Sculpture => {
  const S = new Sculpture(), rnd = random(7237), body = melt([
    { blend: 0.07, field: ball([0, 0.005, -0.13], [0.082, 0.08, 0.12]) }, { blend: 0.07, field: limb([0, 0, -0.05], [0, -0.012, 0.26], 0.066, 0.022) }, { blend: 0.05, field: ball([0, 0.015, -0.25], [0.056, 0.05, 0.05]) },
  ]);
  S.wrap(body, line([0, 0.01, -0.265], [0, -0.01, 0.26], fine ? [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1] : [0, 0.3, 0.65, 1]), fine ? 10 : 6, (p, along, _r, n) => tag(MIGRANT.skin, along, 0, openness(body, p, n, 0.05)), { most: 0.4 });
  eyes(S, 'frostwing', fine);
  const front = (t: number) => ({ x: 0.93 * t, front: -0.05 - 0.17 * Math.sin(t * 2.1) - 0.02 * t, back: 0.1 + 0.24 * Math.sin(Math.PI * clamp(0.16 + t * 0.7)) - 0.25 * t ** 2.4 });
  wing(S, [0.05, 0.05, -0.12], fine ? 14 : 6, fine ? 7 : 3, 0, front);
  // The wing behind: along it goes backward, out over a round shoulder and down into the tail.
  for (const s of [-1, 1]) S.sheet(fine ? 18 : 8, fine ? 5 : 2, (t, u) => {
    const tail = smooth(0.42, 0.62, t), z = lerp(1.18 * t, 1.18 * t, tail), wide = lerp(0.03 + 0.4 * Math.sin(Math.PI * clamp(0.1 + t * 1.45)) ** 0.75, 0.05 + 0.035 * Math.sin(Math.PI * clamp((t - 0.55) / 0.45)) - 0.035 * smooth(0.9, 1, t), tail), inner = lerp(0.005, 0.1 + 0.11 * (t - 0.42) + 0.12 * smooth(0.6, 1, t) ** 2, smooth(0.25, 0.65, t)), x = inner + wide * u;
    return { p: [s * (0.045 + x), 0.032 + 0.02 * Math.sin(u * Math.PI) * (1 - tail), 0.0 + z], n: [0, 1, 0], tag: tag(MIGRANT.wing, t, u * 2 - 1, 1, [s, 1, x, 0.5]) };
  });
  // Feelers like combs.
  for (const s of [-1, 1]) S.sheet(fine ? 8 : 4, 2, (t, u) => { const w = (u - 0.5) * 0.15 * Math.sin(Math.PI * clamp(0.1 + t * 0.84)), c: Point = [s * (0.03 + 0.17 * t), 0.05 + 0.1 * t - 0.05 * t * t, -0.29 - 0.15 * t + 0.07 * t * t]; return { p: plus(c, unit([-s * 0.5, 0.05, -0.85]), w), n: unit([0, 1, -0.2]), tag: tag(MIGRANT.crest, t, u * 2 - 1, 1, [s, 0, 0, 0.5]) }; });
  // Six short legs that only show when it stands.
  if (fine) for (const s of [-1, 1]) for (const k of [0, 1, 2]) { const hip: Point = [s * 0.05, -0.05, -0.2 + k * 0.07], foot: Point = [s * (0.12 + k * 0.012), -0.105, -0.27 + k * 0.12]; S.wrap(limb(hip, foot, 0.012, 0.008), [hip, foot], 4, (_p, along) => tag(MIGRANT.limb, along, 0, 0.8, [s, 0, 0, 0.5]), { most: 0.05 }); }
  fur(S, body, (d) => [0, 0, clamp(d[2] * 0.2 - 0.04, -0.24, 0.2)], fine ? 420 : 60, rnd, { long: fine ? 0.09 : 0.12, wide: fine ? 0.0095 : 0.036, way: (p) => (p[2] < -0.2 ? [p[0] * 3, p[1] * 2 + 0.1, 0.6] : [0, -0.05, 1]), skip: (p) => Math.hypot(Math.abs(p[0]) - 0.045, p[1] - 0.028, p[2] + 0.275) < 0.032, short: (p) => (p[2] < -0.26 ? 0.5 : p[2] < 0 ? 1.15 : 0.7) });
  return S;
};

const SHAPES: Record<Migrant, (fine: boolean) => Sculpture> = { whirlet, thrum, keeper, frostwing };
export const migrantSculpture = (who: Migrant, level: 0 | 1): Sculpture => SHAPES[who](level === 0);
export const migrantGeometry = (who: Migrant, level: 0 | 1): InstancedBufferGeometry => migrantSculpture(who, level).geometry();
