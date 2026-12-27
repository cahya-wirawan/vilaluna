// A sailkin, as wide as 1 from paw to paw: a slim body with large eyes and ears, a sail between its legs that looks like a leaf, and a tail
// with another leaf at its end. It faces -Z. The shader folds the sail around the body while the animal sits.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { random } from '../world/noise.ts';
import { ball, cast, clamp, cross, lerp, limb, melt, openness, plus, Sculpture, slope, smooth, unit, type Four, type Point, type Tag } from './sculpt.ts';

export const SAILKIN = { skin: 0, tuft: 1, sail: 2, eye: 3, paw: 4, tail: 5, ear: 6 };
export const SAIL_EYES: Point = [0.05, 0.043, -0.312], SAIL_EYES_RADIUS = 0.028;
/** Where the neck is, and where it sits down. */
export const SAIL_NECK: Point = [0, 0.012, -0.2], SAIL_SEAT: Point = [0, -0.03, 0.2];
const FRONT: [Point, Point] = [[0.045, 0, -0.165], [0.47, 0, -0.25]], HIND: [Point, Point] = [[0.04, 0, 0.165], [0.35, 0, 0.3]];

const trunk = [
  { blend: 0.05, field: limb([0, 0, -0.16], [0, -0.005, 0.02], 0.058, 0.068) }, { blend: 0.05, field: limb([0, -0.005, 0.02], [0, 0, 0.18], 0.068, 0.045) },
  { blend: 0.05, field: ball([0, 0.026, -0.285], [0.078, 0.066, 0.074]) }, { blend: 0.03, field: ball([0, 0.006, -0.352], [0.03, 0.024, 0.04]) },
];
const arms = [-1, 1].flatMap((s) => [FRONT, HIND].map(([a, b]) => ({ blend: 0.04, field: limb([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], 0.026, 0.01) })));
const body = melt(trunk), whole = melt([...trunk, ...arms]);

export const sailkinGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), rnd = random(7717), fine = level === 0, tag = (kind: number, along: number, across: number, shade: number, more: Four = [0, 0, 0, 0.5]): Tag => ({ part: [kind, along, across, shade], more });
  const line = (fine ? [-0.365, -0.335, -0.3, -0.25, -0.2, -0.14, -0.06, 0.04, 0.12, 0.18] : [-0.34, -0.27, -0.12, 0.05, 0.16]).map((z): Point => [0, lerp(0.004, 0.024, smooth(-0.18, -0.27, z) * smooth(-0.37, -0.32, z)), z]);
  S.wrap(body, line, fine ? 9 : 5, (p, along, _r, n) => tag(SAILKIN.skin, along, 0, openness(whole, p, n, 0.05)), { most: 0.12, whole });
  for (const s of [-1, 1]) {
    const c: Point = [s * SAIL_EYES[0], SAIL_EYES[1], SAIL_EYES[2]], r = SAIL_EYES_RADIUS;
    S.wrap(ball(c, [r, r, r]), (fine ? [-0.6, 0, 0.6] : [0]).map((k) => plus(c, [0, k * r, 0])).concat(fine ? [] : [plus(c, [0, r * 0.4, 0])]), fine ? 8 : 4, () => tag(SAILKIN.eye, 0, s, 1));
    if (fine) for (const [a, b] of [FRONT, HIND]) {
      const from: Point = [a[0] * s, a[1], a[2]], to: Point = [b[0] * s, b[1], b[2]];
      S.wrap(limb(from, to, 0.024, 0.0105), [0.12, 0.5, 0.96].map((t): Point => [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)]), 5, (_p, along) => tag(SAILKIN.paw, along, s, 0.9), { aside: [0, 1, 0], most: 0.05, open: [true, false] });
    }
    // Ears like two leaves.
    const root: Point = [s * 0.045, 0.078, -0.272];
    S.blade(fine ? 4 : 2, (t) => { const w = 0.034 * Math.sin(Math.PI * clamp(0.2 + t * 0.8)) ** 0.7; return { p: plus(root, [s * (0.055 * t + 0.02 * t * t), 0.105 * t, 0.05 * t * t + 0.01 * t], 1), side: [w * 0.75, 0, -w * 0.55 * s], n: unit([s * 0.2, 0.3, -0.9]) }; }, (t, across) => tag(SAILKIN.ear, t, across, 1));
    // The sail, from one leg to the other. Its edge has soft teeth like that of a leaf.
    const rows = fine ? 12 : 4, columns = fine ? 7 : 3;
    S.sheet(rows, columns, (t, v) => {
      const u = s > 0 ? v : 1 - v, on = (e: [Point, Point]): Point => [lerp(e[0][0], e[1][0], u) * s, 0, lerp(e[0][2], e[1][2], u)], a = on(FRONT), b = on(HIND), inward = 1 - u ** 3 * (0.17 * Math.sin(Math.PI * t) + (fine ? 0.022 * Math.cos(t * Math.PI * 8) * Math.sin(Math.PI * t) : 0));
      return { p: [lerp(a[0], b[0], t) * inward, 0.004, lerp(a[2], b[2], t)], n: [0, 1, 0], tag: tag(SAILKIN.sail, t, u, 1, [s, 0, 0, 0.5]) };
    });
  }
  // The tail: a thin stalk that opens into a leaf.
  S.sheet(fine ? 12 : 4, fine ? 2 : 1, (t, u) => {
    const s = u * 2 - 1, wide = t < 0.38 ? lerp(0.017, 0.009, t / 0.38) : 0.009 + 0.082 * Math.sin(Math.PI * clamp((t - 0.38) / 0.62) ** 0.75);
    return { p: [s * wide * (t > 0.99 ? 0.1 : 1), 0.004 - 0.006 * Math.abs(s), 0.19 + 0.66 * t], n: unit([s * 0.2, 1, 0]), tag: tag(SAILKIN.tail, t, s, 1) };
  });
  const tuft = (root: Point, n: Point, way: Point, length: number, width: number, shade: number) => {
    const chance = rnd(), side = unit(cross(way, n)), rise = 0.22 + 0.16 * rnd(), mid = plus(plus(root, way, length * 0.45), n, length * rise), tip = plus(plus(root, way, length), n, length * rise), soft = unit(plus(n, way, 0.2)), t = (along: number, across: number, dark: number) => tag(SAILKIN.tuft, along, across, shade * dark, [0, 0, 0, chance]);
    const a = S.point(plus(root, n, -0.005), soft, t(0, 0, 0.55)), b = S.point(plus(mid, side, -width), soft, t(0.5, -1, 0.88)), c = S.point(plus(mid, side, width), soft, t(0.5, 1, 0.88)), d = S.point(tip, soft, t(1, 0, 1));
    S.index.push(a, b, c, b, d, c);
  };
  // Fur, thick around the neck and along the back.
  const count = fine ? 170 : 34;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, z = lerp(-0.3, 0.2, t), a = i * 2.39996, n0: Point = [Math.sin(a), Math.cos(a), 0], root = cast(body, [0, 0.012 * smooth(-0.18, -0.27, z), z], n0, 0.12), n = slope(body, root), off = Math.hypot(Math.abs(root[0]) - SAIL_EYES[0], root[1] - SAIL_EYES[1], root[2] - SAIL_EYES[2]);
    if (off < SAIL_EYES_RADIUS * 1.3 || (Math.abs(n[0]) > 0.86 && z > -0.17)) continue;
    const ruff = smooth(0.09, 0.02, Math.abs(z + 0.2)), aim: Point = [n0[0] * 0.12, 0, 1], dot = aim[0] * n[0] + aim[1] * n[1] + aim[2] * n[2], way = unit(plus(plus(aim, n, -dot), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.4));
    tuft(root, n, way, (0.036 + 0.02 * rnd()) * (1 + 0.6 * ruff) * (fine ? 1 : 1.9), (0.009 + 0.004 * rnd()) * (1 + 0.4 * ruff) * (fine ? 1 : 2), clamp(0.6 + 0.3 * n[1] + 0.2 * openness(whole, root, n, 0.04)));
  }
  return S.geometry();
};
