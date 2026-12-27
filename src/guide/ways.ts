// Where the guide stands and walks. tools/test-guide.ts walks all of it with the real collision mesh.
import { CONFIG } from '../config.ts';
import type { Spot } from '../wildlife/paths.ts';

const { cave, deep, pads, pools, heroTree } = CONFIG.world, spot = (x: number, z: number): Spot => ({ x, z }), tarn = pools.find((p) => p.name === 'tarn')!;

/** On the land. It finds its own way from one to the next. */
export const LAND = {
  overlook: spot(4.4, 40.2), clearing: spot(4.6, 24.2),
  flowers: spot(1.6, 26.2),
  lookout: spot(1, 38.5),
  bells: spot(-0.4, 26.6),
  moss: spot(5.2, 30.2),
  /** By the great pool. */
  shore: spot(-30, -23.2), pool: spot(-18, -18.6), foot: spot(-26.2, -17),
  /** Below the back wall, on the way to the bridge. */
  stream: spot(-29, 47.5), brook: spot(-33.5, 46), root: spot(-46.9, 42.6),
  fen: spot(4.2, -118.5), view: spot(-1.5, -122), striders: spot(1.2, -136.5),
  heath: spot(128.4, 8.4), tarn: spot(125.6, -7.4),
  stones: spot(124.6, 41.4),
  fall: spot(-2.4, -5.2),
  /** Toward the carved stone that waits for rain, and in front of it. */
  slab: spot(16.8, -4.6), carving: spot(12.9, -4.9),
  /** Where one sees the first of the old lamp flowers, and beside it. */
  dusk: spot(3.2, 38.6), lamp: spot(6.9, 38.3),
};

/** Up the bridge of roots: every sixth step of it, and into the garden. */
export const bridgeWay = (path: readonly (readonly number[])[]): Spot[] => [...path.filter((_, i) => i % 6 === 0 || i === path.length - 1).map(([x, , z]) => spot(x, z)), spot(-40.2, -2.8)];

export const PADS: readonly Spot[] = pads.way.map(([x, z]) => spot(x, z));
export const CAVE_WAY: readonly Spot[] = [cave.outside, spot(-9.2, -0.6), ...cave.path.map(([x, , z]) => spot(x, z)), spot(cave.halls[0].x - 1.6, cave.halls[0].z - 1.4)];
/** The two crystals that the guide touches, and from there back to the middle of the hall, around the carved stone. */
export const CRYSTALS = [spot(8, 11.9), spot(12, 15.1)] as const;
export const CAVE_BACK: readonly Spot[] = [spot(11.1, 15.6), spot(10.2, 16.8), spot(cave.halls[0].x, cave.halls[0].z)];
/** Below the ponds of the Lowfen: from the shore into the water, down the well, through the arch into the hall, and out into the blue. */
export const DEEP = {
  shore: deep.outside, pond: spot(-15.3, -137.8),
  well: [{ x: -15.4, y: -16.6, z: -137 }, { x: -15.6, y: -21.6, z: -135.6 }],
  hall: [{ x: -14.4, y: -22.9, z: -131.4 }, { x: -12.6, y: -23, z: -126 }, { x: -10.2, y: -22.7, z: -119.6 }, { x: -5.6, y: -22.8, z: -111.6 }],
  blue: [{ x: -14, y: -22.9, z: -110.8 }, { x: -24, y: -24.1, z: -110 }, { x: -30.5, y: -24.6, z: -109.4 }],
};
export const PLACES = { foot: spot(-25.7, -9), tarn: spot(tarn.x, tarn.z), tree: spot(heroTree.x, heroTree.z) };
