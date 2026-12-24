// The body of a moss-backed grazer as a distance field: rounded volumes that melt into each other.
// Every volume belongs to a joint, which also gives the skin weights.
import { EYE, HEAD_SCALE, JOINTS, joint, onHead, type Point } from '../src/wildlife/grazerBody.ts';
import { noise3 } from '../src/world/noise.ts';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k * (1 / 6); };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

type Field = (x: number, y: number, z: number) => number;
interface Volume { joint: number; blend: number; d: Field }

const ball = ([cx, cy, cz]: Point, [rx, ry, rz]: Point): Field => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz, k0 = Math.hypot(px, py, pz), k1 = Math.hypot(px / rx, py / ry, pz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
/** A limb: thick at one end, thinner at the other. */
const limb = (a: Point, b: Point, ra: number, rb: number): Field => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * d[0] + py * d[1] + pz * d[2]) / l2, 0, 1);
    return Math.hypot(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - (ra + (rb - ra) * t);
  };
};
const at = (name: string): Point => JOINTS[joint(name)];
const mirror = (p: Point): Point => [-p[0], p[1], p[2]];

const volumes: Volume[] = [];
const add = (name: string, blend: number, d: Field) => volumes.push({ joint: joint(name), blend, d });
const pair = (left: string, right: string, blend: number, make: (m: (p: Point) => Point) => Field) => { add(right, blend, make((p) => p)); add(left, blend, make(mirror)); };

// Trunk: a deep chest, a heavy belly and one long dome of a back.
add('hips', 0.3, ball([0, 1.38, 0.98], [0.5, 0.5, 0.62]));
add('hips', 0.3, ball([0, 1.24, 0.42], [0.6, 0.53, 0.74]));
add('hips', 0.3, ball([0, 1.76, 0.62], [0.46, 0.3, 0.72]));
add('chest', 0.3, ball([0, 1.38, -0.42], [0.57, 0.58, 0.82]));
add('chest', 0.3, ball([0, 1.82, -0.28], [0.44, 0.32, 0.68]));
add('chest', 0.24, ball([0, 1.6, -0.86], [0.38, 0.34, 0.42]));
// Neck.
const N = ['neck0', 'neck1', 'neck2', 'neck3', 'neck4', 'head'], R = [0.35, 0.275, 0.228, 0.198, 0.182, 0.176];
for (let i = 0; i < 5; i++) add(N[i], 0.14, limb(at(N[i]), at(N[i + 1]), R[i], R[i + 1]));
add('chest', 0.2, limb([0, 1.42, -0.95], at('neck0'), 0.4, 0.33));
// Head: a long, soft face with full cheeks and a broad muzzle.
const H = HEAD_SCALE, size = ([x, y, z]: Point): Point => [x * H, y * H, z * H];
const headBall = (at: Point, radii: Point, m: (p: Point) => Point = (p) => p) => ball(m(onHead(at)), size(radii));
add('head', 0.1, headBall([0, 2.37, -2.66], [0.155, 0.158, 0.23]));
add('head', 0.11, limb(onHead([0, 2.335, -2.76]), onHead([0, 2.262, -3.0]), 0.122 * H, 0.1 * H));
add('head', 0.09, headBall([0, 2.262, -3.03], [0.134, 0.088, 0.085]));
pair('head', 'head', 0.09, (m) => headBall([0.082, 2.3, -2.7], [0.08, 0.095, 0.14], m));
pair('head', 'head', 0.1, (m) => limb(m(onHead([0.06, 2.462, -2.8])), m(onHead([0.124, 2.436, -2.69])), 0.036, 0.034)); // brow, raised in the middle for a mild look
pair('head', 'head', 0.07, (m) => headBall([0.11, 2.455, -2.51], [0.046, 0.042, 0.05], m)); // root of the ear fans
pair('head', 'head', 0.03, (m) => ball(m(EYE.at), [EYE.radius * 1.2, EYE.radius * 1.17, EYE.radius * 1.2])); // eyelids
// Jaw. A small blend leaves a crease for the mouth.
add('jaw', 0.02, limb(onHead([0, 2.222, -2.66]), onHead([0, 2.178, -2.975]), 0.088 * H, 0.08 * H));
add('jaw', 0.05, headBall([0, 2.175, -2.99], [0.1, 0.05, 0.078]));
// Tail.
add('tail0', 0.22, limb([0, 1.45, 1.36], at('tail1'), 0.24, 0.125));
add('tail1', 0.1, limb(at('tail1'), at('tail2'), 0.125, 0.08));
add('tail2', 0.1, limb(at('tail2'), [0, 0.76, 2.27], 0.08, 0.05));
add('tail2', 0.08, ball([0, 0.68, 2.31], [0.095, 0.15, 0.075]));
// Legs: soft pillars on broad, three-toed feet.
for (const [name, hip, knee, shin, foot] of [['fore', 0.245, 0.158, 0.118, -0.05], ['hind', 0.3, 0.182, 0.12, -0.05]] as const) {
  const j = (i: number): Point => at(`${name}R${i}`), ankle = j(2);
  pair(`${name}L0`, `${name}R0`, 0.2, (m) => limb(m(j(0)), m(j(1)), hip, knee));
  pair(`${name}L1`, `${name}R1`, 0.1, (m) => limb(m(j(1)), m([ankle[0], ankle[1] + 0.04, ankle[2]]), knee * 0.98, shin));
  pair(`${name}L2`, `${name}R2`, 0.1, (m) => limb(m([ankle[0], ankle[1] + 0.02, ankle[2]]), m([ankle[0], 0.12, ankle[2] + foot * 0.6]), shin, 0.135));
  pair(`${name}L2`, `${name}R2`, 0.06, (m) => ball(m([ankle[0], 0.07, ankle[2] + foot]), [0.165, 0.085, 0.185]));
  for (const side of [-0.092, 0, 0.092]) pair(`${name}L2`, `${name}R2`, 0.035, (m) => ball(m([ankle[0] + side, 0.055, ankle[2] + foot - 0.155 + Math.abs(side) * 0.35]), [0.054, 0.062, 0.07]));
}

/** How far along the neck a point lies: 0 at the chest, 1 at the skull. */
export const alongNeck = (y: number, z: number): number => clamp((-1.0 - z) / 1.5 * 0.7 + (y - 1.5) / 0.85 * 0.3, 0, 1);

const nostrils = [onHead([0.058, 2.298, -3.112]), onHead([-0.058, 2.298, -3.112])];

/** Volumes that can matter inside each cell of a coarse grid. Checking only those is several times faster. */
const CELL = 0.16, nearby = new Map<number, Volume[]>();
const volumesAt = (x: number, y: number, z: number): Volume[] => {
  const i = Math.floor(x / CELL), j = Math.floor(y / CELL), k = Math.floor(z / CELL), key = ((k + 64) * 128 + j + 64) * 128 + i + 64;
  let list = nearby.get(key);
  if (!list) nearby.set(key, (list = volumes.filter((v) => v.d((i + 0.5) * CELL, (j + 0.5) * CELL, (k + 0.5) * CELL) < 0.62)));
  return list;
};

/** Distance to the skin. */
export const body: Field = (x, y, z) => {
  let d = 9;
  for (const v of volumesAt(x, y, z)) { const e = v.d(x, y, z); if (e < d + v.blend) d = smin(d, e, v.blend); }
  if (d > 0.25) return d;
  // Loose skin: rings around the neck, folds at the joints, and low, uneven swells.
  const neck = smooth(-1.05, -1.3, z) * smooth(-2.5, -2.3, z), legs = smooth(1.05, 0.85, y) * smooth(0.12, 0.25, y);
  d += 0.0065 * neck * smooth(-0.35, 0.4, noise3(x * 4, y * 4, z * 4, 13)) * Math.sin((y * 0.75 - z) * 42 + 4 * noise3(x * 4, y * 4, z * 4, 3)) + 0.0045 * legs * smooth(-0.1, 0.5, noise3(x * 4, y * 3, z * 4, 12)) * Math.sin(y * 58 + 5 * noise3(x * 6, y * 3, z * 6, 9));
  const calm = smooth(-2.42, -2.2, z);
  d += (0.018 * noise3(x * 3.6, y * 3.6, z * 3.6, 5) + 0.0065 * noise3(x * 11, y * 11, z * 11, 6)) * (0.25 + 0.75 * calm);
  if (z < -2.4) {
    // An almond-shaped opening between the lids, facing outward and a little ahead.
    const ex = Math.abs(x) - EYE.at[0], ey = y - EYE.at[1], ez = z - EYE.at[2], out = ex * 0.88 - ez * 0.47, across = ex * 0.47 + ez * 0.88, r = EYE.radius;
    if (out > 0) d = smax(d, (1 - Math.hypot((across + r * 0.12) / (r * 0.86), (ey - 0.12 * across) / (r * 0.76))) * r * 0.6, 0.02);
    for (const p of nostrils) d = smax(d, 0.017 - Math.hypot((x - p[0]) * 0.75, (y - p[1]) * 1.15, z - p[2]), 0.016);
  }
  return d;
};

export const normalAt = (x: number, y: number, z: number, e = 0.004): Point => {
  const a = body(x + e, y - e, z - e), b = body(x - e, y - e, z + e), c = body(x - e, y + e, z - e), d = body(x + e, y + e, z + e);
  const n: Point = [a - b - c + d, -a - b + c + d, -a + b - c + d], l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

/** The four joints that move a point most, and their shares. */
export const weightsAt = (x: number, y: number, z: number): { joints: number[]; weights: number[] } => {
  const sum = new Float64Array(JOINTS.length);
  for (const v of volumes) {
    // Limbs on the other side of the body never pull at this one.
    const side = JOINTS[v.joint][0];
    if (side * x < 0 && Math.abs(x) > 0.05) continue;
    sum[v.joint] += Math.exp(-Math.max(-0.12, v.d(x, y, z)) / 0.055) * (v.blend < 0.09 ? 0.6 : 1);
  }
  const order = [...sum.keys()].sort((a, b) => sum[b] - sum[a]).slice(0, 4), total = order.reduce((s, i) => s + sum[i], 0);
  return { joints: order, weights: order.map((i) => sum[i] / total) };
};

/** 0 bare skin, 1 thick moss. It covers the back, runs up the neck as a mane and down the flanks in tongues. */
export const mossAt = (x: number, y: number, z: number, up: number): number => {
  const patch = noise3(x * 2.6, y * 2.6, z * 2.6, 21) * 0.5 + noise3(x * 7.5, y * 7.5, z * 7.5, 22) * 0.25;
  const back = smooth(0.12, 0.62, up + patch * 0.75 + (y - 1.62) * 0.9) * smooth(1.18, 1.5, y) * smooth(-1.35, -0.95, z) * smooth(1.75, 1.35, z);
  const width = 0.13 * smooth(-2.62, -1.1, z) + 0.035, mane = smooth(width * 1.5, width * 0.6, Math.abs(x) + patch * 0.04) * smooth(0.1, 0.5, up) * smooth(-2.66, -2.5, z) * smooth(-0.9, -1.2, z);
  return clamp(Math.max(back, mane), 0, 1);
};

/** Small glowing pores: two rows along each side of the neck, and a few over the shoulder. */
export const poreAt = (x: number, y: number, z: number): number => {
  let best = 0;
  for (let i = 0; i < 15; i++) {
    const t = i / 14, k = t * 5.6, a = clamp(Math.floor(k), 0, 5), f = k - a, p = a === 0 ? [0, 1.46, -0.72] : at(N[a - 1]), q = at(N[Math.min(5, a)]);
    const cy = p[1] + (q[1] - p[1]) * f, cz = p[2] + (q[2] - p[2]) * f, r = a === 0 ? 0.42 : R[a - 1] + (R[Math.min(5, a)] - R[a - 1]) * f;
    for (const [angle, size] of [[0.32, 0.024], [-0.12, 0.017]]) {
      const s = angle + 0.1 * Math.sin(i * 2.1), oy = cy + Math.sin(s) * r, ox = Math.cos(s) * r;
      const d = Math.hypot(Math.abs(x) - ox, y - oy, z - cz - (angle < 0 ? 0.045 : 0));
      best = Math.max(best, smooth(size * 1.5, size * 0.55, Math.hypot(d, 0) - 0.012));
    }
  }
  return best;
};
