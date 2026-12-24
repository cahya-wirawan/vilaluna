// Who answers whom. A touch in the Lowfen, on the Windmoor or on the root bridge reaches further than the hand: lanterns pass
// it on, globes let go of their seeds when the wind comes by, and roots carry it along. Plain sums, so that they can be tested.
import { CONFIG } from '../config.ts';
import type { Plant } from './forestPlan.ts';
import type { GardenPlan } from './garden.ts';

const A = CONFIG.answers, RAIL = CONFIG.world.islands.garden.bridge.rail;
type Place = { x: number; y: number; z: number };

const nearest = (from: Place, all: readonly Plant[], within: number, most: number): { plant: Plant; far: number }[] =>
  all.map((plant) => ({ plant, far: Math.hypot(plant.x - from.x, plant.z - from.z) })).filter(({ far }) => far > 0.1 && far < within).sort((a, b) => a.far - b.far).slice(0, most);

/** Lantern-caps that a touched one wakes, nearest first, and the seconds until the light reaches each. */
export const relay = (from: Place, trees: readonly Plant[]): { plant: Plant; after: number }[] =>
  nearest(from, trees.filter((t) => t.species === 'lantern' || t.species === 'elder'), A.lanterns.within, A.lanterns.most).map(({ plant, far }) => ({ plant, after: 0.7 + far / A.lanterns.speed }));

/** Drift-globes that a called gust sets free, and the seconds until it gets there. */
export const stirred = (from: Place, plants: readonly Plant[]): { plant: Plant; after: number }[] =>
  nearest(from, plants.filter((p) => p.species === 'globe'), A.wind.reach * 0.7, A.wind.globes).map(({ plant, far }) => ({ plant, after: 0.25 + far / A.wind.speed }));

/** Where the view meets a handrail of the bridge, if it does so within `reach` metres. */
export const railAt = ({ path, width }: GardenPlan, eye: Place, ahead: Place, reach: number): Place | null => {
  let best: Place | null = null, least = 0.3;
  for (const [x, y, z, sx, sz] of path) {
    if (Math.abs(x - eye.x) > reach + 1.5 || Math.abs(z - eye.z) > reach + 1.5) continue;
    for (const side of [-1, 1]) {
      const px = x + sx * side * (width / 2), py = y + RAIL - 0.08, pz = z + sz * side * (width / 2), dx = px - eye.x, dy = py - eye.y, dz = pz - eye.z, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (along < 0.2 || along > reach) continue;
      const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
      // The one in front counts, not the one behind it.
      if (off + along * 0.05 < least) { least = off + along * 0.05; best = { x: px, y: py, z: pz }; }
    }
  }
  return best;
};

/** Places along the bridge that sing when its roots are touched: `share` is 0 at the land and 1 in the garden. */
export const singingRoots = ({ path }: GardenPlan, from: Place): { at: Place; share: number; after: number }[] =>
  Array.from({ length: A.roots.notes }, (_, i) => {
    const share = i / (A.roots.notes - 1), [x, y, z] = path[Math.round(share * (path.length - 1))];
    return { at: { x, y: y + 0.6, z }, share, after: 0.15 + Math.hypot(x - from.x, y - from.y, z - from.z) / CONFIG.rings.speed };
  });
