// The hidden cave as a solid: how far a point is from its walls. tools/bake-terrain.ts carves it out of the rock with these
// sums, tools/bake-cave.ts places what grows in it, and the game asks them where someone is.
import { CONFIG } from '../config.ts';
import { noise2, noise3 } from './noise.ts';
import type { Pool } from './watercourse.ts';

const C = CONFIG.world.cave, SEED = CONFIG.world.seed + 700;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); };

/** The pool in the cave, in the same form as the pools outside. */
export const CAVE_POOL: Pool = { name: 'cave', x: C.pool.x, z: C.pool.z, rx: C.pool.r, rz: C.pool.r, depth: C.pool.depth, level: C.pool.level };

/** Everything inside lies within this box: x, y and z from, x, y and z to. */
export const CAVE_BOX = [-13, 3.6, -2.5, 20.5, 13.6, 32] as const;

/** The nearest place on the middle line of the passage. */
const onPath = (x: number, z: number): { off: number; floor: number; half: number; along: number } => {
  let best = { off: 1e9, floor: 0, half: 1, along: 0 }, before = 0;
  for (let i = 0; i + 1 < C.path.length; i++) {
    const [ax, af, az, ar] = C.path[i], [bx, bf, bz, br] = C.path[i + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1), off = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (off < best.off) best = { off, floor: af + (bf - af) * t, half: ar + (br - ar) * t, along: before + l * t };
    before += l;
  }
  return best;
};
/** Metres of passage between the fall and the hall. */
export const CAVE_LENGTH = onPath(C.path.at(-1)![0], C.path.at(-1)![2]).along;

/** How far in someone has come: 0 at the fall, 1 where the hall begins. */
export const caveDepth = (x: number, z: number): number => onPath(x, z).along / CAVE_LENGTH;

/** 0 in the passage, 1 in the halls. */
const wide = (x: number, z: number): number => smooth(-3, 2.5, x) * smooth(9, 13, z + x * 0.3);

/** Height of the ground in the cave. Means nothing outside its walls. */
export const caveFloor = (x: number, z: number): number => {
  const { floor, off, half } = onPath(x, z), hall = wide(x, z), { pool } = C;
  const ground = floor + hall * (0.2 * noise2(x / 3.4, z / 3.4, SEED) + 0.07 * noise2(x / 1.1, z / 1.1, SEED + 1)) + (1 - hall) * 0.3 * smooth(half * 0.5, half * 1.1, off);
  // The pool lies in a shallow bowl with an uneven rim.
  const r = Math.hypot(x - pool.x, z - pool.z) / (pool.r * (1 + 0.16 * noise2(x / 2.6, z / 2.6, SEED + 2))), bowl = r < 1 ? pool.level - pool.depth * (1 - r * r) : pool.level + (r - 1) * pool.r * 0.3;
  return smin(ground, bowl, 0.18);
};

/** Metres to the nearest wall, floor or ceiling: below 0 in the air of the cave, above 0 in the rock. */
export const caveDistance = (x: number, y: number, z: number): number => {
  const { off, floor, half } = onPath(x, z), hall = wide(x, z);
  let d = Math.hypot(off, Math.max(0, y - floor - (C.headroom - half))) - half;
  for (const h of C.halls) {
    const low = 7, ry = h.top - low, px = (x - h.x) / h.rx, py = (y - low) / ry, pz = (z - h.z) / h.rz, k = Math.hypot(px, py, pz), g = Math.hypot(px / h.rx, py / ry, pz / h.rz);
    d = smin(d, g > 1e-6 ? (k * (k - 1)) / g : -Math.min(h.rx, ry, h.rz), 1.1);
  }
  // Ledges, hollows and knobs. The passage stays smoother, so that nobody gets caught.
  d += (0.16 + 0.44 * hall) * noise3(x / 2.7, y / 2.2, z / 2.7, SEED + 3) + (0.07 + 0.15 * hall) * noise3(x / 1.05, y / 0.9, z / 1.05, SEED + 4) + (0.04 + 0.12 * hall) * Math.sin(y * 2.9 + 2.2 * noise3(x / 4, y / 6, z / 4, SEED + 5));
  // Pillars where dripping water has joined ceiling and floor.
  for (const p of C.pillars) {
    const high = clamp((y - 5.6) / 5.2, 0, 1), flare = 1 + 1.6 * (Math.abs(high - 0.45) / 0.55) ** 3, r = p.r * flare * (1 + 0.14 * noise3(x * 1.3, y * 0.8, z * 1.3, SEED + 6));
    d = -smin(-d, Math.hypot(x - p.x, z - p.z) - r, 0.35);
  }
  return -smin(-d, y - caveFloor(x, z), 0.22);
};

/** Which part of the meshes a piece of rock near the cave belongs to: the cliff, the passage up to the bend, or the rest of the cave. */
export const cavePart = (x: number, y: number, z: number): 'cliff' | 'entry' | 'hall' => {
  const [x0, y0, z0, x1, y1, z1] = CAVE_BOX;
  if (z < C.seam || x < x0 || x > x1 || y < y0 || y > y1 || z > z1 || z < z0 || Math.abs(caveDistance(x, y, z)) > 0.7) return 'cliff';
  return x > C.bend ? 'hall' : 'entry';
};

/** Whether a point is in the cave, or in the way in. */
export const inCave = (x: number, y: number, z: number, slack = 0.35): boolean => {
  const [x0, y0, z0, x1, y1, z1] = CAVE_BOX;
  return z > 1.4 && x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1 && caveDistance(x, y, z) < slack;
};

/** Unit vector away from the nearest wall, into the air. */
export const caveNormal = (x: number, y: number, z: number, e = 0.1): [number, number, number] => {
  const n = [caveDistance(x - e, y, z) - caveDistance(x + e, y, z), caveDistance(x, y - e, z) - caveDistance(x, y + e, z), caveDistance(x, y, z - e) - caveDistance(x, y, z + e)], l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

/** Height of the ceiling above a place in the air of the cave. */
export const caveCeiling = (x: number, y: number, z: number): number => {
  let at = y;
  for (let i = 0; i < 160; i++) { const d = -caveDistance(x, at, z); if (d < 0.01) break; at += Math.max(0.02, d * 0.6); }
  return at;
};
