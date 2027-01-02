import { Color, type MeshStandardNodeMaterial, type Node, type Vector4 } from 'three/webgpu';
import { attribute, int, mix, smoothstep, texture, uniform, varying, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { createGroundMaterial, type GroundShading } from './groundMaterial.ts';
import { sharedArray } from './shared.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const P = CONFIG.pipes;

/**
 * Mossy rock, worn smooth inside its hollows. What sings in there also glows: soft streaks of light run through a hollow with the wind.
 * `states`, for each rock: how bright it is, its note (0 to 1), and how far somebody has woken it.
 */
export const createPipeMaterial = (shading: GroundShading, states: Vector4[]): MeshStandardNodeMaterial => {
  const at = varying(attribute('aHollow', 'vec3')) as unknown as Vec3, list = sharedArray(states, 'vec4'), { noise } = shading, tones = P.colours.map((hex) => uniform(new Color(hex)) as unknown as Vec3);
  const m = createGroundMaterial(shading, 'rock', {
    bare: smoothstep(0.1, 0.6, at.x).mul(0.95) as unknown as Float,
    finish: ({ colour, light }) => {
      const state = (list.element(int(at.z.add(0.5))) as unknown as Node<'vec4'>).toVar(), inside = at.x.clamp(0, 1).toVar(), tone = state.y.mul(tones.length - 1).toVar();
      colour.mulAssign(inside.mul(-0.3).add(1));
      const hue = tones.slice(1).reduce((mixed, t, i) => mix(mixed, t, smoothstep(0, 1, tone.sub(i))) as unknown as Vec3, tones[0]);
      const rough = texture(noise, vec2(at.y.mul(5.3).add(at.z.mul(0.61)), at.x.mul(0.5).add(at.y.mul(1.7)))).r.sub(0.5), depth = inside.add(rough.mul(0.3).mul(inside)).clamp(0, 1).toVar();
      const drawn = texture(noise, vec2(at.y.mul(2.6).add(at.z.mul(0.37)), worldTime.mul(0.035).add(at.z.mul(0.21)))).g, streaks = smoothstep(0.3, 0.75, drawn).mul(0.75).add(0.35);
      light.addAssign(mix(hue, vec3(1), depth.pow(3).mul(0.12)).mul(smoothstep(0.05, 1, depth).pow(1.5)).mul(streaks).mul(state.x).mul(P.glow));
    },
  });
  m.name = 'singing rock';
  return m;
};
