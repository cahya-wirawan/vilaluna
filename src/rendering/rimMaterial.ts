import { Color, type DataTexture, type MeshStandardNodeMaterial, type Vector4 } from 'three/webgpu';
import { attribute, cos, float, Fn, If, int, mix, normalLocal, positionGeometry, sin, smoothstep, step, texture, uniform, varying, varyingProperty, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { attr, type Float, type Vec2, type Vec3, type Vec4 } from './creatureNodes.ts';
import type { Drift } from './drift.ts';
import { createGroundMaterial, type GroundShading } from './groundMaterial.ts';
import { bellLight } from './lampMaterial.ts';
import { sharedArray } from './shared.ts';
import { worldTime } from './worldTime.ts';

const R = CONFIG.rim, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

/** What the CPU says about each stone of the way, and after them about each lamp: its middle, where it is from there and how far it is turned, and how brightly it shines. */
export interface RimStates { middle: Vector4[]; off: Vector4[]; shine: Vector4[] }

/**
 * The stones of the way up to the ledge, and the lamps that stand there, in one mesh. The stones are painted where they belong, so
 * their pattern moves with them. `aSign`: place in the picture of the signs, number of the stone or lamp, and 1 where the sign is.
 * For a lamp the first two are how far up the point is and whether it belongs to the bell.
 */
export const createRimMaterial = (shading: GroundShading, signs: DataTexture, states: RimStates): MeshStandardNodeMaterial => {
  const middle = sharedArray(states.middle, 'vec4'), off = sharedArray(states.off, 'vec4'), shine = sharedArray(states.shine, 'vec4');
  const turned = varyingProperty('vec2', 'vRimTurn') as unknown as Vec2 & { assign(v: unknown): void }, sign = varying(attr('aSign', 'vec4')) as unknown as Vec4, { noise, atmosphere } = shading;
  const spin = (v: Vec3, c: Float, s: Float): Vec3 => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) as unknown as Vec3;
  const drift: Pick<Drift, 'position' | 'rest' | 'restNormal' | 'turn'> = {
    position: () => Fn(() => {
      const i = int(attr('aSign', 'vec4').z.add(0.5)).toVar(), at = (middle.element(i) as unknown as Vec4).toVar(), to = (off.element(i) as unknown as Vec4).toVar(), c = cos(to.w).toVar(), s = sin(to.w).toVar();
      turned.assign(vec2(c, s));
      normalLocal.assign(spin(attribute('normal', 'vec3') as unknown as Vec3, c, s));
      return spin(positionGeometry.sub(at.xyz) as unknown as Vec3, c, s).add(at.xyz).add(to.xyz);
    })() as unknown as Vec3,
    rest: varying(attribute('position', 'vec3')) as unknown as Vec3,
    restNormal: varying(attribute('normal', 'vec3')) as unknown as Vec3,
    turn: (v) => spin(v, turned.x, turned.y),
  };
  const m = createGroundMaterial(shading, 'rock', {
    drift, bare: sign.w.mul(0.75) as Float,
    finish: ({ colour, normal, roughness, light, range }) => {
      const i = int(sign.z.add(0.5)), lamp = step(float(states.middle.length - R.lamps.at.length - 0.5), sign.z).toVar(), bright = (shine.element(i) as unknown as Vec4).x.toVar(), rest = drift.rest;
      If(lamp.lessThan(0.5), () => {
        const fine = texture(noise, rest.xz.mul(0.9).add(rest.y.mul(0.31))).toVar(), line = (texture(signs, sign.xy) as unknown as Vec4).r.add(fine.a.sub(0.5).mul(0.12)).toVar(), near = smoothstep(26, 12, range);
        const cut = smoothstep(0.4, 0.6, line).mul(sign.w).toVar(), halo = smoothstep(0.02, 0.5, line).mul(sign.w), amber = tint(R.lamps.colour);
        colour.mulAssign(cut.mul(near).mul(0.45).oneMinus());
        // Light in the sign. It also falls on the rock that hangs above the next stone, for those who look up from below.
        const breath = sin(worldTime.mul(0.6).add(sign.z.mul(1.7))).mul(0.12).add(0.88), dark = atmosphere.stars.mul(0.55).add(0.45);
        light.addAssign(amber.mul(cut.mul(fine.r.mul(0.8).add(0.6)).mul(1.1).add(halo.mul(0.12))).add(colour.mul(amber).mul(sign.w.oneMinus()).mul(normal.y.mul(-0.5).add(0.62)).mul(1.15)).mul(bright).mul(breath).mul(dark).mul(1.25));
      }).Else(() => {
        // A green stalk, and a flower with thin petals that holds a light.
        const bell = sign.y, glow = tint(R.lamps.colour), flicker = sin(worldTime.mul(0.7).add(sign.z.mul(2.3))).mul(0.08).add(0.92).toVar();
        const green = vec3(0.075, 0.15, 0.05).mul(sin(rest.y.mul(46)).mul(0.1).add(1)), petal = mix(vec3(0.6, 0.62, 0.48), glow.mul(0.62).add(0.08), smoothstep(0.1, 0.9, sign.x).mul(0.75));
        colour.assign(mix(green, petal.mul(bright.mul(-0.85).add(1)), bell));
        roughness.assign(mix(float(0.8), float(0.5), bell));
        light.assign(bellLight(glow, sign.x as unknown as Float, sign.w as unknown as Float, float(0) as unknown as Float).mul(bell).mul(bright).mul(flicker).mul(R.lamps.glow).add(glow.mul(bell.oneMinus()).mul(smoothstep(0.82, 1, sign.x)).mul(bright).mul(0.12)));
      });
    },
  });
  m.name = 'rim';
  return m;
};
