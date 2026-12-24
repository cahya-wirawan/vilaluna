// Places what grows in the hidden cave: node tools/bake-cave.ts
// Its rock comes from tools/bake-terrain.ts. Both ask src/world/caveShape.ts where the walls are.
import { writeFile } from 'node:fs/promises';
import { CONFIG } from '../src/config.ts';
import type { CavePlan } from '../src/world/cavePlan.ts';
import { CAVE_BOX, caveCeiling, caveDepth, caveDistance, caveFloor, caveNormal } from '../src/world/caveShape.ts';
import { noise3, random } from '../src/world/noise.ts';

const C = CONFIG.world.cave, { pool, voices: V } = C, rnd = random(CONFIG.world.seed + 7171), round = (v: number[]) => v.map((n) => +n.toFixed(3));
type Vec = [number, number, number];
const unit = (v: number[]): Vec => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const inPool = (x: number, z: number, more = 0) => caveFloor(x, z) < pool.level + more;

// ---------------------------------------------------------------- the crystals that sing

// They stand around the halls, close to the walls. Seen from the middle, in degrees: 0 looks to the right, 90 further in.
const middle = { x: 7.2, z: 19.4 }, around = [118, 24, 158, -8, 62, -42, 196, -84], voices: CavePlan['voices'] = [], crystals: number[][] = [];
around.slice(0, V.count).forEach((deg, i) => {
  const a = (deg * Math.PI) / 180, dx = Math.cos(a), dz = Math.sin(a), share = i / (V.count - 1), length = V.height[0] + (V.height[1] - V.height[0]) * share;
  let r = 2;
  while (r < 14 && caveDistance(middle.x + dx * r, caveFloor(middle.x + dx * r, middle.z + dz * r) + 0.9, middle.z + dz * r) < -0.75) r += 0.05;
  const x = middle.x + dx * r, z = middle.z + dz * r, y = caveFloor(x, z) - 0.12, [nx, , nz] = caveNormal(x, y + 1, z), [ax, ay, az] = unit([nx * 0.2 + (rnd() - 0.5) * 0.12, 1, nz * 0.2 + (rnd() - 0.5) * 0.12]);
  voices.push({ x, y, z, ax, ay, az, length, radius: 0.2 + 0.09 * (1 - share) });
});
for (const [i, v] of voices.entries()) crystals.push([v.x, v.y, v.z, v.ax, v.ay, v.az, v.length, v.radius, rnd() * 6.283, i, rnd()]);
// Each has a cluster around its foot, which leans outward.
for (const [i, v] of voices.entries()) {
  const n = 7 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.283 + rnd() * 0.5, out = 0.24 + rnd() * 0.3, x = v.x + Math.cos(a) * out, z = v.z + Math.sin(a) * out, size = v.length * (0.24 + 0.36 * rnd()), lean = 0.35 + rnd() * 0.5;
    const [ax, ay, az] = unit([Math.cos(a) * lean + v.ax, 1, Math.sin(a) * lean + v.az]);
    crystals.push([x, caveFloor(x, z) - 0.08, z, ax, ay, az, size, 0.055 + size * 0.075, rnd() * 6.283, i, rnd()]);
  }
}

// ---------------------------------------------------------------- small crystals, in colonies

const [x0, y0, z0, x1, y1, z1] = CAVE_BOX, nearest = (x: number, z: number) => voices.reduce((best, v, i) => (Math.hypot(v.x - x, v.z - z) < Math.hypot(voices[best].x - x, voices[best].z - z) ? i : best), 0);
/** A random place on the walls, and the direction away from them. */
const onWall = (): { p: Vec; n: Vec } | null => {
  const p: Vec = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), z0 + rnd() * (z1 - z0)];
  if (caveDistance(...p) > 0 || p[2] < C.seam + 0.6) return null;
  for (let i = 0; i < 40; i++) { const d = -caveDistance(...p); if (d < 0.015) return { p, n: caveNormal(...p) }; const n = caveNormal(...p); for (let c = 0; c < 3; c++) p[c] -= n[c] * d * 0.7; }
  return null;
};
let small = 0;
for (let tries = 0; tries < 400000 && small < C.small; tries++) {
  const w = onWall();
  if (!w) continue;
  const { p: [x, y, z], n } = w, deep = caveDepth(x, z), hall = deep > 0.97, colony = noise3(x / 1.5, y / 1.5, z / 1.5, 911);
  // In the passage they are few at first. They grow only on walls and overhead there, out of the way.
  if (colony < (hall ? 0.16 : 0.3 - 0.18 * deep) || (!hall && (deep < 0.24 || y < caveFloor(x, z) + 0.35))) continue;
  const floor = n[1] > 0.55;
  if (floor && (caveDistance(x, y + 0.9, z) < -0.7 || (inPool(x, z) && rnd() < 0.6))) continue;
  // One larger one, with a few smaller ones that lean away from it.
  const most = (0.14 + 0.36 * rnd() ** 2) * (hall ? 1 : 0.62) * (n[1] < -0.5 ? 1.2 : 1), count = 2 + Math.floor(rnd() * 5), voice = nearest(x, z);
  for (let k = 0; k < count && small < C.small; k++) {
    const size = most * (k ? 0.3 + 0.45 * rnd() : 1), out = k ? most * 0.3 : 0, off = [(rnd() - 0.5) * 2, (rnd() - 0.5) * 2, (rnd() - 0.5) * 2], axis = unit(n.map((c, i) => c + off[i] * (k ? 0.85 : 0.3))), at = [x, y, z].map((c, i) => c + off[i] * out);
    for (let i = 0; i < 6; i++) { const d = caveDistance(at[0], at[1], at[2]), m = caveNormal(at[0], at[1], at[2]); for (let c = 0; c < 3; c++) at[c] += m[c] * d; }
    if (!hall && caveDistance(at[0] + axis[0] * size, at[1] + axis[1] * size, at[2] + axis[2] * size) > -0.02) continue;
    crystals.push([at[0] - n[0] * 0.03, at[1] - n[1] * 0.03, at[2] - n[2] * 0.03, ...axis, size, 0.016 + size * 0.12, rnd() * 6.283, voice, rnd()]);
    small++;
  }
}

// ---------------------------------------------------------------- stones that drip

const drips: number[][] = [], tips: number[][] = [];
for (let tries = 0; tries < 60000 && drips.length < C.drips; tries++) {
  const x = -3 + rnd() * 21, z = 12 + rnd() * 18, foot = caveFloor(x, z), mid = foot + 1.7;
  if (caveDistance(x, mid, z) > -0.2 || noise3(x / 2.6, 3, z / 2.6, 933) < 0.08) continue;
  const top = caveCeiling(x, mid, z), room = top - foot, [, ny] = caveNormal(x, top - 0.05, z);
  if (ny > -0.35 || room < 2.9 || drips.some((d) => Math.hypot(d[0] - x, d[2] - z) < 0.24)) continue;
  // Nobody should bump their head.
  const length = Math.min((0.25 + 1.5 * rnd() ** 2.4) * (0.5 + room / 7), room - 2.35);
  if (length < 0.15) continue;
  drips.push([x, top + 0.12, z, -(length + 0.12), 0.05 + length * (0.07 + 0.05 * rnd()), (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.06, rnd()]);
  if (length > 0.55) tips.push([x, top - length, z, Math.max(foot, inPool(x, z) ? pool.level : foot)]);
  // Below the longest ones, close to the walls, a stone grows up to meet them.
  if (length > 0.5 && caveDistance(x, foot + 0.9, z) > -0.85 && !inPool(x, z, 0.05) && !voices.some((v) => Math.hypot(v.x - x, v.z - z) < 0.9)) drips.push([x, foot - 0.12, z, 0.3 + length * 0.42 * (0.6 + 0.8 * rnd()), 0.11 + length * 0.12, 0, 0, rnd()]);
}

// ---------------------------------------------------------------- roots of the great tree

const tree = CONFIG.world.heroTree, roots: number[][][] = [], LARGE = 4;
for (let tries = 0, made = 0; tries < 4000 && made < C.roots; tries++) {
  const large = made < LARGE, a = rnd() * 6.283, r = (large ? 2.4 : 1.2) + rnd() * (large ? 4 : 6), x = tree.x + Math.cos(a) * r, z = tree.z + 2 + Math.sin(a) * r, foot = caveFloor(x, z);
  if (caveDistance(x, foot + 2, z) > (large ? -0.6 : -0.3) || roots.some(([p]) => Math.hypot(p[0] - x, p[2] - z) < (large ? 3 : 0.9))) continue;
  // No large root may hide a singing crystal from the middle of the hall.
  if (large && voices.some((v) => { const dx = middle.x - v.x, dz = middle.z - v.z, l = Math.hypot(dx, dz), along = ((x - v.x) * dx + (z - v.z) * dz) / l; return along > -1.2 && along < l && Math.abs((x - v.x) * dz - (z - v.z) * dx) / l < 1.1; })) continue;
  const top = caveCeiling(x, foot + 1.9, z), thick = large ? 0.13 + rnd() * 0.07 : 0.035 + rnd() * 0.04;
  // Large ones reach the water or the ground by the wall. The others end in the air, above everybody's head.
  if (large && !inPool(x, z, 0.02) && caveDistance(x, foot + 1, z) < -1.6) continue;
  const end = large ? foot - 0.15 : foot + 2.3 + rnd() * Math.max(0, top - foot - 3.2), points: number[][] = [], N = large ? 16 : 10;
  if (top - end < 0.8) continue;
  const swing = rnd() * 6.283, bow = large ? 0.55 : 0.3;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = top + 0.35 + (end - top - 0.35) * t, off = Math.sin(t * Math.PI) * bow, wander = 0.09 * noise3(x * 3, y * 1.6, z * 3, 951), radius = large ? thick * (1.25 - 0.5 * Math.sin(t * Math.PI)) * (t > 0.86 ? 1 + (t - 0.86) * 3.5 : 1) : thick * (1 - 0.82 * t);
    points.push(round([x + Math.cos(swing) * off + wander, y, z + Math.sin(swing) * off - wander, radius]));
  }
  roots.push(points);
  made++;
  // Fine side roots.
  if (large) for (let k = 0; k < 4; k++) {
    const from = points[3 + Math.floor(rnd() * 7)], b = rnd() * 6.283, long = 0.7 + rnd() * 1.3, drop = Math.min(long, from[1] - foot - 2.35), side: number[][] = [];
    if (drop < 0.3) continue;
    for (let i = 0; i <= 7; i++) { const t = i / 7; side.push(round([from[0] + Math.cos(b) * (1 - (1 - t) ** 2) * long * 0.45, from[1] - drop * t ** 1.5, from[2] + Math.sin(b) * (1 - (1 - t) ** 2) * long * 0.45, 0.04 * (1 - 0.8 * t)])); }
    roots.push(side);
  }
}

const plan: CavePlan = { voices: voices.map((v) => Object.fromEntries(Object.entries(v).map(([k, n]) => [k, +n.toFixed(3)])) as unknown as CavePlan['voices'][number]), crystals: crystals.map(round), drips: drips.map(round), roots, tips: tips.map(round) };
const text = JSON.stringify(plan);
await writeFile(new URL('../public/assets/cave.json', import.meta.url).pathname, text);
console.log(`${crystals.length} crystals, ${drips.length} dripstones, ${roots.length} roots, ${tips.length} tips, ${(text.length / 1000).toFixed(0)} KB`);
for (const [i, v] of voices.entries()) console.log(`voice ${i}: ${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}  ${v.length.toFixed(2)} m  ${inPool(v.x, v.z) ? 'in the water' : ''}`);
