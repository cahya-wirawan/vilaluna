import { fibres, skinDetail } from './surfaceGrain.ts';
// Crystals, roots, the pool and the drifting lights of the hidden cave. None of them is reached by the sun, so all of them
// work out their own light and skip the rest.
import { AdditiveBlending, Color, MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, exp, float, Fn, int, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, varying, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { CaveLight } from './caveLight.ts';
import { lightRings } from './lightRings.ts';
import type { WaterShading } from './waterMaterials.ts';
import { worldTime } from './worldTime.ts';
import { hill } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
type Level = UniformNode<'float', number>;
const C = CONFIG.cave;
const tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };
const basic = (name: string, more: ConstructorParameters<typeof MeshBasicNodeMaterial>[0] = {}) => { const m = new MeshBasicNodeMaterial(more); m.name = name; m.fog = false; return m; };

/** Six-sided crystals. Light lies in veils inside them, climbs from the foot when they sing, and gathers at the edges. */
export const createCrystalMaterial = (light: CaveLight, { noise }: Pick<WaterShading, 'noise'>): MeshBasicNodeMaterial => {
  const m = basic('crystal'), vNormal = passed('vec3', 'vCrystalNormal'), vIn = passed('vec4', 'vCrystalIn'), vMore = passed('vec3', 'vCrystalMore'); // radius, metres up, share of the height, voice | own number, way to the edges
  m.positionNode = Fn(() => {
    const foot = attribute('iFoot', 'vec4') as unknown as Vec4, axis = attribute('iAxis', 'vec4') as unknown as Vec4, more = attribute('iMore', 'vec3') as unknown as Vec3; // length | radius | turn, voice, own number
    const n0 = attribute('normal', 'vec3') as unknown as Vec3, a = axis.xyz.toVar(), t = cross(a, a.y.abs().greaterThan(0.9).select(vec3(1, 0, 0), vec3(0, 1, 0))).normalize().toVar(), b = cross(t, a).toVar();
    const c = cos(more.x), s = sin(more.x), turned = (x: Float, z: Float) => vec2(x.mul(c).sub(z.mul(s)), x.mul(s).add(z.mul(c)));
    const q = turned(positionGeometry.x, positionGeometry.z).mul(axis.w).toVar(), n = turned(n0.x, n0.z).div(axis.w).toVar(), up = positionGeometry.y.mul(foot.w).toVar();
    vNormal.assign(t.mul(n.x).add(b.mul(n.y)).add(a.mul(n0.y.div(foot.w))).normalize());
    vIn.assign(vec4(axis.w, up, positionGeometry.y, more.y));
    vMore.assign(vec3(more.z, attribute('aEdge', 'vec2') as unknown as Vec2));
    return foot.xyz.add(t.mul(q.x)).add(b.mul(q.y)).add(a.mul(up));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, n = vNormal.normalize().toVar(), v = cameraPosition.sub(p).normalize().toVar(), facing = dot(n, v).max(0).toVar(), own = vMore.x;
    const { hue, level } = light.within(vIn.w, vIn.y);
    // Look a little way in along the bent ray: veils and small flaws, seen through each side at another angle.
    // Small ones have small flaws, or they would look like coloured paper.
    const fineness = float(0.3).div(vIn.x.add(0.06)).clamp(0.85, 3.2).toVar(), bent = v.negate().refract(n, float(1 / 1.5)).toVar(), inside = p.add(bent.mul(vIn.x.mul(1.1).add(0.01))).mul(fineness).toVar();
    const veil = (texture(noise, vec2(inside.x.add(inside.z).mul(1.3).add(own), inside.y.mul(0.55).add(own.mul(3)))) as unknown as Vec4).toVar(), fine = (texture(noise, inside.xz.mul(2.7).add(inside.y.mul(1.9))) as unknown as Vec4).a;
    const cloud = smoothstep(0.35, 0.72, veil.g.mul(0.6).add(fine.mul(0.4))).toVar(), rim = facing.oneMinus().max(0).pow(2.5).toVar(), foot = smoothstep(0, 0.3, vIn.z).mul(0.75).add(0.25);
    const facet = dot(n, vec3(0.45, 0.75, 0.38)).mul(0.6).add(0.72), near = vMore.y.min(vMore.z).toVar(), line = smoothstep(near.fwidth().mul(1.5).add(0.05), 0, near).mul(near.fwidth().mul(-5).add(1).clamp(0, 1)).toVar();
    if (skinDetail) cloud.assign(cloud.add(fibres(inside.y.mul(38), inside.x.mul(12).add(inside.z.mul(12))).mul(0.09)).clamp(0, 1));
    const glow = level.mul(foot).mul(facet.mul(cloud.mul(1.35).add(0.28).add(rim.mul(1.1))).add(line.mul(0.75))).toVar();
    const lit = hue.mul(glow).add(vec3(1).mul(glow.mul(glow).mul(0.16))).mul(C.crystal).toVar();
    // A ring of light that passes makes every crystal flash for a moment.
    lit.addAssign(lightRings.at(p).mul(cloud.mul(0.5).add(rim).add(line.mul(0.5)).add(0.12)));
    lit.addAssign(light.at(p, n, v, hue.mul(0.1).add(0.03), float(1.4)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Roots of the great tree. Sap runs down through them; while the cave is awake it streams up again. */
export const createCaveRootMaterial = (light: CaveLight, { noise }: Pick<WaterShading, 'noise'>, awake: Level, flow: Level): MeshBasicNodeMaterial => {
  const m = basic('caveRoot'), at = varying(attribute('aRoot', 'vec4')) as unknown as Vec4, n0 = varying(attribute('normal', 'vec3')) as unknown as Vec3; // around, metres along, radius, number
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), around = vec2(cos(at.x), sin(at.x)).mul(0.17).toVar();
    const bark = (texture(noise, vec2(around.x.add(around.y.mul(0.7)).add(at.w.mul(0.37)), at.y.mul(0.045)).mul(2.4)) as unknown as Vec4).toVar(), grain = (texture(noise, vec2(at.x.mul(0.31).add(at.w), at.y.mul(0.07))) as unknown as Vec4).b.toVar();
    const n = n0.normalize().add(vec3(bark.r.sub(0.5), bark.g.sub(0.5), bark.b.sub(0.5)).mul(0.9)).normalize().toVar();
    const colour = mix(vec3(0.075, 0.052, 0.042), vec3(0.16, 0.115, 0.085), smoothstep(0.25, 0.75, bark.a.mul(0.5).add(bark.r.mul(0.5))));
    const woodColour = skinDetail ? colour.mul(fibres(at.x.mul(32), at.y.mul(3)).mul(0.15).add(1)) : colour;
    // Sap: narrow veins that wind around the root, with slow pulses in them.
    const wind = sin(at.x.add(at.y.mul(2.1)).add(grain.mul(5)).add(at.w.mul(2.3))).mul(0.5).add(0.5), vein = smoothstep(0.8, 0.985, wind).add(smoothstep(0.66, 0.8, bark.g).mul(0.25)).toVar();
    const fibre = smoothstep(0.32, 0.62, (texture(noise, vec2(at.x.mul(0.9).add(grain.mul(0.3)), at.y.mul(0.11).add(at.w))) as unknown as Vec4).a).mul(0.75).add(0.25);
    const pulse = sin(at.y.mul(1.7).add(flow).add(at.w.mul(1.9))).mul(0.5).add(0.5).pow(3).toVar(), rim = dot(n, v).abs().oneMinus().max(0).pow(3);
    const sap = mix(tint(C.root), tint('#ff7c8c'), smoothstep(0.3, 0.8, at.w.mul(0.23).fract())).toVar();
    const lit = light.at(p, n, v, woodColour, float(C.gloss * 0.6)).add(sap.mul(vein.mul(fibre).mul(pulse.mul(1.5).add(0.18)).add(rim.mul(0.1))).mul(awake.mul(1.7).add(0.3)).mul(C.roots)).toVar();
    lit.addAssign(lightRings.at(p).mul(vein.mul(0.8).add(0.1)));
    return vec4(lit, 1);
  })();
  return m;
};

/** The still pool. It mirrors the crystals, and a faint light lives at its bottom. */
export const createCavePoolMaterial = (light: CaveLight, { noise, ripples, reflection, clock, rings, ringCount }: WaterShading, awake: Level): MeshBasicNodeMaterial => {
  const m = basic('cavePool', { transparent: true, depthWrite: true }), vDepth = varying(attribute('aDepth', 'float')) as unknown as Float;
  m.fragmentNode = Fn(() => {
    const p = positionWorld, at = p.xz, v = cameraPosition.sub(p).normalize().toVar(), depth = vDepth.max(0).toVar();
    const a = texture(ripples, at.div(2.6).add(vec2(clock.mul(0.012), clock.mul(0.009)))) as unknown as Vec4, b = texture(ripples, vec2(at.y, at.x.negate()).div(3.7).add(vec2(clock.mul(-0.011), clock.mul(0.008)))) as unknown as Vec4;
    const slope = a.xy.add(b.xy).sub(1).mul(0.035).toVar(), crest = float(0).toVar();
    for (let i = 0; i < ringCount; i++) {
      const ring = rings.element(int(i)) as unknown as Vec4, away = at.sub(ring.xy).toVar(), d = away.length().max(0.02).toVar(), age = clock.sub(ring.z).max(0).toVar(), front = d.sub(age.mul(0.85)).toVar();
      const wave = sin(front.mul(15)).mul(hill(front.div(age.mul(0.16).add(0.2)))).mul(exp(age.mul(-0.6))).mul(ring.w.max(0)).toVar();
      slope.addAssign(away.div(d).mul(wave).mul(CONFIG.water.rings * 0.8));
      crest.addAssign(wave.max(0).pow(2));
    }
    const n = vec3(slope.x.negate(), 1, slope.y.negate()).normalize().toVar(), mirror = dot(n, v).clamp(0.03, 1).oneMinus().pow(4).mul(0.9).add(0.07).toVar();
    const seen = vec3(0).toVar();
    if (reflection.enabled) {
      const q = reflection.matrix.mul(vec4(p.add(v.negate().reflect(n).mul(5)), 1)).toVar(), to = q.xy.div(q.w.max(0.01)).mul(vec2(0.5, -0.5)).add(0.5).toVar();
      seen.assign((texture(reflection.target.texture, to.clamp(0.002, 0.998)) as unknown as Vec4).rgb.mul(reflection.weight).mul(smoothstep(0.02, 0.1, p.y.sub(reflection.level).abs()).oneMinus()));
    }
    // Slow webs of light at the bottom, brighter where the water stirs and while the cave is awake.
    const web = smoothstep(0.1, 0.75, a.b.min(b.b).mul(2)).pow(2), drift = (texture(noise, at.div(6).add(clock.mul(0.006))) as unknown as Vec4).g;
    const glow = tint(C.pool).mul(web.mul(smoothstep(0.35, 0.7, drift)).mul(0.13).add(crest.mul(0.6)).add(0.022)).mul(awake.mul(2.2).add(0.7)).mul(smoothstep(0, 0.35, depth)).toVar();
    glow.addAssign(lightRings.at(p).mul(web.mul(0.9).add(0.05)));
    const lamps = light.at(p, n, v, vec3(0), float(1.6));
    const hidden = mirror.max(smoothstep(0, 0.7, depth).mul(0.5)).mul(smoothstep(0, 0.05, depth)).toVar();
    // The colour is divided by the opacity again, so that light in the water never gets lost.
    return vec4(seen.mul(mirror).add(glow).add(lamps.mul(0.35)).mul(smoothstep(0, 0.05, depth)).div(hidden.max(0.02)), hidden);
  })();
  return m;
};

/** Tiny lights that hang in the air of the cave. */
export const createCaveMoteMaterial = (awake: Level): MeshBasicNodeMaterial => {
  const m = basic('caveMote', { transparent: true, depthWrite: false, blending: AdditiveBlending }), vLight = passed('vec3', 'vCaveMoteLight'), vAt = passed('vec2', 'vCaveMoteAt');
  m.positionNode = Fn(() => {
    const at = attribute('iAt', 'vec4') as unknown as Vec4, hue = attribute('iHue', 'vec3') as unknown as Vec3, turn = at.w.mul(6.283), t = worldTime;
    const p = at.xyz.add(vec3(sin(t.mul(0.21).add(turn)).mul(0.5), sin(t.mul(0.17).add(turn.mul(2.7))).mul(0.32), cos(t.mul(0.19).add(turn.mul(1.7))).mul(0.5))).toVar();
    const range = p.sub(cameraPosition).length().toVar(), beat = sin(t.mul(at.w.mul(0.5).add(0.4)).add(turn.mul(3))).mul(0.5).add(0.5);
    vLight.assign(hue.mul(beat.mul(beat).mul(0.9).add(0.1)).mul(smoothstep(0.4, 1.4, range)).mul(awake.mul(2).add(0.55)).mul(C.motes.glow));
    vAt.assign(positionGeometry.xy);
    const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, size = float(C.motes.size).mul(at.w.mul(0.9).add(0.6)).max(range.mul(0.0011)).mul(3.6);
    return p.add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size)));
  })();
  m.fragmentNode = Fn(() => {
    const d = (vAt as unknown as Vec2).dot(vAt as unknown as Vec2).toVar();
    return vec4(vLight.mul(exp(d.mul(-34)).add(exp(d.mul(-4.5)).mul(0.1)).mul(smoothstep(1, 0.6, d))), 1);
  })();
  return m;
};
