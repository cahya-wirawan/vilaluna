// Green stalks and thin petals: the lamp flowers in the canyon, and the one to carry.
import { Color, MeshStandardNodeMaterial, Vector4, type DataTexture } from 'three/webgpu';
import { abs, atan, attribute, cos, dot, Fn, float, If, int, mix, normalView, normalWorld, output, positionGeometry, positionViewDirection, sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { attr, type Float, type Vec3, type Vec4 } from './creatureNodes.ts';
import { sharedArray } from './shared.ts';
import { worldTime } from './worldTime.ts';

const G = CONFIG.ground, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

/** What the CPU says about each lamp flower: where its bell hangs, how far it swings and how far it is open (`w`), and the colour and strength of its light. */
export interface LampStates { tips: Vector4[]; sways: Vector4[]; looks: Vector4[] }
export const lampStates = (count: number): LampStates => { const list = () => Array.from({ length: count }, () => new Vector4()); return { tips: list(), sways: list(), looks: list() }; };

/** Each of the five petals has a rib, and there is a seam between two of them. `around`: radians around its middle. */
const ribs = (around: Float): Float => smoothstep(0.9, 1, abs(cos(around.mul(5)))) as unknown as Float;
/** What comes through the wall of a bell. The light sits inside at half its height, so the wall is brightest there. `down`: from its top to its hem, 0..1. */
export const bellLight = (hue: Vec3, down: Float, inner: Float, rib: Float): Vec3 => Fn(() => {
  const facing = abs(dot(normalView as unknown as Vec3, positionViewDirection as unknown as Vec3)).toVar(), belly = smoothstep(0.02, 0.5, down).mul(smoothstep(1.15, 0.6, down).mul(0.55).add(0.45)).mul(facing.mul(0.72).add(0.28)).toVar();
  const wall = hue.mul(hue.mul(0.45).add(0.55)).mul(belly.mul(1.05).add(0.1)).add(vec3(1).mul(belly.mul(belly).mul(0.16))).mul(rib.mul(-0.4).add(1)).add(hue.mul(smoothstep(0.9, 1, down)).mul(0.3));
  return mix(wall, mix(hue, vec3(1), 0.35).mul(1.25), smoothstep(0.55, 1, inner));
})() as unknown as Vec3;

/** `old`: moss has grown on them. See addLamp in lampShape.ts for what the points know. */
export const createLampMaterial = (states: LampStates, noise: DataTexture, old: boolean): MeshStandardNodeMaterial => {
  const L = CONFIG.lamps, tips = sharedArray(states.tips, 'vec4'), sways = sharedArray(states.sways, 'vec4'), looks = sharedArray(states.looks, 'vec4');
  const sign = varying(attr('aSign', 'vec4')) as unknown as Vec4, rest = varying(attribute('position', 'vec3')) as unknown as Vec3;
  const m = new MeshStandardNodeMaterial({ metalness: 0 });
  m.name = old ? 'oldLamps' : 'handLamp';
  /** `shade`: for their shadow, in which the leaves are left out. They lie so close to the ground that it would only turn black. */
  const moved = (shade: boolean) => Fn(() => {
    const p = positionGeometry.toVar(), s = attr('aSign', 'vec4').toVar();
    If(s.y.greaterThan(0.5), () => {
      // The bell hangs from the tip, so its hem moves the most.
      const i = int(s.z.add(0.5)).toVar(), down = (tips.element(i) as unknown as Vec4).y.sub(p.y).max(0).toVar(), sway = (sways.element(i) as unknown as Vec4).toVar();
      // Asleep, its petals lie together.
      const tip = tips.element(i) as unknown as Vec4, closed = smoothstep(0.25, 1, s.x).mul(s.w.greaterThan(0.95).select(0, 1)).mul(-0.66).add(1), narrow = mix(closed, 1, sway.w).toVar();
      p.x.assign(p.x.sub(tip.x).mul(narrow).add(tip.x));
      p.z.assign(p.z.sub(tip.z).mul(narrow).add(tip.z));
      p.addAssign(vec3(sway.x.mul(down), sway.x.mul(sway.x).add(sway.z.mul(sway.z)).mul(0.5).mul(down), sway.z.mul(down)));
    });
    if (shade) If(s.w.greaterThan(0.5).and(s.y.lessThan(0.5)), () => { p.assign((tips.element(int(s.z.add(0.5))) as unknown as Vec4).xyz); });
    return p;
  })();
  m.positionNode = moved(false);
  m.castShadowPositionNode = moved(true);
  const around = Fn(() => { const q = rest.sub((tips.element(int(sign.z.add(0.5))) as unknown as Vec4).xyz); return atan(q.z, q.x); })() as unknown as Float, looked = looks.element(int(sign.z.add(0.5))) as unknown as Vec4;
  m.colorNode = Fn(() => {
    // Fibres run along the stalk, and the noise is as fine as somebody sees it from where they stand.
    const k = old ? 2.6 : 6, coarse = (texture(noise, vec2(rest.x.add(rest.z).mul(k), rest.y.mul(k * 0.22))) as unknown as Vec4).toVar(), fine = (texture(noise, vec2(rest.x.sub(rest.z).mul(k * 4), rest.y.mul(k * 0.5))) as unknown as Vec4).toVar();
    const grain = fine.r.mul(0.6).add(coarse.g.mul(0.4)).toVar(), awake = (sways.element(int(sign.z.add(0.5))) as unknown as Vec4).w;
    const blade = (texture(noise, rest.xz.mul(k * 0.8).add(rest.y.mul(k * 0.5))) as unknown as Vec4).r, stem = mix(vec3(0.026, 0.058, 0.022), vec3(0.1, 0.19, 0.06), smoothstep(0.28, 0.72, grain));
    const green = mix(stem, mix(vec3(0.045, 0.11, 0.03), vec3(0.12, 0.24, 0.06), smoothstep(0.2, 0.8, blade)), sign.w);
    // A bud is pale green. Open petals have a breath of the colour in which they glow, and the most of it toward their tips.
    const bud = mix(vec3(0.16, 0.25, 0.11), vec3(0.34, 0.42, 0.24), sign.x), bloom = mix(vec3(0.62, 0.64, 0.5), (looked.xyz as unknown as Vec3).mul(0.62).add(0.08), smoothstep(0.1, 0.9, sign.x).mul(0.75));
    const petal = mix(bud, bloom, awake).mul(fine.a.mul(0.45).add(0.72)).mul(ribs(around).mul(-0.3).add(1));
    const c = mix(green, petal, sign.y).toVar();
    if (old) {
      // Moss climbs the foot, and lies on whatever faces up.
      const low = mix(smoothstep(0.55, 0.05, sign.x), smoothstep(0.5, 0, sign.x).mul(0.5), sign.y), moss = smoothstep(0.5, 0.68, coarse.g.mul(0.42).add(fine.a.mul(0.16)).add(low.mul(0.42)).add((normalWorld as unknown as Vec3).y.max(0).mul(0.2))).mul(sign.w.oneMinus());
      c.assign(mix(c, mix(tint(G.mossDeep), tint(G.mossFresh), fine.a).mul(0.8), moss.mul(sign.y.mul(-0.35).add(0.9))));
    }
    // Light that comes through a thin wall drowns the light that falls on it.
    return c.mul(sign.y.mul(looked.w.min(1)).mul(-0.88).add(1));
  })();
  m.roughnessNode = mix(float(0.82), float(0.55), sign.y);
  m.emissiveNode = Fn(() => {
    const hue = looked.xyz as unknown as Vec3, flicker = sin(worldTime.mul(0.7).add(sign.z.mul(2.3))).mul(0.05).add(0.95);
    const top = hue.mul(smoothstep(0.86, 1, sign.x)).mul(0.06);
    return mix(top, bellLight(hue, sign.x as unknown as Float, sign.w as unknown as Float, ribs(around)), sign.y).mul(looked.w).mul(flicker).mul(old ? L.glow : L.hand.glow);
  })();
  m.outputNode = vec4(output.rgb, 0); // see standsClear in plantMaterials.ts
  return m;
};
