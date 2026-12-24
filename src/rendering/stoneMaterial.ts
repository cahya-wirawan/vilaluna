import type { MeshStandardNodeMaterial, Node, Vector4 } from 'three/webgpu';
import { attribute, exp, Fn, int, positionWorld, sin, smoothstep, step, varying, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { createGroundMaterial, type GroundShading } from './groundMaterial.ts';
import { nightHue } from './night.ts';
import { worldTime } from './worldTime.ts';
import { sharedArray } from './shared.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;

/** Mossy rock with a groove that winds up around each stone. Light runs through it when the stone sings. */
export const createStoneMaterial = (shading: GroundShading, states: Vector4[]): MeshStandardNodeMaterial => {
  const m = createGroundMaterial(shading, 'rock'), base = m.colorNode as unknown as Vec4, light = m.emissiveNode as unknown as Vec3, list = sharedArray(states, 'vec4');
  const at = varying(attribute('aStone', 'vec4')) as unknown as Vec4; // once around, metres above the ground, which stone, its height
  const groove = (wide: number): Float => {
    const turn = at.y.mul(1.45).sub(at.x).fract().sub(0.5).abs();
    return smoothstep(wide, wide * 0.3, turn).mul(smoothstep(0.28, 0.42, at.y)).mul(smoothstep(at.w.sub(0.2), at.w.sub(0.36), at.y)) as unknown as Float;
  };
  m.name = 'stone';
  m.colorNode = Fn(() => {
    const c = vec4(base).toVar();
    return vec4(c.rgb.mul(groove(0.085).mul(0.62).oneMinus()), 1);
  })();
  m.emissiveNode = Fn(() => {
    const s = (list.element(int(at.z.add(0.5))) as unknown as Vec4).toVar(), sung = worldTime.sub(s.y).toVar(), passed = worldTime.sub(s.z).toVar(), dark = shading.atmosphere.stars;
    // A stone that sings lights up from its foot, and rings out. One that is awake keeps glowing; a sleeping one glimmers as the light goes by.
    const climb = sung.mul(3.6).sub(at.y), song = smoothstep(0, 0.5, climb).mul(exp(sung.mul(-1.15))).mul(step(0, sung)), glimmer = exp(passed.mul(-2.6)).mul(step(0, passed)).mul(0.16);
    const rest = s.x.mul(sin(worldTime.mul(1.3).add(s.w.mul(20)).sub(at.y.mul(2))).mul(0.12).add(0.3)).add(dark.mul(0.05)).add(glimmer);
    const hue = nightHue(positionWorld.x, positionWorld.y, s.w);
    return light.add(hue.mul(groove(0.055).add(groove(0.24).mul(0.12))).mul(rest.add(song.mul(1.5))).mul(CONFIG.answers.stones.glow)).add(hue.mul(song).mul(0.05));
  })();
  return m;
};
