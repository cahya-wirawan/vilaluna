// What grows where, as numbers. Nothing here draws anything, so tests and tools can use it without a browser.
import type { WaveTree } from '../rendering/lightWaves.ts';

/** A number of its own for every plant, 0 to 1. The shaders get the same one. */
export const individual = (index: number): number => (index * 0.61803 + 0.17) % 1;

/** Written by tools/bake-forest.ts. */
export interface ForestPlan {
  kinds: { name: string; height: number; radius: number; trunk: number; /** Drawn as one thin-skinned mesh. */ skin?: boolean }[];
  heroCapsules: number[][];
  /** The same for the old tree of the Windmoor. */
  oldCapsules: number[][];
  plants: number[][];
}

/** Everything with a trunk counts as a tree: it stands in the way, answers a hand with its sap and passes light on at night. */
export const isTree = (kind: ForestPlan['kinds'][number]): boolean => kind.trunk > 0;
/** Small plants that open, and let seeds go. */
const blooms = (name: string) => /^(bell|globe|lily)/.test(name);

/** The trees that pass light on at night, hero tree first. */
export const waveTrees = (plan: ForestPlan): WaveTree[] => plan.kinds.flatMap((k, kind) => !isTree(k) ? [] : [{ ...k, kind }]).flatMap(({ height, radius, kind }) =>
  plan.plants.filter((r) => r[9] === kind).map((r, i) => ({ x: r[0], y: r[1], z: r[2], height: height * r[4], radius: radius * r[4], random: individual(i) })));

export interface Flower { x: number; y: number; z: number; individual: number }
/** Bell flowers, drift-globes and cloud lilies, which answer when someone hums. `y` is the height of the blossoms. */
export const flowersOf = (plan: ForestPlan): Flower[] => plan.kinds.flatMap(({ name, height }, kind) =>
  !blooms(name) ? [] : plan.plants.filter((r) => r[9] === kind).map((r, i) => ({ x: r[0], y: r[1] + height * r[4], z: r[2], individual: individual(i) })));

/** A plant within reach of a hand. `radius` is that of its leaves, `trunk` that of a tree's wood. */
export interface Plant { x: number; y: number; z: number; kind: 'tree' | 'bell' | 'fern'; /** Its name without the number of the variant. */ species: string; /** The same number that its shader gets. */ individual: number; height: number; radius: number; trunk: number }
/** Trees, flowers and undergrowth that answer a touch. Hanging vines are left out. */
export const touchable = (plan: ForestPlan): Plant[] => {
  const seen = plan.kinds.map(() => 0);
  return plan.plants.flatMap((r): Plant[] => {
    const { name, height, radius, trunk } = plan.kinds[r[9]], own = individual(seen[r[9]]++), kind = trunk > 0 ? 'tree' : blooms(name) ? 'bell' : name.startsWith('vine') ? null : 'fern';
    return kind ? [{ x: r[0], y: r[1], z: r[2], kind, species: name.replace(/\d+$/, ''), individual: own, height: height * r[4], radius: radius * r[4], trunk: trunk * r[4] }] : [];
  });
};
