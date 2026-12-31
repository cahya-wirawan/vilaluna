// Where the grazers sleep, wait for the end of the rain, and drink. No browser code, so tools/test-daily.ts can run it.
import { CONFIG } from '../config.ts';
import type { ForestPlan } from '../world/forestPlan.ts';
import type { Land } from '../world/land.ts';
import { apart, headingTo } from './easing.ts';
import type { Obstacle, Paths, Spot } from './paths.ts';
import type { WaterLevel } from './range.ts';

const N = CONFIG.wildlife.daily.nest, D = CONFIG.wildlife.daily.drink;

/** A tree to be under. */
export interface Canopy extends Spot { /** How far its leaves reach, and the width of its trunk. */ r: number; trunk: number; /** The player has planted it. */ own?: boolean; /** Where its roots lie on the ground. */ roots?: readonly Spot[] }
/** Where one of them is to be, and the way it faces there. It comes from `from` and leaves for `out`, both in a straight line. */
export interface Berth extends Spot { yaw: number; from: Spot; out: Spot | null; /** Height of the water that its lips can reach. */ water?: number }
/** For the bold one, the other one, and the young one between them. Then for the little one, if there is one, between the bold one and the young one. */
export interface Nest { tree: Canopy; berths: Berth[] }
/** Who else sleeps there besides the two grown ones: the sizes of the young one and of the little one, 0 if there is none. */
export interface Party { young: number; little: number }
const CHILD: Party = { young: 0, little: 0 }, HALF = 0.62, SIZE = CONFIG.wildlife.grazers.size, G = CONFIG.wildlife.grazers.young;

/** Where they lie beside each other: metres to the right of the middle, in the order of the berths. */
export const rowOf = ({ young, little }: Party): number[] => {
  const [left, right] = N.beside, more = HALF * Math.max(0, young - G.grow.size);
  if (!little) return [-left - more, right + more, 0];
  const at = -HALF * (Math.max(young, G.grow.size) + little) - N.gap, far = at - HALF * (little + SIZE[0]) - N.gap, mate = right + more, middle = (far + mate) / 2;
  return [far - middle, mate - middle, -middle, at - middle];
};
/** From one edge to the other, in steps of no more than that. */
const across = (from: number, to: number, step: number): number[] => { const n = Math.ceil((to - from) / step); return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n); };

/** Lips of a grazer that stands and drinks are this far in front of its middle, in body units. */
export const LIPS_AHEAD = 2.42;
/** How far below and above its feet it can drink, in body units. */
const REACH = [-0.8, 0.3];

/** Trees that are wide enough to be under. */
export const canopiesOf = (plan: ForestPlan): Canopy[] => plan.plants.flatMap((p) => {
  const { radius, trunk } = plan.kinds[p[9]];
  return trunk > 0 && radius * p[4] > 2.4 ? [{ x: p[0], z: p[2], r: radius * p[4], trunk: trunk * p[4] }] : [];
});

/** Plants that nobody likes to lie on. */
export const bushesOf = (plan: ForestPlan): Spot[] => plan.plants.flatMap((p) => { const { name, height, radius, trunk } = plan.kinds[p[9]]; return !trunk && !name.startsWith('vine') && height * p[4] > 0.75 && radius * p[4] > 0.45 ? [{ x: p[0], z: p[2] }] : []; });

/** From the frame of a body, x to its right and z behind it, to the land. */
const frame = ({ x, z }: Spot, yaw: number) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (u: number, v: number): Spot => ({ x: x + u * c + v * s, z: z + v * c - u * s }); };

export class Beds {
  readonly trees: Canopy[];
  private readonly land: Land;
  private readonly paths: Paths;
  private readonly bushes: readonly Spot[];

  constructor(land: Land, paths: Paths, trees: Canopy[], bushes: readonly Spot[] = []) { this.land = land; this.paths = paths; this.trees = trees; this.bushes = bushes; }

  /** The best place under a tree for all of them. `last`: where they have been before, which they like. `taken`: somebody is there already. */
  find(near: Spot, reach: number, last: Nest | null = null, taken: (p: Spot) => boolean = () => false, party = CHILD): Nest | null {
    const row = rowOf(party);
    const far = (t: Canopy) => apart(t, near) - (t.own ? N.own : 0) - (last?.tree === t ? N.same : 0);
    let best: Nest | null = null, least = Infinity;
    for (const tree of this.trees.filter((t) => apart(t, near) < reach && this.paths.free(near.x, near.z)).sort((a, b) => far(a) - far(b))) {
      // The nearest one will do, unless the next is much more comfortable.
      if (far(tree) * 0.03 >= least) break;
      const spot = this.under(tree, taken, row);
      if (!spot || spot.cost + far(tree) * 0.03 >= least || !this.paths.route(near, spot.nest.berths[0].from, reach * 2.2)) continue;
      best = spot.nest;
      least = spot.cost + far(tree) * 0.03;
    }
    return best;
  }

  /** Tries places around the trunk. `cost`: how uneven and how bare the ground is, and how far from the trunk. */
  private under(tree: Canopy, taken: (p: Spot) => boolean, row: readonly number[]): { nest: Nest; cost: number } | null {
    const { paths } = this, near = [...paths.around(tree, tree.r + 6), ...(tree.roots ?? []).map((r) => ({ ...r, r: 0.38 }))], bushes = this.bushes.filter((b) => apart(b, tree) < tree.r + 3), [left, right] = row, lanes = row.length > 3 ? row : [left, right], ends = [left, right] as const;
    let nest: Nest | null = null, least = Infinity;
    for (const d of [tree.trunk + 2.2, tree.trunk + 2.9, tree.trunk + 3.7, tree.trunk + 5, tree.trunk + 6.5, tree.trunk + 8]) {
      if (d > tree.r * 0.85) break;
      for (let a = 0; a < 16; a++) for (let n = 0; n < 12; n++) {
        const middle = { x: tree.x + Math.sin(a * 0.3927) * d, z: tree.z + Math.cos(a * 0.3927) * d }, yaw = n * 0.5236 + 0.2, at = frame(middle, yaw);
        if (!lanes.every((u) => [0, 1.4, N.behind, -1.4, -N.front].every((v) => { const p = at(u, v); return paths.free(p.x, p.z); })) || taken(middle)) continue;
        const bare = [-1.6, 0, 1.6].reduce((sum, u) => sum + [-2, 0, 1.4].reduce((s, v) => { const p = at(u, v); return s + 1 - Math.min(1, this.land.fertility(p.x, p.z)); }, 0), 0) / 9, cost = this.rough(middle, at, ends) + N.green * bare + (0.06 * d) / tree.trunk ** 0.3 + 0.1 * bushes.filter((b) => [-1.2, 0, 1.2].some((u) => [-1.8, 0, 1.2].some((v) => apart(b, at(u, v)) < 0.9))).length;
        if (cost >= least || !this.roomy(near, at, ends) || !lanes.every((u) => paths.clear(at(u, N.behind), at(u, -N.front)))) continue;
        least = cost;
        nest = { tree, berths: row.map((u, i) => ({ ...at(u, -N.ahead[Math.min(2, i)]), yaw, from: at(u, N.behind), out: at(u, -N.front) })) };
      }
    }
    return nest && { nest, cost: least };
  }

  /** How far the ground is from level, in metres. Too much is as bad as anything. */
  private rough(middle: Spot, at: (u: number, v: number) => Spot, [left, right]: readonly [number, number]): number {
    const y = this.land.height(middle.x, middle.z);
    let most = 0;
    for (const u of across(left - 0.73, right + 0.84, 0.81)) for (const v of [-2.6, -1.8, -1, 0, 1, 1.7]) { const p = at(u, v); most = Math.max(most, Math.abs(this.land.height(p.x, p.z) - y)); }
    return most > N.even ? Infinity : most * 2;
  }

  /** Nothing hard below bodies, heads and tails. */
  private roomy(near: readonly Obstacle[], at: (u: number, v: number) => Spot, [left, right]: readonly [number, number]): boolean {
    for (const u of across(left - 0.63, right + 0.64, 0.93)) for (const v of [-2.8, -1.9, -0.9, 0, 0.9, 1.9]) { const p = at(u, v); if (near.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + N.room)) return false; }
    return true;
  }
}

/** Around something on open ground, each of them facing it, and with as little walking around each other as possible. `all`: who sleeps there. `taken`: somebody is there already. */
export const ringAround = (what: Spot & { r: number }, all: readonly (Spot & { size: number })[], paths: Paths, small: Paths, taken: (p: Spot) => boolean = () => false): Nest | null => {
  const V = CONFIG.bud.vigil;
  let least = Infinity, best: Nest | null = null;
  for (let i = 0; i < 96; i++) {
    const start = (i >> 1) * 0.1309, side = i % 2 ? 1 : -1, berths = all.map(({ size }, k): Berth | null => {
      const yaw = start + side * V.turns[k], r = what.r + V.nose * size, at = frame(what, yaw), ways = k < 2 ? paths : small, [p, from] = [at(0, r), at(0, r + N.behind)];
      return [0, 1, 2, 3].every((n) => { const q = at(0, r + (n * N.behind) / 3); return ways.free(q.x, q.z) && !taken(q); }) && ways.clear(from, p) ? { ...p, yaw, from, out: null } : null;
    });
    if (!berths.every((b): b is Berth => b !== null)) continue;
    const way = berths.reduce((sum, b, k) => sum + apart(all[k], b.from), 0);
    if (way < least) { least = way; best = { tree: { x: what.x, z: what.z, r: what.r, trunk: what.r }, berths }; }
  }
  return best;
};

/** Places on the banks of the pools. */
export class Banks {
  private readonly land: Land;
  private readonly level: WaterLevel;

  constructor(land: Land, level: WaterLevel) { this.land = land; this.level = level; }

  /** Where one of this size can drink, around all pools near a place, the closest first. */
  private around(near: Spot, reach: number, size: number, paths: Paths): Berth[] {
    const out: Berth[] = [];
    for (const pool of CONFIG.world.pools) {
      if (apart(pool, near) > reach + pool.rx) continue;
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), edge = 1 / Math.hypot(dx / pool.rx, dz / pool.rz);
        // As close to the water as it can stand.
        for (let r = edge - 0.4; r < edge + 3.4; r += 0.3) {
          const p = { x: pool.x + dx * r, z: pool.z + dz * r };
          if (!paths.free(p.x, p.z)) continue;
          const yaw = headingTo(p, pool), at = frame(p, yaw), lips = at(0, -LIPS_AHEAD * size), neck = at(0, -LIPS_AHEAD * 0.87 * size), water = this.level(lips.x, lips.z), rise = (water - this.land.height(p.x, p.z)) / size, from = at(0, 2.2 * size + 0.8);
          // Water below the whole muzzle: on a flat bank the chin would lie on the ground before the lips are wet.
          if (water - this.land.height(lips.x, lips.z) > 0.05 && water - this.land.height(neck.x, neck.z) > 0.02 && rise > REACH[0] && rise < REACH[1] && paths.clear(p, from)) { out.push({ ...p, yaw, from, out: null, water }); break; }
        }
      }
    }
    return out.sort((p, q) => apart(p, near) - apart(q, near));
  }

  /** A place for each of the two grown ones, beside each other. */
  pair(near: Spot, sizes: readonly number[], paths: Paths): [Berth, Berth] | null {
    const [least, most] = D.apart, first = this.around(near, D.reach, sizes[0], paths), second = this.around(near, D.reach, sizes[1], paths);
    for (const a of first) {
      const b = second.filter((q) => apart(a, q) > least && apart(a, q) < most).sort((p, q) => apart(p, a) - apart(q, a))[0];
      if (b && paths.route(near, a.from, D.reach * 2)) return [a, b];
    }
    return null;
  }

  /** And one for the young one, close to its mother but not in front of anybody. */
  beside(mother: Berth, others: readonly Spot[], size: number, paths: Paths): Berth | null {
    return this.around(mother, 6, size, paths).find((p) => others.every((o) => apart(o, p) > 1.75)) ?? null;
  }
}
