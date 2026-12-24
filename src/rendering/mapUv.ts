import type { Node } from 'three/webgpu';
import { vec2 } from 'three/tsl';
import { CONFIG } from '../config.ts';

const M = CONFIG.world.map;

/** Where a point of the land lies on the maps that cover it: field.bin, mist.bin and the map of night light. */
export const mapUv = (xz: Node<'vec2'>): Node<'vec2'> => xz.sub(vec2(M.x, M.z)).div(M.half * 2).add(0.5) as unknown as Node<'vec2'>;
