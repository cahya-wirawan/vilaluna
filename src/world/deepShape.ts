// The water below the Lowfen as a solid: how far a point is from the rock around it. tools/bake-terrain.ts carves it out with
// these sums, tools/bake-deep.ts places what grows there, and the game asks them where someone is.
import { CONFIG } from '../config.ts';
import { noise2, noise3 } from './noise.ts';

const D = CONFIG.world.deep, SEED = CONFIG.world.seed + 900;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smin = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); };
type Mouth = (typeof D.mouths)[number];

/** Height of the water, everywhere in the fen and below it. */
export const DEEP_LEVEL = CONFIG.world.fen.water;
/** Everything lies within this box: x, y and z from, x, y and z to. */
export const DEEP_BOX = [-64, -37, -148, 15, DEEP_LEVEL + 0.2, -76] as const;

/** Radius of a mouth at a height. It opens like a funnel at the top. */
export const mouthRadius = (m: Mouth, y: number): number => m.r + m.lip * Math.exp(-(DEEP_LEVEL - 0.7 - Math.min(y, DEEP_LEVEL - 0.7)) / 1.1);

const mouthDistance = (m: Mouth, x: number, y: number, z: number): number => {
  const off = Math.hypot(x - m.x, z - m.z) * (1 + 0.07 * noise2(Math.atan2(x - m.x, z - m.z) * 1.6, y / 3.4, SEED));
  return Math.max(off - mouthRadius(m, y), m.to - y);
};

const roomDistance = (r: (typeof D.rooms)[number], x: number, y: number, z: number): number => {
  const px = (x - r.x) / r.rx, py = (y - r.y) / r.ry, pz = (z - r.z) / r.rz, k = Math.hypot(px, py, pz), g = Math.hypot(px / r.rx, py / r.ry, pz / r.rz);
  const round = g > 1e-6 ? (k * (k - 1)) / g : -Math.min(r.rx, r.ry, r.rz);
  // Sand has filled it up to its floor, in low waves.
  const sand = r.floor + 0.42 * noise2(x / 5.2, z / 5.2, SEED + 1) + 0.12 * noise2(x / 1.7, z / 1.7, SEED + 2) - y;
  return -smin(-round, -sand, 1.3);
};

const wayDistance = (points: readonly (readonly [number, number, number, number])[], x: number, y: number, z: number): number => {
  let best = 1e9;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay, az, ar] = points[i], [bx, by, bz, br] = points[i + 1], dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ar + (br - ar) * t));
  }
  return best;
};

/** Metres to the nearest rock: below 0 in the water, above 0 in the rock. Only means something below the ponds of the fen. */
export const deepDistance = (x: number, y: number, z: number): number => {
  let d = 1e9;
  for (const r of D.rooms) d = smin(d, roomDistance(r, x, y, z), 1.4);
  for (const w of D.ways) d = smin(d, wayDistance(w, x, y, z), 1);
  // Ledges and hollows. They stay small where it is narrow, so that nobody gets caught.
  const calm = clamp((-15.5 - y) / 3, 0.25, 1);
  let rough = 0.42 * noise3(x / 3.6, y / 2.6, z / 3.6, SEED + 3) + 0.17 * noise3(x / 1.2, y / 0.9, z / 1.2, SEED + 4) + 0.1 * Math.sin(y * 2.6 + 2.4 * noise3(x / 4.5, y / 6, z / 4.5, SEED + 5));
  // The ground is soft, not rough.
  for (const r of D.rooms) if (y < r.floor + 1.2 && Math.hypot((x - r.x) / r.rx, (z - r.z) / r.rz) < 1) rough *= clamp((y - r.floor - 0.5) / 0.7, 0.1, 1);
  d += rough;
  for (const m of D.mouths) d = smin(d, mouthDistance(m, x, y, z) + rough * calm * 0.5, 0.9);
  return d;
};

/** Whether a point lies in the water below the fen, not in the ponds themselves. */
export const inDeep = (x: number, y: number, z: number, slack = 0.3): boolean => {
  const [x0, y0, z0, x1, , z1] = DEEP_BOX;
  return y < D.seam + 0.9 && x > x0 && x < x1 && y > y0 && z > z0 && z < z1 && deepDistance(x, y, z) < slack;
};

/** Whether a camera at this place looks out of the water of one of the wells, all the way up to the surface. */
export const inWell = (x: number, y: number, z: number): boolean =>
  y < DEEP_LEVEL + 0.17 && y > DEEP_BOX[1] && D.mouths.some((m) => Math.hypot(x - m.x, z - m.z) < m.r + m.lip + 1) && deepDistance(x, Math.min(y, DEEP_LEVEL), z) < 0.3;

/** Unit vector away from the nearest rock, into the water. */
export const deepNormal = (x: number, y: number, z: number, e = 0.12): [number, number, number] => {
  const n = [deepDistance(x - e, y, z) - deepDistance(x + e, y, z), deepDistance(x, y - e, z) - deepDistance(x, y + e, z), deepDistance(x, y, z - e) - deepDistance(x, y, z + e)], l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

/** The first rock below or above a place in the water. */
export const deepAlong = (x: number, y: number, z: number, way: 1 | -1): number => {
  let at = y;
  for (let i = 0; i < 200; i++) { const d = -deepDistance(x, at, z); if (d < 0.01) break; at += way * Math.max(0.02, d * 0.6); }
  return at;
};

/** Metres of water below a pond's surface where one of the mouths opens, or 0. */
export const mouthDepth = (x: number, z: number): number => {
  for (const m of D.mouths) {
    if (Math.hypot(x - m.x, z - m.z) > mouthRadius(m, 0) * 1.4 || deepDistance(x, DEEP_LEVEL - 1.5, z) > 0) continue;
    return DEEP_LEVEL - deepAlong(x, DEEP_LEVEL - 1.5, z, -1);
  }
  return 0;
};
