import { Color, type Node } from 'three/webgpu';
import { mix, smoothstep, uniform } from 'three/tsl';
import { CONFIG } from '../config.ts';

type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const R = CONFIG.ground.regions, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

/** How much a place belongs to the Windmoor, 0..1. `y` is the height of the ground there. */
export const onMoor = (x: Float, y: Float): Float => smoothstep(26.6, 29, y).mul(smoothstep(70, 84, x)) as unknown as Float;
/** How much a place belongs to the Lowfen, 0..1. */
export const inFen = (y: Float): Float => smoothstep(-5, -9.5, y) as unknown as Float;

/** How much a place belongs to the valley of the lake, 0..1, at every height. */
export const inValley = (z: Float): Float => smoothstep(CONFIG.haze.valley.from, CONFIG.haze.valley.to, z) as unknown as Float;

/** Moss and grass take on the colour of the region: cool and deep in the fen, pale and fresh on the moor. */
export const regional = (green: Vec3, light: Float, fen: Float, moor: Float): Vec3 =>
  mix(mix(green, mix(tint(R.fenDeep), tint(R.fenFresh), light), fen.mul(0.72)), mix(tint(R.moorDeep), tint(R.moorFresh), light), moor.mul(0.85)) as unknown as Vec3;
