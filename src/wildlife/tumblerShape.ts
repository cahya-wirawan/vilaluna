// A tumbler, as wide as 1 when it is rolled up. Every point knows two places: where it is while the animal sits, and
// where it goes in the ball. The shader moves between the two.
import type { InstancedBufferGeometry } from 'three/webgpu';
import { random } from '../world/noise.ts';
import { ball, cast, clamp, cross, lerp, limb, melt, openness, plus, Sculpture, slope, smooth, unit, type Four, type Point, type Tag, type Volume } from './sculpt.ts';

export const TUMBLER = { skin: 0, tuft: 1, ear: 2, eye: 3, foot: 4 };
/** Middle of the ball, and eyes. */
export const CORE: Point = [0, 0.5, 0], EYES: Point = [0.128, 0.742, -0.318], EYES_RADIUS = 0.066;
const ROUND = 0.45;

const volumes: Volume[] = [
  { blend: 0.16, field: ball([0, 0.37, 0.07], [0.36, 0.33, 0.37]) },
  { blend: 0.16, field: ball([0, 0.52, -0.03], [0.3, 0.3, 0.28]) },
  { blend: 0.12, field: ball([0, 0.745, -0.11], [0.265, 0.225, 0.235]) },
  { blend: 0.07, field: ball([0, 0.665, -0.335], [0.062, 0.05, 0.062]) },
  ...[-1, 1].flatMap((s): Volume[] => [{ blend: 0.09, field: ball([s * 0.1, 0.66, -0.25], [0.105, 0.09, 0.09]) }, { blend: 0.1, field: ball([s * 0.2, 0.25, 0.02], [0.16, 0.19, 0.22]) }]),
];
const body = melt(volumes);
/** Where a point of the skin goes in the ball. */
const curled = (p: Point, radius = ROUND): Point => { const d = unit(plus(p, [0, 0.47, 0], -1)); return [d[0] * radius, d[1] * radius, d[2] * radius]; };

export const tumblerGeometry = (level: 0 | 1): InstancedBufferGeometry => {
  const S = new Sculpture(), rnd = random(5203), fine = level === 0, tag = (kind: number, along: number, across: number, shade: number, home: Point, chance = 0.5): Tag => ({ part: [kind, along, across, shade], more: [...home, chance] as Four });
  const line = (fine ? [0.09, 0.17, 0.27, 0.38, 0.49, 0.58, 0.66, 0.74, 0.82, 0.89] : [0.12, 0.3, 0.5, 0.7, 0.86]).map((y): Point => [0, y, lerp(0.06, -0.12, smooth(0.35, 0.7, y))]);
  S.wrap(body, line, fine ? 11 : 6, (p, along, _r, n) => tag(TUMBLER.skin, along, 0, openness(body, p, n, 0.07), curled(p, ROUND * 0.93)), { most: 0.55 });

  // Large eyes. In the ball they end up inside.
  for (const s of [-1, 1]) {
    const c: Point = [s * EYES[0], EYES[1], EYES[2]], r = EYES_RADIUS;
    S.wrap(ball(c, [r, r, r]), (fine ? [-0.62, 0, 0.62] : [-0.3, 0.3]).map((k) => plus(c, [0, k * r, 0])), fine ? 8 : 5, (p) => tag(TUMBLER.eye, 0, s, 1, curled(p, 0.3)));
    const heel: Point = [s * 0.15, 0.045, 0.1], toe: Point = [s * 0.185, 0.04, -0.33], foot = melt([{ blend: 0.05, field: ball([s * 0.15, 0.05, 0.02], [0.062, 0.05, 0.13]) }, { blend: 0.05, field: limb([s * 0.16, 0.045, -0.05], toe, 0.05, 0.043) }]);
    S.wrap((x, y, z) => Math.max(foot(x, y, z), 0.004 - y), (fine ? [0.06, 0.4, 0.8, 0.97] : [0.2, 0.9]).map((t): Point => [lerp(heel[0], toe[0], t), 0.04, lerp(heel[2], toe[2], t)]), fine ? 6 : 4, (p, along) => tag(TUMBLER.foot, along, 0, 0.8, curled(p, 0.33)), { most: 0.09 });
  }

  // Two long ears like feathers, each made of a broad blade and two narrow ones. In the ball they lie over the back.
  const flat = (x: number, turn: number, r: number): Point => { const side = clamp(x, -0.4, 0.4), k = Math.sqrt(Math.max(0, r * r - side * side)); return [side, Math.sin(turn) * k, -Math.cos(turn) * k]; };
  for (const s of [-1, 1]) for (const [off, long, wide] of (fine ? [[0, 0.62, 0.052], [-0.5, 0.4, 0.028], [0.42, 0.44, 0.028]] : [[0, 0.62, 0.075]]) as [number, number, number][]) {
    const root: Point = [s * 0.115, 0.91, -0.07], out = 0.34 + off * 0.5, way = (t: number): Point => plus(root, [s * Math.sin(out + t * 0.35) * long * t, Math.cos(out + t * 0.35) * long * t, (0.12 + 0.5 * t * t) * long * 0.55]);
    const steps = fine ? 5 : 2;
    S.blade(steps, (t) => { const w = wide * Math.sin(Math.PI * clamp(0.16 + t * 0.84)) ** 0.7; return { p: way(t), side: [w * Math.cos(out), -s * w * Math.sin(out), 0], n: unit([s * 0.3, 0.25, -0.9]) }; }, (t, across) => tag(TUMBLER.ear, t, across, 1, flat(s * (0.1 + 0.05 * off) + across * wide * (1 - t), 1.0 + t * 1.9 * (long / 0.62), ROUND + 0.035), rnd()));
  }

  // Tufts, each a small kite. They lie down and back while it sits, and around the ball when it rolls.
  const tuft = (root: Point, n: Point, way: Point, length: number, width: number, shade: number, low: number) => {
    const chance = rnd(), side = unit(cross(way, n)), rise = 0.16 + 0.14 * rnd(), mid = plus(plus(root, way, length * 0.45), n, length * rise), tip = plus(plus(root, way, length), n, length * rise * 1.1), soft = unit(plus(n, way, 0.2));
    const r = unit(curled(root, 1)), swirl = unit(plus(cross(r, [1, 0, 0]), [r[0] * -0.4 + 0.25 * (chance - 0.5), 0, 0])), over = unit(cross(swirl, r));
    const at = (along: number, across: number, high: number): Point => { const p = plus(plus(r, swirl, along * length * 1.9), over, across * width * 2); return curled(plus(unit(p), [0, 0.47, 0]), ROUND + high); };
    const a = S.point(plus(root, n, -0.02), soft, tag(TUMBLER.tuft, 0, 0, shade * 0.5, at(0, 0, -0.02), chance)), b = S.point(plus(mid, side, -width), soft, tag(TUMBLER.tuft, 0.5, -1, shade * 0.85, at(0.45, -1, 0.02), chance)), c = S.point(plus(mid, side, width), soft, tag(TUMBLER.tuft, 0.5, 1, shade * 0.85, at(0.45, 1, 0.02), chance)), d = S.point(tip, soft, tag(TUMBLER.tuft, 1, low, shade, at(1, 0, 0.03), chance));
    S.index.push(a, b, c, b, d, c);
  };
  const count = fine ? 265 : 62, grow = fine ? 1 : 1.75;
  for (let i = 0; i < count; i++) {
    // Evenly over a sphere, then cast onto the body.
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, k = Math.sqrt(1 - y * y), d: Point = [Math.cos(a) * k, y, Math.sin(a) * k], from: Point = [0, lerp(0.42, 0.66, clamp(y * 0.5 + 0.5)), lerp(0.05, -0.08, clamp(y * 0.5 + 0.5))], root = cast(body, from, d, 0.7);
    if (root[1] < 0.07) continue;
    const n = slope(body, root), face = smooth(0.24, 0.1, Math.abs(root[0])) * smooth(-0.24, -0.32, root[2]) * smooth(0.56, 0.62, root[1]);
    if (Math.hypot(Math.abs(root[0]) - EYES[0], root[1] - EYES[1], root[2] - EYES[2]) < EYES_RADIUS * 1.25) continue;
    const down = plus([0, -0.8, 0.75], n, -(n[1] * -0.8 + n[2] * 0.75)), away: Point = [root[0] * 2.2, (root[1] - 0.68) * 1.2, 0.5], way = unit(plus(root[2] < -0.18 && root[1] > 0.55 ? plus(away, n, -(away[0] * n[0] + away[1] * n[1] + away[2] * n[2])) : down, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 0.45));
    tuft(root, n, way, (0.125 + 0.075 * rnd()) * lerp(1, 0.42, face) * grow, (0.026 + 0.012 * rnd()) * lerp(1, 0.6, face) * grow ** 1.3, clamp(0.5 + 0.35 * n[1] + 0.35 * openness(body, root, n, 0.08)), smooth(0.35, 0.1, root[1]));
  }
  // A brush of a tail.
  const tail = fine ? 8 : 3;
  for (let i = 0; i < tail; i++) { const a = (i / tail) * Math.PI * 2, root: Point = [Math.cos(a) * 0.045, 0.33 + Math.sin(a) * 0.045, 0.4]; tuft(root, unit([Math.cos(a), Math.sin(a) + 0.4, 0.4]), unit([Math.cos(a) * 0.35, 0.45 + Math.sin(a) * 0.3, 0.8]), 0.26 * (0.8 + 0.4 * rnd()), 0.036 * grow, 0.95, 0); }
  return S.geometry();
};
