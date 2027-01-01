import type { Node } from 'three/webgpu';
import { exp, Fn, smoothstep } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { worldTime } from './worldTime.ts';

type Float = Node<'float'>;
const G = CONFIG.gardenSong.glow;

/** A plant that has never sounded, for the data of plants. Long before the clock of the shaders begins. */
export const NEVER = -1e4;

/**
 * The light of a note in a garden that plays, 0..1: it is there as quickly as the note, and goes slowly. `rung`: when the plant has
 * sounded, by the clock of the shaders. `along`: metres up a trunk, which the light has to climb.
 */
export const noteLight = (rung: Float, along?: Float): Float => Fn(() => {
  const since = along ? worldTime.sub(rung).sub(along.div(G.climbs)).toVar() : worldTime.sub(rung).toVar();
  return smoothstep(0, G.rises, since).mul(exp(since.sub(G.rises).max(0).div(-G.fades)));
})() as unknown as Float;
