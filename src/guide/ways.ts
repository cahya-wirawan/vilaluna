// Where the guide stands and walks. tools/test-guide.ts walks all of it with the real collision mesh.
import { CONFIG } from '../config.ts';
import type { Spot } from '../wildlife/paths.ts';
import { crownRests, crownWay } from '../world/crownPlan.ts';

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
  /** At the foot of the green hill with the tree of the year, on top of it, and where the seedkeepers live nearby. */
  rise: spot(-35.6, 43.6), hill: spot(-41, 39.7), keepers: spot(-51.6, 45.8),
  fen: spot(4.2, -118.5), view: spot(-1.5, -122), striders: spot(1.2, -136.5),
  /** On the Windmoor: where one comes over the pass, in the middle of it, by the lake, and before the hollow rocks at its edge. */
  pass: spot(93, 43.6), heath: spot(128.4, 8.4), tarn: spot(124, -1.8), edge: spot(171, 9.8),
  stones: spot(124.6, 41.4),
  fall: spot(-2.4, -5.2),
  /** Toward the carved stone that waits for rain, and in front of it. */
  slab: spot(16.8, -4.6), carving: spot(12.9, -4.9),
  /** Where one sees the first of the old lamp flowers, and beside it. */
  dusk: spot(3.2, 38.6), lamp: spot(6.9, 38.3),
};

/** Up the bridge of roots: every sixth step of it, and into the garden. */
export const bridgeWay = (path: readonly (readonly number[])[]): Spot[] => [...path.filter((_, i) => i % 6 === 0 || i === path.length - 1).map(([x, , z]) => spot(x, z)), spot(-40.2, -2.8)];

/** Three parts of the way up into the crown, a point for every metre: from the ground to the first place to rest, past the noddlings, and up to the landing. */
export const climb = (foot: { x: number; z: number }) => {
  const at = (i: number): Spot => spot(foot.x + crownWay[i].x, foot.z + crownWay[i].z), part = (from: number, to: number): Spot[] => [...crownWay.keys()].filter((i) => i >= from && i <= to && (i - from) % 5 === 0).map(at), { top } = CONFIG.crown, [low, high] = crownRests.map((r) => crownWay.indexOf(r)), rest = crownRests[1];
  return {
    start: spot(foot.x + crownWay[0].x - 0.5, foot.z + crownWay[0].z + 1.3), low: part(0, low - 8),
    middle: part(high - 32, high - 2), seat: spot(foot.x + rest.x + rest.sx * 0.55, foot.z + rest.z + rest.sz * 0.55),
    high: [...part(crownWay.length - 41, crownWay.length - 1), spot(foot.x + top.x - 0.35, foot.z + top.z + 0.2)],
  };
};
/** A place to fly over, and how far up to look on the way there, in radians. */
export type Pass = Spot & { pitch: number };
const pass = (x: number, z: number, pitch: number): Pass => ({ x, z, pitch });
/** Where the leaf carries the guide: down to the great pool, around above it where the air rises, and in a wide bend back to where all visits begin. */
export const FLIGHT = {
  /** Close enough, in metres. */
  near: 5.5,
  down: [pass(1, 2, -0.75), pass(-1, -9, -0.8)],
  round: [pass(-5, -17, -0.1), pass(-16, -24, 0.15), pass(-21, -10, 0.2), pass(-15, 1, 0.2), pass(-4, -3, 0.2), pass(-6, -14, 0.2), pass(-16, -15, 0.2), pass(-20, -3, 0.2)],
  home: [pass(-19, 12, 0.02), pass(-15, 28, -0.04), pass(-5, 35, -0.1)],
  end: pass(LAND.lookout.x, LAND.lookout.z, -0.15),
} as const;

/** And from the edge of the Windmoor: along the cliffs, far out over the clouds, and around to the island. */
export const CLOUD_FLIGHT = {
  out: [pass(184, 0, 0.06), pass(193, -18, 0.06), pass(210, -24, 0.02), pass(215, -10, 0), pass(214, 5, 0)],
  isle: [pass(210, 20, -0.02)],
  end: pass(205.4, 34.6, -0.12),
} as const;

/** Close enough to a point of the flight, or already past it. `least`: how close it has been. Nobody turns back for one. */
export const isPast = (far: number, least: number): boolean => far < FLIGHT.near || (least < 12 && far > least + 2);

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
