// Places what grows below the ponds of the fen: node tools/bake-deep.ts
// The rock comes from tools/bake-terrain.ts. Both ask src/world/deepShape.ts where it is.
import { writeFile } from 'node:fs/promises';
import { CONFIG } from '../src/config.ts';
import type { DeepPlan } from '../src/world/deepPlan.ts';
import { DEEP_BOX, DEEP_LEVEL, deepAlong, deepDistance, deepNormal, mouthRadius } from '../src/world/deepShape.ts';
import { noise2, noise3, random } from '../src/world/noise.ts';

const D = CONFIG.world.deep, [WELL, HALL, BLUE] = D.rooms, rnd = random(CONFIG.world.seed + 8181), rows = (list: number[][]) => list.map((r) => r.map((n) => +n.toFixed(3)));
type Vec = [number, number, number];
type Room = (typeof D.rooms)[number];
const TURN = Math.PI * 2, between = (a: number, b: number) => a + rnd() * (b - a);

/** How much of the open mouths a place sees, 0..1: about what a surface there gets of the light of the sky, times ten. */
const skyAt = (x: number, y: number, z: number): number => {
  let sum = 0;
  for (const m of D.mouths) {
    // From further away nobody sees the surface, see tools/test-dive.ts.
    if (Math.hypot(x - m.x, z - m.z) > 13) continue;
    const R = mouthRadius(m, DEEP_LEVEL), N = 24;
    let open = 0;
    for (let i = 0; i < N; i++) {
      const r = R * Math.sqrt((i + 0.5) / N), a = i * 2.39996, to: Vec = [m.x + Math.cos(a) * r - x, DEEP_LEVEL - 0.3 - y, m.z + Math.sin(a) * r - z], l = Math.hypot(...to), n = Math.ceil(l / 0.45);
      let clear = to[1] > 0;
      for (let k = 1; k < n && clear; k++) clear = deepDistance(x + (to[0] * k) / n, y + (to[1] * k) / n, z + (to[2] * k) / n) < 0;
      if (clear) open += (to[1] / l) * R * R / (l * l);
    }
    sum += open / N;
  }
  return Math.min(1, sum * 10);
};

/** The ground below a place in one of the rooms, if it is level enough. */
const groundIn = (r: Room, x: number, z: number, level = 0.78): Vec | null => {
  if (deepDistance(x, r.y, z) > -0.35) return null;
  const y = deepAlong(x, r.y, z, -1);
  return deepNormal(x, y + 0.02, z)[1] > level ? [x, y, z] : null;
};
const somewhere = (r: Room, level?: number): Vec | null => { const a = rnd() * TURN, k = Math.sqrt(rnd()) * 1.05; return groundIn(r, r.x + Math.cos(a) * k * r.rx, r.z + Math.sin(a) * k * r.rz, level); };
const room = (x: number, y: number, z: number) => deepAlong(x, y + 0.3, z, 1) - y;
/** Repeats until a number of things stand, or nothing more fits. */
const plant = (count: number, one: () => boolean, tries = count * 260): void => { for (let n = 0, i = 0; n < count && i < tries; i++) if (one()) n++; };
const apart = (list: number[][], x: number, z: number, d: number) => list.every((o) => Math.hypot(o[0] - x, o[2] - z) > d);
/** Distance to the lines that people swim along. */
const lanes = [[WELL.x, WELL.z], ...D.ways[0].map(([x, , z]) => [x, z]), [HALL.x, HALL.z], ...D.ways[1].map(([x, , z]) => [x, z])], way2 = [[HALL.x, HALL.z], ...D.ways[2].map(([x, , z]) => [x, z])];
const toLane = (x: number, z: number): number => {
  let best = 1e9;
  for (const line of [lanes, way2]) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};

// ---------------------------------------------------------------- bells

// The singing ones lead from the well through the hall into the blue. Below each other's light, one finds the way.
const bells: number[][] = [], SINGS: [Room, number, number, number, number][] = [
  // room, x, z, height, radius: from the lowest note to the highest
  [BLUE, -47, -116, 2.5, 0.42], [BLUE, -33, -99, 2.2, 0.38], [BLUE, -28, -118, 1.9, 0.34],
  [HALL, -15, -106.6, 1.75, 0.32], [HALL, 1.4, -112.8, 1.6, 0.3], [HALL, -11, -118.2, 1.45, 0.27], [HALL, -3, -105.6, 1.3, 0.25],
  [WELL, -21.2, -135, 1.2, 0.23], [WELL, -11, -141.4, 1.05, 0.21], [WELL, -10.6, -133.4, 0.95, 0.19],
];
for (const [r, x, z, height, radius] of SINGS) {
  let at: Vec | null = null;
  for (let i = 0; i < 400 && !at; i++) { const a = i * 2.4, k = 0.12 * Math.sqrt(i); at = groundIn(r, x + Math.cos(a) * k, z + Math.sin(a) * k, 0.7); }
  if (!at) throw new Error(`No room for a bell at ${x}, ${z}`);
  bells.push([at[0], at[1] - 0.05, at[2], Math.min(height, room(...at) - 0.9), radius * 1.5, rnd() * TURN, rnd(), skyAt(at[0], at[1] + height, at[2])]);
}
const voices = bells.length;
// Small ones stand in families around them, and alone on the ground of the blue, like stars.
for (const [x, , z, height] of bells.slice(0, voices)) {
  const r = z < -126 ? WELL : x < -20 ? BLUE : HALL;
  plant(5, () => {
    const a = rnd() * TURN, k = between(0.45, 1.5), at = groundIn(r, x + Math.cos(a) * k, z + Math.sin(a) * k, 0.6), h = height * between(0.18, 0.46);
    if (!at || !apart(bells, at[0], at[2], 0.24)) return false;
    bells.push([at[0], at[1] - 0.03, at[2], h, between(0.08, 0.15), rnd() * TURN, rnd(), skyAt(at[0], at[1] + h, at[2])]);
    return true;
  });
}
plant(66, () => {
  const at = somewhere(BLUE, 0.6);
  if (!at || !apart(bells, at[0], at[2], 1.5)) return false;
  bells.push([at[0], at[1] - 0.03, at[2], between(0.25, 0.8), between(0.07, 0.16), rnd() * TURN, rnd(), skyAt(...at)]);
  return true;
});
// And along the passage, where they light the way up.
plant(30, () => {
  const line = D.ways[2], i = Math.floor(rnd() * (line.length - 1)), t = rnd(), [a, b] = [line[i], line[i + 1]], a0 = rnd() * TURN, R = a[3] * 0.7, x = a[0] + (b[0] - a[0]) * t + Math.cos(a0) * R, z = a[2] + (b[2] - a[2]) * t + Math.sin(a0) * R, mid = a[1] + (b[1] - a[1]) * t;
  if (deepDistance(x, mid, z) > -0.1) return false;
  const y = deepAlong(x, mid, z, -1);
  if (deepNormal(x, y + 0.02, z)[1] < 0.35 || !apart(bells, x, z, 0.5)) return false;
  const h = between(0.16, 0.42);
  bells.push([x, y - 0.03, z, h, between(0.06, 0.11), rnd() * TURN, rnd(), skyAt(x, y + h, z)]);
  return true;
});

// ---------------------------------------------------------------- ribbon weed, in groves

const weeds: number[][] = [];
const grove = (r: Room, x: number, z: number, spread: number, count: number, tall: [number, number]) => plant(count, () => {
  const a = rnd() * TURN, k = spread * Math.sqrt(rnd()), at = groundIn(r, x + Math.cos(a) * k, z + Math.sin(a) * k, 0.55);
  if (!at || toLane(at[0], at[2]) < 1.5 || !apart(weeds, at[0], at[2], 0.16) || !apart(bells.slice(0, voices), at[0], at[2], 0.6)) return false;
  const height = Math.min(between(...tall) * (1 - 0.35 * (k / spread) ** 2), room(...at) - 0.5);
  if (height < 0.8) return false;
  weeds.push([at[0], at[1] - 0.08, at[2], height, rnd() * TURN, between(0.055, 0.1) * (0.7 + height * 0.09), rnd(), skyAt(at[0], at[1] + height * 0.5, at[2])]);
  return true;
});
for (const [x, z, spread, count] of [[-21.5, -139.6, 2, 46], [-10.6, -138, 2, 44], [-17.2, -143, 1.9, 40], [-19.6, -131.6, 1.5, 22], [-9.8, -131.4, 1.2, 14]]) grove(WELL, x, z, spread, count, [2.2, 4.8]);
for (const [x, z, spread, count] of [[2.6, -117, 2.4, 44], [-14.6, -119, 1.9, 30], [-1, -103.6, 1.8, 26], [-15.6, -104.6, 1.5, 18]]) grove(HALL, x, z, spread, count, [2, 5.2]);
for (const [x, z, spread, count] of [[-54, -102, 3.4, 50], [-50.5, -121, 3.2, 44], [-36, -124.5, 2.6, 34], [-30.5, -94, 2.6, 34]]) grove(BLUE, x, z, spread, count, [5, 10.5]);

// ---------------------------------------------------------------- sea grass

const grass: number[][] = [];
const lawn = (r: Room, count: number, least: number) => plant(count, () => {
  const at = somewhere(r, 0.8);
  if (!at || !apart(grass, at[0], at[2], 0.17)) return false;
  // It grows in meadows, thickest where light falls on the ground.
  const sky = skyAt(at[0], at[1] + 0.25, at[2]), much = noise2(at[0] / 2.4, at[2] / 2.4, 977) + 0.4 * noise2(at[0] / 0.8, at[2] / 0.8, 978) + sky * 0.75;
  if (much < least) return false;
  grass.push([at[0], at[1] - 0.03, at[2], between(0.2, 0.5) * (0.7 + 0.5 * Math.min(1, much)), rnd() * TURN, rnd(), sky]);
  return true;
}, count * 90);
lawn(WELL, 620, 0.22); lawn(HALL, 300, 0.2); lawn(BLUE, 240, 0.34);

// ---------------------------------------------------------------- shelves on the walls

const fans: number[][] = [], [x0, y0, z0, x1, , z1] = DEEP_BOX;
plant(185, () => {
  const p: Vec = [between(x0, x1), between(y0, D.seam - 1.6), between(z0, z1)];
  if (deepDistance(...p) > 0) return false;
  for (let i = 0; i < 40; i++) { const d = -deepDistance(...p); if (d < 0.015) break; const n = deepNormal(...p); for (let c = 0; c < 3; c++) p[c] -= n[c] * d * 0.7; }
  const n = deepNormal(...p), flat = Math.hypot(n[0], n[2]), colony = noise3(p[0] / 2.2, p[1] / 1.6, p[2] / 2.2, 983);
  if (flat < 0.72 || colony < 0.1 || (p[0] < -21 && rnd() < 0.55)) return false;
  // A few in a stack, the largest below.
  const large = between(0.16, 0.5) * (1 + colony), count = 1 + Math.floor(rnd() * 3.4);
  for (let k = 0; k < count; k++) {
    const q: Vec = [p[0] + (rnd() - 0.5) * large * 0.7, p[1] + k * large * between(0.42, 0.62), p[2] + (rnd() - 0.5) * large * 0.7], m = deepNormal(...q), d = deepDistance(...q), f = Math.hypot(m[0], m[2]);
    if (f < 0.6 || Math.abs(d) > 0.5) continue;
    for (let c = 0; c < 3; c++) q[c] += m[c] * d;
    fans.push([...q, m[0] / f, m[2] / f, large * (1 - k * 0.2) * between(0.85, 1.1), rnd(), skyAt(q[0] + m[0] * 0.3, q[1] + 0.1, q[2] + m[2] * 0.3)]);
  }
  return true;
}, 60000);

// ---------------------------------------------------------------- anemones

const anemones: number[][] = [];
const meadow = (r: Room, count: number) => plant(count, () => {
  const first = somewhere(r, 0.7);
  if (!first || !apart(bells.slice(0, voices), first[0], first[2], 0.7) || !apart(anemones, first[0], first[2], 1.6)) return false;
  for (let k = 0, n = 2 + Math.floor(rnd() * 3); k < n; k++) {
    const at = k ? groundIn(r, first[0] + between(-0.75, 0.75), first[2] + between(-0.75, 0.75), 0.6) : first;
    if (!at || !apart(anemones, at[0], at[2], 0.3)) continue;
    const h = between(0.26, 0.52) * (k ? 0.75 : 1.1);
    anemones.push([at[0], at[1] - 0.02, at[2], ...deepNormal(...at), h, rnd(), skyAt(at[0], at[1] + h, at[2])]);
  }
  return true;
});
meadow(WELL, 7); meadow(HALL, 8); meadow(BLUE, 5);

// ---------------------------------------------------------------- roots of the elder

const elder = { x: -8, z: -114 }, roots: number[][][] = [], grow = (from: Vec, radius: number, length: number, lean: Vec, down: number, wild = 0.24): number[][] => {
  const points: number[][] = [[...from, radius]], dir: Vec = [...lean], own = rnd() * 90;
  let [x, y, z] = from;
  for (let done = 0, step = 0.24; done < length; done += step) {
    const s = done / length;
    dir[0] += wild * noise3(done * (wild > 0.3 ? 1.9 : 0.7), own, 1, 991); dir[2] += wild * noise3(done * (wild > 0.3 ? 1.9 : 0.7), own, 5, 991); dir[1] += (-down - dir[1]) * 0.14;
    const l = Math.hypot(...dir), n = deepNormal(x, y, z), near = Math.max(0, 0.6 + deepDistance(x, y, z));
    for (let c = 0; c < 3; c++) dir[c] = dir[c] / l + (s > 0.12 ? n[c] * near * 0.55 : 0);
    x += dir[0] * step; y += dir[1] * step; z += dir[2] * step;
    points.push([x, y, z, radius * (1 - s) ** 0.7 + 0.012]);
  }
  return points;
};
plant(11, () => {
  const large = roots.length < 5, a = rnd() * TURN, r = between(large ? 1 : 2, large ? 5 : 7), x = elder.x + Math.cos(a) * r, z = elder.z + Math.sin(a) * r;
  if (deepDistance(x, HALL.y + 2, z) > -0.5 || roots.some(([p]) => Math.hypot(p[0] - x, p[2] - z) < (large ? 2 : 1.1))) return false;
  const top = deepAlong(x, HALL.y + 2, z, 1), length = Math.min(between(3.2, 6.4) * (large ? 1 : 0.7), top - HALL.floor - 0.8), radius = large ? between(0.15, 0.24) : between(0.06, 0.11);
  const main = grow([x, top + 0.35, z], radius, length, [Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3], 1);
  roots.push(main);
  for (let i = 3, n = large ? 9 : 4; n > 0 && i < main.length - 3; i += 1 + Math.floor(rnd() * 3), n--) { const b = rnd() * TURN, [px, py, pz, pr] = main[i]; roots.push(grow([px, py, pz], pr * 0.34, between(0.9, 2.3), [Math.cos(b) * 0.7, -0.5, Math.sin(b) * 0.7], 1.6, 0.5)); }
  return true;
}, 20000);

// ---------------------------------------------------------------- bubbles

const vents: number[][] = [];
for (const [r, x, z] of [[WELL, -13.2, -139.4], [WELL, -18.6, -134], [HALL, -0.6, -115.6], [HALL, -12.4, -108], [BLUE, -41, -103], [BLUE, -44, -118]] as [Room, number, number][]) {
  const at = groundIn(r, x, z, 0.4);
  if (!at) throw new Error(`No ground for bubbles at ${x}, ${z}`);
  const top = deepAlong(at[0], at[1] + 0.4, at[2], 1);
  vents.push([at[0], at[1], at[2], Math.min(top - 0.12, DEEP_LEVEL - 0.03)]);
}

const plan: DeepPlan = { weeds: rows(weeds), grass: rows(grass), fans: rows(fans), bells: rows(bells), voices, anemones: rows(anemones), roots: roots.map(rows), vents: rows(vents) };
const text = JSON.stringify(plan);
await writeFile(new URL('../public/assets/deep.json', import.meta.url), text);
console.log(`deep.json ${(text.length / 1024).toFixed(0)} KB: ${weeds.length} weeds, ${grass.length} tufts of grass, ${fans.length} shelves, ${bells.length} bells (${voices} sing), ${anemones.length} anemones, ${roots.length} roots, ${vents.length} vents`);
