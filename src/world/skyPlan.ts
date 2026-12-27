// The eight floating rocks that no way leads to, and what waits on each: where it is, how it is built, and what of it is solid. No browser
// code, so tools/test-rocks.ts can use it.
import { CONFIG } from '../config.ts';
import { clamp, lerp, unit, type Point } from '../wildlife/sculpt.ts';
import type { IslandPlan, TreeRow } from './islands.ts';
import { random } from './noise.ts';
import type { CollisionMesh, Physics } from './physics.ts';

const R = CONFIG.skyRocks, TAU = Math.PI * 2;
type Spot = { x: number; z: number };
type Place = Spot & { y: number };

export const SKY_ROCKS = ['harp', 'nest', 'pool', 'lily', 'sleepers', 'seat', 'cups', 'vent'] as const;
export type SkyName = (typeof SKY_ROCKS)[number];
export const SKY_TITLES: Readonly<Record<SkyName, string>> = {
  harp: 'The harp of the wind', nest: 'The cradle in the sky', pool: 'The pool of stars', lily: 'Where the cloud lilies grow',
  sleepers: 'The tree that flies', seat: 'The seat above the clouds', cups: 'The stairs of dew', vent: 'The breathing rock',
};

/** One of them. `y`: height of the ground in its middle. `ground`: height of the rock around it. */
export interface SkySpot extends Place { readonly name: SkyName; readonly title: string; readonly r: number; /** Its rock, in the list of rocks. */ readonly rock: number; ground(x: number, z: number): number }

/** Where the middles are. */
export const skyMiddles = ({ items }: Pick<IslandPlan, 'items'>): (Spot & { name: SkyName; rock: number; r: number })[] =>
  SKY_ROCKS.map((name) => { const [rock, x, z, r] = R.at[name]; return { name, rock, r, x: items[rock].x + x, z: items[rock].z + z }; });

/** The upper side of a mesh around a place, as a small map. */
class Patch {
  private readonly map: Float32Array;
  private readonly n: number;
  private readonly x: number;
  private readonly z: number;
  private readonly cell = 0.16;

  constructor({ positions: p, indices }: CollisionMesh, at: Spot, half: number) {
    const n = this.n = Math.ceil((2 * half) / this.cell) + 1, { cell } = this, x0 = this.x = at.x - half, z0 = this.z = at.z - half, map = this.map = new Float32Array(n * n).fill(-1e3);
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3], ax = (p[a] - x0) / cell, az = (p[a + 2] - z0) / cell, bx = (p[b] - x0) / cell, bz = (p[b + 2] - z0) / cell, cx = (p[c] - x0) / cell, cz = (p[c + 2] - z0) / cell;
      const from = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 1e-3)), to = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx) + 1e-3)), low = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 1e-3)), high = Math.min(n - 1, Math.floor(Math.max(az, bz, cz) + 1e-3));
      if (from > to || low > high) continue;
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-9) continue;
      for (let j = low; j <= high; j++) for (let i = from; i <= to; i++) {
        const u = ((bx - i) * (cz - j) - (cx - i) * (bz - j)) / area, v = ((cx - i) * (az - j) - (ax - i) * (cz - j)) / area, w = 1 - u - v;
        if (Math.min(u, v, w) < -1e-3) continue;
        const y = p[a + 1] * u + p[b + 1] * v + p[c + 1] * w;
        if (y > map[j * n + i]) map[j * n + i] = y;
      }
    }
  }

  height(x: number, z: number): number {
    const { n, map } = this, u = clamp((x - this.x) / this.cell, 0, n - 1.001), v = clamp((z - this.z) / this.cell, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i;
    return lerp(lerp(map[o], map[o + 1], a), lerp(map[o + n], map[o + n + 1], a), b);
  }
}

/** `shape`: what rock `i` looks like from close by. */
export const skySpots = (islands: Pick<IslandPlan, 'items'>, shape: (rock: number) => CollisionMesh): SkySpot[] => skyMiddles(islands).map(({ name, rock, r, x, z }) => {
  const patch = new Patch(shape(rock), { x, z }, r + 2.2);
  return { name, title: SKY_TITLES[name], rock, r, x, z, y: patch.height(x, z), ground: (px, pz) => patch.height(px, pz) };
});

/** Height of the ground beside the middle, seen from there. */
const around = (s: SkySpot) => (x: number, z: number): number => s.ground(s.x + x, s.z + z) - s.y;

// ------------------------------------------------------------ the harp

/** A thick bough goes up on the right, bends over and comes down on the left. Another one springs from the left side and leads down to the foot of the right. Strings hang between them. Everything is seen from the middle. */
export interface HarpPlan { arch: Point[]; board: Point[]; strings: { top: Point; foot: Point }[] }
export const harpPlan = (s: SkySpot): HarpPlan => {
  const ground = around(s), H = R.harp, wide = 1.62, left = ground(-wide, 0), right = ground(wide, 0);
  const arch = Array.from({ length: 41 }, (_, i): Point => {
    const a = (i / 40) * Math.PI, c = Math.cos(a), up = Math.sin(a);
    return [wide * c + 0.13 * Math.sin(2 * a), lerp(left, right, (1 + c) / 2) - 0.22 + (3.62 + 0.42 * c) * up ** 0.7 + 0.05 * Math.sin(a * 7), 0.17 * Math.sin(2 * a + 0.4) - 0.06];
  });
  const from = arch.reduce((best, p) => (p[0] < 0 && Math.abs(p[1] - left - 1.55) < Math.abs(best[1] - left - 1.55) ? p : best), arch[40]), to: Point = [1.5, right + 0.12, 0.02];
  const board = Array.from({ length: 15 }, (_, i): Point => { const t = i / 14; return [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - 0.3 * Math.sin(Math.PI * t) + 0.02 * Math.sin(t * 17), lerp(from[2], to[2], t) + 0.07 * Math.sin(t * 5)]; });
  const on = (line: Point[], x: number): Point => { for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) { const t = (x - a[0]) / (b[0] - a[0]); return [x, lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; } } return line[0]; };
  const top = arch.slice(4, 37);
  return { arch, board, strings: Array.from({ length: H.strings }, (_, i) => { const x = lerp(-H.half, H.half, i / (H.strings - 1)); return { top: on(top, x), foot: on(board, x) }; }) };
};

// ------------------------------------------------------------ the pool

/** `level`: height of its water, seen from the middle. */
export interface PoolPlan {
  readonly level: number;
  /** How far from the middle the water ends in a direction, and the moss around it. */
  shore(a: number): number;
  edge(a: number): number;
  /** The bank of moss that holds the water. `e`: 0 at the water, 1 where it meets the rock. */
  bank(a: number, e: number): Point;
}
export const poolPlan = (s: SkySpot): PoolPlan => {
  const ground = around(s), P = R.pool, N = 48, shore = (a: number) => P.water * (1 + 0.07 * Math.sin(a * 2 + 0.7) + 0.045 * Math.sin(a * 3 + 2.1));
  let most = -Infinity;
  for (let k = 0; k <= 6; k++) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, d = (shore(a) * k) / 6; most = Math.max(most, ground(Math.cos(a) * d, Math.sin(a) * d)); }
  const level = most + P.above;
  // The moss reaches down so far that one can walk up on it.
  const far = Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU; let d = P.bank; while (d < P.farthest && level - ground(Math.cos(a) * d, Math.sin(a) * d) > (d - P.water) * P.steep) d += 0.06; return d; });
  const smooth = far.map((_, i) => { let sum = 0, all = 0; for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k); sum += w * Math.max(far[(i + k + N) % N], far[i] - 0.3); all += w; } return sum / all; });
  const edge = (a: number): number => { const u = ((a / TAU) % 1 + 1) * N, i = Math.floor(u); return lerp(smooth[i % N], smooth[(i + 1) % N], u - i); };
  return {
    level, shore, edge,
    bank: (a, e) => {
      const d = lerp(shore(a), edge(a), e), x = Math.cos(a) * d, z = Math.sin(a) * d, t = 0.55 * e ** 1.25 + 0.45 * e * e * (3 - 2 * e), rise = 0.05 * Math.sin(Math.PI * Math.min(1, e * 2.2)) * (1 + 0.5 * Math.sin(a * 5)) + 0.09 * (d - shore(a)) * (1 - e) * (Math.sin(a * 4 + e * 3) * 0.5 + Math.sin(a * 7 - e * 5 + 1) * 0.5);
      return [x, Math.max(lerp(level + 0.015 + rise, ground(x, z) - 0.06, t), ground(x, z) - 0.06), z];
    },
  };
};

// ------------------------------------------------------------ the small tree

export interface Bough { points: Point[]; from: number; to: number }
/** `perches`: where a moth hangs, and which way it looks from the tree. */
export interface SmallTree { boughs: Bough[]; perches: { at: Point; yaw: number }[] }
export const smallTree = (s: SkySpot): SmallTree => {
  const rnd = random(6151), low = around(s)(0, 0), trunk = Array.from({ length: 9 }, (_, i): Point => { const t = i / 8; return [0.13 * Math.sin(t * 4.2) + 0.1 * t, low - 0.15 + 1.75 * t, 0.12 * Math.sin(t * 3.1 + 1) - 0.1]; });
  const boughs: Bough[] = [{ points: trunk, from: 0.115, to: 0.06 }], perches: SmallTree['perches'] = [], twigs: Bough[] = [];
  for (let k = 0; k < 9; k++) {
    const t = 0.52 + 0.48 * (k / 8), base = trunk[Math.round(t * 8)], a = k * 2.39996 + 0.5, long = lerp(1.15, 0.62, k / 8) * (0.85 + 0.3 * rnd()), rise = lerp(0.42, 1.05, k / 8), at = (u: number): Point => [base[0] + Math.cos(a + 0.35 * u) * long * u, base[1] + rise * long * (1.35 * u - 0.55 * u * u), base[2] + Math.sin(a + 0.35 * u) * long * u];
    twigs.push({ points: [0, 0.2, 0.4, 0.6, 0.8, 1].map(at), from: 0.042, to: 0.009 });
    for (let q = 0; q < 3; q++) {
      const u0 = 0.42 + 0.24 * q, root = at(u0), b = a + (q % 2 ? 1 : -1) * (0.75 + 0.3 * rnd()), l = 0.42 * (1 - 0.2 * q) * (0.8 + 0.4 * rnd());
      twigs.push({ points: [0, 0.34, 0.67, 1].map((u): Point => [root[0] + Math.cos(b) * l * u, root[1] + l * (0.62 * u - 0.32 * u * u), root[2] + Math.sin(b) * l * u]), from: 0.017, to: 0.006 });
    }
  }
  boughs.push(...twigs);
  // Along all twigs, the same distance apart, from the tips inward.
  const places = twigs.flatMap(({ points }) => { const out: { at: Point; yaw: number; tip: number }[] = [], n = points.length - 1; for (let i = 0; i < 6; i++) { const u = 1 - i * 0.15, f = u * n, j = Math.min(n - 1, Math.floor(f)), [p, q] = [points[j], points[j + 1]], w = f - j; if (u < 0.34) break; out.push({ at: [lerp(p[0], q[0], w), lerp(p[1], q[1], w), lerp(p[2], q[2], w)], yaw: Math.atan2(q[2] - p[2], q[0] - p[0]) + (i % 2 ? 1 : -1) * (0.7 + 0.8 * rnd()), tip: i + rnd() * 0.5 }); } return out; });
  places.sort((p, q) => p.tip - q.tip);
  for (const { at, yaw } of places) if (perches.length < R.moths.count && perches.every((p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]) > 0.085)) perches.push({ at, yaw });
  return { boughs, perches };
};

// ------------------------------------------------------------ the cups

/** `at`: the middle of the cup at its lip. `joint`: where it is held. `pour`: the direction in which it tips, and `to`: where its water lands. */
export interface CupPlan { at: Point; joint: Point; pour: Point; to: Point; r: number }
/** The last one pours into a small basin on the ground. */
export const cupPlan = (s: SkySpot): { stalk: Point[]; cups: CupPlan[]; basin: Point } => {
  const ground = around(s), n = R.cups.count, high = (i: number) => lerp(2.02, 0.52, i / (n - 1)), axis = (y: number): Point => [0.07 * Math.sin(y * 2.3 + 0.4), y, 0.06 * Math.sin(y * 1.9 + 2)];
  const round = (i: number) => 0.9 + i * 1.08, middle = (i: number): Point => { const a = round(i), y = high(i), [x, , z] = axis(y), out = lerp(0.36, 0.5, i / (n - 1)); return [x + Math.cos(a) * out, y, z + Math.sin(a) * out]; };
  const a = round(n - 1) + 0.5, bx = Math.cos(a) * 0.98, bz = Math.sin(a) * 0.98, basin: Point = [bx, ground(bx, bz) + 0.07, bz], cups = Array.from({ length: n }, (_, i): CupPlan => {
    const at = middle(i), to = i + 1 < n ? middle(i + 1) : basin, [x, , z] = axis(at[1] - 0.12);
    return { at, joint: [lerp(x, at[0], 0.42), at[1] - 0.13, lerp(z, at[2], 0.42)], pour: unit([to[0] - at[0], 0, to[2] - at[2]]), to, r: lerp(0.15, 0.2, i / (n - 1)) };
  });
  return { stalk: Array.from({ length: 16 }, (_, i) => axis(lerp(ground(0, 0) - 0.12, 2.3, i / 15))), cups, basin };
};

// ------------------------------------------------------------ the lilies

/** The plants that grow there and nowhere else. */
export const skyPlants = (spots: readonly SkySpot[]): TreeRow[] => {
  const s = spots.find((a) => a.name === 'lily')!;
  return R.lilies.map(([x, z, size], i): TreeRow => [s.x + x, s.ground(s.x + x, s.z + z) - 0.02, s.z + z, i * 2.39996, size, 1, (0.35 + i * 0.618) % 1, 1, 0, 'lily0']);
};

// ------------------------------------------------------------ what is solid

/** Boughs, the small tree, the stalk of the cups and the bank of the pool. Its water carries people. The nest is soft, see `SkyRocks.bodies`. */
export const addSkyRocks = (physics: Physics, spots: readonly SkySpot[]): void => {
  for (const s of spots) {
    const post = (line: readonly Point[], from: number, to: number, most = Infinity, every = 2) => { for (let i = 0; i + 1 < line.length; i += every) { const [a, b] = [line[i], line[Math.min(line.length - 1, i + every)]]; if (Math.min(a[1], b[1]) > most) continue; physics.addCapsule(s.x + a[0], s.y + a[1], s.z + a[2], s.x + b[0], s.y + b[1], s.z + b[2], lerp(from, to, i / line.length), true); } };
    if (s.name === 'harp') { const { arch, board } = harpPlan(s); post(arch, 0.15, 0.15, 2.8, 3); post(board, 0.07, 0.07); }
    if (s.name === 'sleepers') post(smallTree(s).boughs[0].points, 0.12, 0.08);
    if (s.name === 'cups') post(cupPlan(s).stalk, 0.07, 0.05, 2, 3);
    if (s.name !== 'pool') continue;
    const N = 36, { level, bank } = poolPlan(s), positions = [s.x, s.y + level, s.z], indices: number[] = [], rings = [0, 0.12, 0.35, 0.6, 0.85, 1];
    for (const e of rings) for (let i = 0; i < N; i++) { const [x, y, z] = bank((i / N) * TAU, e); positions.push(s.x + x, s.y + (e === 0 ? level : y), s.z + z); }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      indices.push(0, 1 + j, 1 + i);
      for (let k = 1; k < rings.length; k++) { const a = 1 + (k - 1) * N, b = 1 + k * N; indices.push(a + i, a + j, b + i, b + i, a + j, b + j); }
    }
    physics.addTerrain({ positions: new Float32Array(positions), indices: new Uint32Array(indices) }, true);
  }
};
