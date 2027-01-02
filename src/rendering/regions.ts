import { Color, type Node } from 'three/webgpu';
import { mix, smoothstep, uniform, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';

type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const R = CONFIG.ground.regions, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

/** How much a place belongs to the Windmoor, 0..1. `y` is the height of the ground there. */
export const onMoor = (x: Float, y: Float): Float => smoothstep(26.6, 29, y).mul(smoothstep(70, 84, x)) as unknown as Float;
/**
 * Flowers of the Windmoor grow in drifts. Three maps of them from two looks at the noise: where the spires stand (x), the lilies (y) and the
 * small ones (z). `w` says which colour a drift has. `broad` covers 37 metres, `fine` 13.
 */
export const drifts = (broad: Node<'vec4'>, fine: Node<'vec4'>): Node<'vec4'> => vec4(
  smoothstep(0.515, 0.56, broad.r.add(fine.g.sub(0.5).mul(0.42))), smoothstep(0.515, 0.57, broad.g.add(fine.b.sub(0.5).mul(0.42))), smoothstep(0.43, 0.54, broad.b.add(fine.r.sub(0.5).mul(0.4))), broad.a,
) as unknown as Node<'vec4'>;
/** How many metres each of the two looks covers, and where it begins. */
export const DRIFTS = { broad: [37, 0], fine: [13, 0.4] } as const;

/** How much a place belongs to the Lowfen, 0..1. */
export const inFen = (y: Float): Float => smoothstep(-5, -9.5, y) as unknown as Float;

/** How much a place belongs to the valley of the lake, 0..1, at every height. */
export const inValley = (z: Float): Float => smoothstep(CONFIG.haze.valley.from, CONFIG.haze.valley.to, z) as unknown as Float;

/** Moss and grass take on the colour of the region: cool and deep in the fen, pale and fresh on the moor. */
export const regional = (green: Vec3, light: Float, fen: Float, moor: Float): Vec3 =>
  mix(mix(green, mix(tint(R.fenDeep), tint(R.fenFresh), light), fen.mul(0.72)), mix(tint(R.moorDeep), tint(R.moorFresh), light), moor.mul(0.85)) as unknown as Vec3;
