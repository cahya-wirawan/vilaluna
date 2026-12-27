// A noddling, as high as 1 when it sits: a ball of down with sleepy eyes, two small wings that lie on its sides, and a tail like a long
// leaf that hangs down behind the bough. It faces -Z, and its feet are at the origin.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { random } from '../world/noise.ts';
import { ball, cast, clamp, cross, lerp, melt, openness, plus, Sculpture, slope, smooth, unit, type Four, type Point, type Tag } from './sculpt.ts';

export const NODDLING = { skin: 0, tuft: 1, wing: 2, eye: 3, foot: 4, tail: 5, beak: 6 };
export const NOD_EYES: Point = [0.142, 0.655, -0.292], NOD_EYES_RADIUS = 0.078;

const body = melt([
  { blend: 0.2, field: ball([0, 0.41, 0.03], [0.4, 0.4, 0.37]) },
  { blend: 0.2, field: ball([0, 0.67, -0.06], [0.33, 0.27, 0.29]) },
  ...[-1, 1].map((s) => ({ blend: 0.08, field: ball([s * 0.13, 0.6, -0.26], [0.1, 0.09, 0.08]) })),
]);

export const noddlingGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), rnd = random(6113), fine = level === 0, tag = (kind: number, along: number, across: number, shade: number, more: Four = [0, 0, 0, 0.5]): Tag => ({ part: [kind, along, across, shade], more });
  const line = (fine ? [0.08, 0.18, 0.3, 0.42, 0.54, 0.65, 0.75, 0.84, 0.9] : [0.14, 0.36, 0.6, 0.82]).map((y): Point => [0, y, lerp(0.03, -0.06, smooth(0.4, 0.7, y))]);
  S.wrap(body, line, fine ? 12 : 7, (p, along, _r, n) => tag(NODDLING.skin, along, 0, openness(body, p, n, 0.08)), { most: 0.5 });
  for (const s of [-1, 1]) {
    const c: Point = [s * NOD_EYES[0], NOD_EYES[1], NOD_EYES[2]], r = NOD_EYES_RADIUS;
    S.wrap(ball(c, [r, r, r]), (fine ? [-0.62, 0, 0.62] : [-0.3, 0.3]).map((k) => plus(c, [0, k * r, 0])), fine ? 9 : 5, () => tag(NODDLING.eye, 0, s, 1));
    // Three toes around the bough.
    if (fine) for (const k of [-1, 0, 1]) { const at: Point = [s * 0.12 + k * 0.045, 0.02, -0.1]; S.wrap(ball(at, [0.024, 0.04, 0.07]), [plus(at, [0, 0, -0.045]), plus(at, [0, 0, 0.045])], 4, (_p, along) => tag(NODDLING.foot, along, 0, 0.8)); }
    // A wing: three leaves that lie over each other.
    for (const [k, long, wide] of (fine ? [[0, 0.44, 0.115], [1, 0.4, 0.1], [2, 0.33, 0.09]] : [[0, 0.44, 0.15]]) as [number, number, number][]) {
      const from: Point = [s * 0.29, 0.6 - k * 0.055, -0.03 + k * 0.045], way = (t: number): Point => { const p = plus(from, [0, -0.74 * long * t, 0.62 * long * t]), out = cast(body, [0, 0.44, 0.03], unit([p[0] + s * 0.12, p[1] - 0.44, p[2] - 0.03]), 0.7); return plus(out, unit([s, 0.1, 0.2]), 0.055 + 0.012 * (2 - k)); };
      S.blade(fine ? 5 : 2, (t) => { const w = wide * Math.sin(Math.PI * clamp(0.14 + t * 0.86)) ** 0.75; return { p: way(t), side: [0, w * 0.62 * s, w * 0.74 * s], n: unit([s, 0.25, 0.1]) }; }, (t, across) => tag(NODDLING.wing, t, across, 1, [s, k / 2, 0, 0.5]));
    }
  }
  // A beak like a small seed.
  S.wrap(ball([0, 0.598, -0.36], [0.034, 0.028, 0.05]), [[0, 0.598, -0.385], [0, 0.598, -0.345]], fine ? 6 : 4, (_p, along) => tag(NODDLING.beak, along, 0, 1));
  // The tail.
  const long = 0.95;
  S.sheet(fine ? 9 : 3, fine ? 2 : 1, (t, u) => {
    const s = u * 2 - 1, wide = t < 0.22 ? lerp(0.05, 0.035, t / 0.22) : 0.035 + 0.075 * Math.sin(Math.PI * clamp((t - 0.22) / 0.78) ** 0.8), a = Math.min(1, t * 2.4), y = 0.2 - long * t * lerp(0.35, 1, a), z = 0.36 + 0.13 * Math.sin(a * Math.PI * 0.5) + 0.03 * s * s;
    return { p: [s * wide * (t > 0.985 ? 0.15 : 1), y, z], n: unit([s * 0.25, 0.25, 0.95]), tag: tag(NODDLING.tail, t, s, 1) };
  });
  // Down, each piece a small kite that lies down and back. Longer ones stand up as a crest.
  const tuft = (root: Point, n: Point, way: Point, length: number, width: number, shade: number, crest = 0) => {
    const chance = rnd(), side = unit(cross(way, n)), rise = 0.2 + 0.16 * rnd(), mid = plus(plus(root, way, length * 0.45), n, length * rise), tip = plus(plus(root, way, length), n, length * rise * 1.15), soft = unit(plus(n, way, 0.2)), t = (along: number, across: number, dark: number) => tag(NODDLING.tuft, along, across, shade * dark, [crest, 0, 0, chance]);
    const a = S.point(plus(root, n, -0.02), soft, t(0, 0, 0.55)), b = S.point(plus(mid, side, -width), soft, t(0.5, -1, 0.88)), c = S.point(plus(mid, side, width), soft, t(0.5, 1, 0.88)), d = S.point(tip, soft, t(1, 0, 1));
    S.index.push(a, b, c, b, d, c);
  };
  const count = fine ? 250 : 58, grow = fine ? 1 : 1.8;
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, k = Math.sqrt(1 - y * y), high = clamp(y * 0.5 + 0.5), root = cast(body, [0, lerp(0.36, 0.64, high), lerp(0.03, -0.05, high)], [Math.cos(a) * k, y, Math.sin(a) * k], 0.7);
    if (root[1] < 0.05) continue;
    const n = slope(body, root), off = Math.hypot(Math.abs(root[0]) - NOD_EYES[0], root[1] - NOD_EYES[1], root[2] - NOD_EYES[2]);
    if (off < NOD_EYES_RADIUS * 1.2 || Math.hypot(root[0], root[1] - 0.6, root[2] + 0.35) < 0.06) continue;
    const face = smooth(0.3, 0.14, off), aim: Point = root[2] < -0.12 && root[1] > 0.5 ? [root[0] * 2.4, (root[1] - 0.62) * 1.4, 0.45] : [0, -0.9, 0.5], dot = aim[0] * n[0] + aim[1] * n[1] + aim[2] * n[2], way = unit(plus(plus(aim, n, -dot), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.5));
    tuft(root, n, way, (0.13 + 0.07 * rnd()) * lerp(1, 0.5, face) * grow, (0.032 + 0.014 * rnd()) * lerp(1, 0.6, face) * grow ** 1.2, clamp(0.55 + 0.3 * n[1] + 0.35 * openness(body, root, n, 0.08)));
  }
  const crest = fine ? 7 : 3;
  for (let i = 0; i < crest; i++) { const a = (i / crest) * Math.PI * 2, s = Math.cos(a), root = cast(body, [0, 0.66, -0.05], unit([s * 0.3, 1, -0.1 + Math.sin(a) * 0.25]), 0.6); tuft(root, unit([s * 0.6, 0.5, -0.4]), unit([s * 0.45, 1, 0.25 + Math.sin(a) * 0.3]), 0.17 * (0.8 + 0.5 * rnd()), 0.02 * grow, 1, 1); }
  return S.geometry();
};
