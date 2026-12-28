import { fibres, skinDetail } from './surfaceGrain.ts';
// Everything that grows, shines and drifts below the ponds of the fen. The light comes from underwater.ts, and the water
// between them and the eye is added to the finished picture, see post.ts.
import { AdditiveBlending, Color, DoubleSide, MeshBasicNodeMaterial, type DataTexture, type Node, type UniformNode } from 'three/webgpu';
import {
  abs, attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, exp, float, Fn, fract, hash, instanceIndex, int, max, mix, positionGeometry, positionWorld, sin, smoothstep, step, texture, uint, uniform, varying, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import type { Vector4 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { lightRings } from './lightRings.ts';
import { hill, sharedArray } from './shared.ts';
import type { Underwater } from './underwater.ts';
import { worldTime } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const D = CONFIG.deep;
const tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };
const instanced = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(name: string, type: T) => attribute(name, type) as unknown as Node<T>;
const basic = (name: string, more: ConstructorParameters<typeof MeshBasicNodeMaterial>[0] = {}) => { const m = new MeshBasicNodeMaterial(more); m.name = name; m.fog = false; return m; };
const noiseOf = (noise: DataTexture, at: Vec2) => texture(noise, at) as unknown as Vec4;
/** The colour that something takes, by its own number. */
export const deepHue = (own: Float): Vec3 => {
  const [a, b, c, d] = D.hues.map(tint), k = own.mul(3);
  return mix(mix(mix(a, b, smoothstep(0.2, 0.9, k)), c, smoothstep(1.2, 1.9, k)), d, smoothstep(2.25, 2.85, k)) as unknown as Vec3;
};
/** Slow breathing, 0.4..1. Everyone in their own time. */
const breath = (own: Float): Float => sin(worldTime.mul(fract(own.mul(7.7)).mul(0.17).add(0.2)).add(own.mul(40))).mul(0.3).add(0.7) as unknown as Float;
/** How the water moves something that is rooted at `foot`: metres sideways at `up` metres above it. */
const sway = (foot: Vec3, own: Float, up: Float): Vec2 => {
  const t = worldTime, slow = t.mul(0.42).add(foot.x.mul(0.23)).add(foot.z.mul(0.17)), k = up.mul(up).div(up.add(1.6));
  return vec2(sin(slow).mul(0.2).add(sin(t.mul(0.86).sub(up.mul(1.15)).add(own.mul(6.283))).mul(0.1)), cos(slow.mul(0.83).add(1.3)).mul(0.16).add(cos(t.mul(0.71).sub(up.mul(0.95)).add(own.mul(17))).mul(0.1))).mul(k) as unknown as Vec2;
};
/** Everything soft gives way to someone who swims through. */
const makeWay = (p: Vec3, up: Float): Vec2 => {
  const away = p.xz.sub(cameraPosition.xz).toVar(), d = away.length().max(0.05).toVar(), level = smoothstep(1.4, 0.3, abs(p.y.sub(cameraPosition.y).add(0.25)));
  return away.div(d).mul(smoothstep(1.35, 0.1, d)).mul(0.42).mul(level).mul(smoothstep(0, 0.8, up)) as unknown as Vec2;
};

/** Long green ribbons. Light climbs slowly along their edges where it is dark. */
export const createWeedMaterial = (water: Underwater, noise: DataTexture): MeshBasicNodeMaterial => {
  const m = basic('weed', { side: DoubleSide }), vIn = passed('vec4', 'vWeedIn'), vN = passed('vec3', 'vWeedNormal'); // across -1..1, share of the height, own, sky
  m.positionNode = Fn(() => {
    const foot = instanced('iFoot', 'vec4'), more = instanced('iMore', 'vec4'), s = positionGeometry.y, up = s.mul(foot.w).toVar(), own = more.z; // height | turn, half width, own, sky
    const twist = more.x.add(sin(s.mul(3.1).add(own.mul(20))).mul(0.9)).add(sin(worldTime.mul(0.31).sub(s.mul(2)).add(own.mul(9))).mul(0.35)).toVar(), across = vec3(cos(twist), 0, sin(twist)).toVar();
    const wide = more.y.mul(smoothstep(0, 0.16, s).mul(0.6).add(0.4)).mul(s.pow(5).oneMinus().max(0)).mul(sin(s.mul(foot.w).mul(7).add(own.mul(30)).add(positionGeometry.x.mul(1.4))).mul(0.16).add(1));
    const p = foot.xyz.add(vec3(0, up.mul(0.97), 0)).toVar();
    p.xz.addAssign(sway(foot.xyz, own, up));
    p.xz.addAssign(makeWay(p, up));
    vIn.assign(vec4(positionGeometry.x, s, own, more.w));
    vN.assign(vec3(sin(twist).negate(), 0.18, cos(twist)));
    return p.add(across.mul(positionGeometry.x.mul(wide)));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), n0 = vN.normalize().toVar(), n = mix(n0.mul(dot(n0, v).sign()), vec3(0, 1, 0), 0.4).normalize().toVar(), edge = vIn.x.abs().toVar(), s = vIn.y, own = vIn.z;
    const streak = noiseOf(noise, vec2(vIn.x.mul(0.21).add(own.mul(3)), s.mul(1.3).add(own))).toVar(), rib = smoothstep(0.16, 0.02, edge);
    const colour = mix(tint(D.weed[0]), tint(D.weed[1]), s.mul(0.62).add(streak.g.mul(0.6)).sub(0.12).clamp(0, 1)).mul(rib.mul(0.45).add(0.8)).mul(0.5).toVar();
    if (skinDetail) colour.mulAssign(fibres(vIn.x.mul(70), s.mul(24)).mul(0.13).add(1));
    const lit = water.light(p, n, v, colour, float(0.05), vIn.w).toVar();
    // Thin leaves let light through from behind.
    lit.addAssign(colour.mul(tint(D.weed[1])).mul(water.beam(p)).mul(water.sun).mul(water.left(water.level.sub(p.y))).mul(0.5));
    const at = fract(worldTime.mul(own.mul(0.02).add(0.035)).add(own.mul(13))).mul(1.5).sub(0.25), climb = hill(s.sub(at).div(0.11)), beads = smoothstep(0.6, 0.8, noiseOf(noise, vec2(s.mul(2.3).add(own.mul(9)), own.mul(5).add(vIn.x.mul(0.05)))).a.mul(smoothstep(0.45, 0.92, edge)).mul(1.25));
    const hue = deepHue(own.mul(0.5)).toVar();
    lit.addAssign(hue.mul(beads.mul(climb.mul(1.6).add(0.16)).add(climb.mul(edge.mul(edge)).mul(0.22))).mul(water.dim(p)).mul(D.glows.weed));
    lit.addAssign(lightRings.at(p).mul(edge.mul(edge).mul(0.7).add(beads).add(0.12)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Short grass on the ground, seven blades to a tuft. */
export const createSeaGrassMaterial = (water: Underwater): MeshBasicNodeMaterial => {
  const m = basic('seaGrass', { side: DoubleSide }), vIn = passed('vec4', 'vGrassIn'), vN = passed('vec3', 'vGrassNormal'); // share of the height, own, sky, which blade
  m.positionNode = Fn(() => {
    const foot = instanced('iFoot', 'vec4'), more = instanced('iMore', 'vec3'), blade = attribute('aBlade', 'vec4') as unknown as Vec4, s = positionGeometry.y; // height | turn, own, sky || angle, how far it leans, length, number
    const a = blade.x.add(more.x).toVar(), up = s.mul(foot.w).mul(blade.z).toVar(), out = vec3(cos(a), 0, sin(a)).toVar(), across = vec3(out.z.negate(), 0, out.x);
    const p = foot.xyz.add(out.mul(blade.y.mul(foot.w).mul(s.mul(s).mul(0.8).add(0.12)))).add(vec3(0, up.mul(s.mul(s).mul(blade.y).mul(0.4).oneMinus()), 0)).toVar();
    p.xz.addAssign(sway(foot.xyz, more.y.add(blade.w.mul(0.07)), up.mul(2.2)).mul(0.5));
    p.xz.addAssign(makeWay(p, up.mul(2)).mul(0.5));
    vIn.assign(vec4(s, more.y, more.z, blade.w));
    vN.assign(out.mul(-0.5).add(vec3(0, 0.85, 0)));
    return p.add(across.mul(positionGeometry.x.mul(0.013).mul(s.oneMinus().mul(1.15).min(1)).mul(foot.w.mul(1.6).add(0.4))));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize(), s = vIn.x, own = vIn.y, colour = mix(tint(D.weed[0]), tint(D.weed[1]), s.mul(0.75).add(fract(own.mul(9.3)).mul(0.3))).mul(s.mul(0.5).add(0.32));
    const lit = water.light(p, vN.normalize(), v, colour, float(0), vIn.z).toVar();
    // The tips of a few tufts glow.
    lit.addAssign(deepHue(own.mul(0.55)).mul(smoothstep(0.72, 1, s)).mul(step(0.62, fract(own.mul(5.7)))).mul(breath(own)).mul(water.dim(p)).mul(D.glows.weed * 0.8));
    lit.addAssign(lightRings.at(p).mul(s.mul(s).mul(0.8).add(0.05)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Shelves on the walls, like the caps of large mushrooms. Light runs outward along their ribs. */
export const createShelfMaterial = (water: Underwater, noise: DataTexture): MeshBasicNodeMaterial => {
  const m = basic('shelf', { side: DoubleSide }), vIn = passed('vec4', 'vShelfIn'), vN = passed('vec3', 'vShelfNormal'); // way out 0..1, angle, own, sky
  m.positionNode = Fn(() => {
    const foot = instanced('iFoot', 'vec4'), more = instanced('iMore', 'vec4'), n0 = attribute('normal', 'vec3') as unknown as Vec3, at = attribute('uv', 'vec2') as unknown as Vec2; // radius | the way it points, own, sky
    const own = more.z, side = vec2(more.y, more.x.negate()), turn = (q: Vec3) => vec3(side.x.mul(q.x).add(more.x.mul(q.z)), q.y, side.y.mul(q.x).add(more.y.mul(q.z))), wave = sin(at.y.mul(own.mul(2.2).add(3.4)).add(own.mul(40))).mul(at.x.mul(at.x)).mul(0.08);
    vIn.assign(vec4(at, own, more.w));
    vN.assign(turn(n0));
    return foot.xyz.add(turn(positionGeometry.add(vec3(0, wave.add(sin(worldTime.mul(0.5).add(own.mul(30)).add(at.y)).mul(at.x).mul(0.012)), 0))).mul(foot.w));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), n0 = vN.normalize().toVar(), below = step(v.y, 0).toVar(), n = n0.mul(below.mul(-2).add(1)).toVar(), out = vIn.x, own = vIn.z, hue = deepHue(fract(own.mul(3.3))).toVar();
    const spots = noiseOf(noise, vec2(vIn.y.mul(0.13).add(own), out.mul(0.35).add(own.mul(5)))).toVar(), bands = sin(out.mul(19).add(spots.r.mul(3)).add(own.mul(20))).mul(0.5).add(0.5);
    const colour = mix(vec3(0.055, 0.1, 0.1), mix(vec3(0.16, 0.24, 0.2), hue, 0.35), bands.mul(0.5).add(out.mul(0.4))).toVar();
    const lit = water.light(p, n, v, colour, float(0.12), vIn.w).toVar();
    // Ribs below, a bright rim, and slow rings of light that wander outward.
    const ribs = smoothstep(0.35, 0.95, sin(vIn.y.mul(26)).mul(0.5).add(0.5)), ring = hill(fract(worldTime.mul(0.045).add(own.mul(7))).mul(1.5).sub(0.25).sub(out).div(0.14)), rim = smoothstep(0.86, 1, out);
    const glow = mix(rim.mul(0.55).add(smoothstep(0.62, 0.78, spots.a).mul(0.3)).add(ring.mul(bands).mul(0.4)), ribs.mul(out.mul(0.5).add(0.25)).mul(ring.mul(1.3).add(0.5)).add(rim.mul(0.6)), below);
    lit.addAssign(hue.mul(glow).mul(breath(own)).mul(water.dim(p)).mul(D.glows.fan));
    lit.addAssign(lightRings.at(p).mul(ribs.mul(0.4).add(rim).add(0.12)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Water bells: a bulb like thin glass on a stalk, with a light in it. `states`: for each singing one, when it last sang and how strongly. */
export const createBellMaterial = (water: Underwater, states: Vector4[]): MeshBasicNodeMaterial => {
  const m = basic('bell'), vIn = passed('vec4', 'vBellIn'), vN = passed('vec3', 'vBellNormal'), vHeart = passed('vec4', 'vBellHeart'), vMore = passed('vec2', 'vBellMore'), stateNodes = sharedArray(states, 'vec4'); // 1 on the bell and 0 on the stalk, way along it, angle, own | middle and radius | light, sky
  m.positionNode = Fn(() => {
    const foot = instanced('iFoot', 'vec4'), more = instanced('iMore', 'vec4'), last = instanced('iLast', 'vec2'), part = attribute('aPart', 'vec3') as unknown as Vec3, n0 = attribute('normal', 'vec3') as unknown as Vec3; // height | radius, turn, own, sky | voice, light at rest
    const own = more.z, height = foot.w, lean = vec2(sin(more.y), cos(more.y)), curve = (s: Float) => foot.xyz.add(vec3(lean.x.mul(s).mul(s).mul(height).mul(0.16), s.mul(height), lean.y.mul(s).mul(s).mul(height).mul(0.16)));
    const top = curve(float(1)).toVar();
    const moved = sway(foot.xyz, own, height).mul(0.55).toVar(), on = part.x;
    const stalk = curve(part.y).add(vec3(moved.x, 0, moved.y).mul(part.y.mul(part.y))).add(positionGeometry.mul(vec3(more.x, 0, more.x)));
    // The bulb breathes, and swells a little when it sings.
    const i = int(last.x.max(0).add(0.5)), sung = step(-0.5, last.x).mul(Fn(() => { const s = stateNodes.element(i) as unknown as Vec4, since = worldTime.sub(s.x); return smoothstep(0, 0.1, since).mul(exp(since.max(0).div(-D.bell.fade))).mul(s.y); })()).toVar();
    const swell = sin(worldTime.mul(0.5).add(own.mul(30))).mul(0.03).add(1).add(sung.mul(0.07)), bulb = top.add(vec3(moved.x, 0, moved.y)).add(positionGeometry.mul(more.x).mul(vec3(swell, swell.mul(-0.5).add(2.2), swell)));
    vIn.assign(vec4(on, part.y, part.z, own));
    vN.assign(n0);
    vHeart.assign(vec4(top.x.add(moved.x), top.y.add(more.x.mul(1.05)), top.z.add(moved.y), more.x));
    vMore.assign(vec2(last.y.mul(breath(own)).add(sung.mul(D.bell.sung)), more.w));
    return mix(stalk, bulb, on);
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, ray = p.sub(cameraPosition).normalize().toVar(), v = ray.negate(), n = vN.normalize().toVar(), own = vIn.w, hue = deepHue(fract(own.mul(2.7))).toVar(), level = vMore.x.toVar(), facing = dot(n, v).abs().toVar();
    // The light sits in the middle. How near the look passes it says how bright this spot is.
    const to = vHeart.xyz.sub(cameraPosition).toVar(), off = cross(to, ray).length().div(vHeart.w).toVar(), core = hill(off.div(0.3)).mul(1.8).add(hill(off.div(0.75)).mul(0.42)).toVar();
    const ribs = smoothstep(0.8, 1, sin(vIn.z.mul(4)).abs()).mul(smoothstep(0.02, 0.3, vIn.y)), glass = facing.oneMinus().max(0).pow(2.2).toVar(), mouth = smoothstep(0.86, 1, vIn.y);
    const skin = hue.mul(core.add(glass.mul(0.4)).add(ribs.mul(0.2)).add(mouth.mul(0.4)).add(0.035).mul(smoothstep(-0.12, 0.3, vIn.y).mul(0.65).add(0.35))).add(vec3(1, 0.98, 0.92).mul(core.mul(core).mul(0.16)));
    const stalk = hue.mul(smoothstep(0.55, 1, vIn.y).mul(0.5).add(0.02)).mul(facing.mul(0.6).add(0.4));
    const lit = mix(stalk, skin, vIn.x).mul(level).mul(water.dim(p).mul(0.7).add(0.3)).mul(D.glows.bell).toVar();
    lit.addAssign(water.light(p, n, v, mix(vec3(0.05, 0.13, 0.08), hue.mul(0.1).add(0.045), vIn.x), float(0.16), vMore.y).mul(0.8));
    lit.addAssign(lightRings.at(p).mul(glass.add(ribs.mul(0.5)).add(0.12)).mul(0.4));
    return vec4(lit, 1);
  })();
  return m;
};

/** Anemones. `iOpen` says how far each one has opened, 0..1. */
export const createAnemoneMaterial = (water: Underwater): MeshBasicNodeMaterial => {
  const m = basic('anemone', { side: DoubleSide }), vIn = passed('vec4', 'vAnemoneIn'), vN = passed('vec3', 'vAnemoneNormal'), vOpen = passed('vec2', 'vAnemoneOpen'); // way along an arm, or below 0 on the foot, across, own, sky
  m.positionNode = Fn(() => {
    const foot = instanced('iFoot', 'vec4'), more = instanced('iMore', 'vec4'), sky = instanced('iSky', 'float'), open = instanced('iOpen', 'float').toVar(), arm = attribute('aArm', 'vec4') as unknown as Vec4, n0 = attribute('normal', 'vec3') as unknown as Vec3; // height | normal, own || angle, ring, way along, 1 on an arm
    const h = foot.w, own = more.w, up = more.xyz, side = cross(up, vec3(0.31, 0.2, 0.93)).normalize().toVar(), ahead = cross(side, up).toVar(), place = (q: Vec3) => side.mul(q.x).add(up.mul(q.y)).add(ahead.mul(q.z));
    const s = arm.z, a = arm.x.add(own.mul(6.283)).toVar(), wave = sin(worldTime.mul(0.75).add(arm.x.mul(3)).sub(s.mul(2.4)).add(own.mul(20))).mul(s).mul(0.09).toVar();
    // Open arms lie outward like petals. Closed, they fold in over the middle.
    const out = mix(float(0.27).sub(s.mul(0.2)), float(0.2).add(arm.y.mul(0.12)).add(s.mul(arm.y.mul(-0.22).add(0.82))), open).add(wave.mul(0.6)), high = mix(float(0.62).add(s.mul(0.2)), float(0.62).add(s.mul(arm.y.mul(0.34).add(0.42))).sub(s.mul(s).mul(0.26)), open).add(wave.mul(0.4));
    const c = cos(a.add(wave.mul(0.7))), n = sin(a.add(wave.mul(0.7))), wide = s.oneMinus().mul(0.62).add(0.38).mul(s.pow(5).oneMinus().max(0.04)).mul(0.042).mul(mix(float(0.7), float(1), open));
    const tentacle = vec3(c.mul(out).sub(n.mul(positionGeometry.x).mul(wide)), high, n.mul(out).add(c.mul(positionGeometry.x).mul(wide)));
    const body = positionGeometry.mul(vec3(mix(float(1.12), float(1), open), 1, mix(float(1.12), float(1), open)));
    vIn.assign(vec4(mix(float(-1), s, arm.w), positionGeometry.x, own, sky));
    vN.assign(place(mix(n0, vec3(c.mul(-0.35), 0.9, n.mul(-0.35)), arm.w)));
    vOpen.assign(vec2(open, positionGeometry.y));
    return foot.xyz.add(place(mix(body, tentacle, arm.w)).mul(h));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize(), n = vN.normalize().toVar(), s = vIn.x.max(0).toVar(), arm = step(0, vIn.x).toVar(), own = vIn.z, hue = deepHue(fract(own.mul(4.1).add(0.35))).toVar(), open = vOpen.x;
    const colour = mix(vec3(0.17, 0.1, 0.1).mul(vOpen.y.mul(0.8).add(0.5)), mix(vec3(0.12, 0.09, 0.1), hue.mul(0.3).add(0.12), s), arm).toVar(), lit = water.light(p, n, v, colour, float(0.1), vIn.w).toVar();
    const tip = smoothstep(0.8, 0.97, s).mul(1.2).add(s.mul(s).mul(0.16)).add(smoothstep(0.75, 1, sin(s.mul(30)).mul(0.5).add(0.5)).mul(0.1)).mul(arm);
    lit.addAssign(hue.mul(tip).mul(open.mul(0.8).add(0.2)).mul(breath(own)).mul(water.dim(p)).mul(D.glows.anemone));
    lit.addAssign(lightRings.at(p).mul(tip.add(0.12)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Roots of the elder that stands above the hall. Warm light runs down in them. */
export const createDeepRootMaterial = (water: Underwater, noise: DataTexture): MeshBasicNodeMaterial => {
  const m = basic('deepRoot'), at = varying(attribute('aRoot', 'vec4')) as unknown as Vec4, n0 = varying(attribute('normal', 'vec3')) as unknown as Vec3; // around, metres along, radius, number
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), around = vec2(cos(at.x), sin(at.x)).mul(0.17).toVar();
    const bark = noiseOf(noise, vec2(around.x.add(around.y.mul(0.7)).add(at.w.mul(0.37)), at.y.mul(0.045)).mul(2.4)).toVar(), grain = noiseOf(noise, vec2(at.x.mul(0.31).add(at.w), at.y.mul(0.07))).b.toVar();
    const n = n0.normalize().add(vec3(bark.r.sub(0.5), bark.g.sub(0.5), bark.b.sub(0.5)).mul(0.9)).normalize().toVar();
    const colour = mix(vec3(0.11, 0.08, 0.06), vec3(0.24, 0.19, 0.13), smoothstep(0.25, 0.75, bark.a.mul(0.5).add(bark.r.mul(0.5))));
    const woodColour = skinDetail ? colour.mul(fibres(at.x.mul(32), at.y.mul(3)).mul(0.15).add(1)) : colour;
    const wind = sin(at.x.add(at.y.mul(2.1)).add(grain.mul(5)).add(at.w.mul(2.3))).mul(0.5).add(0.5), vein = smoothstep(0.82, 0.985, wind).add(smoothstep(0.66, 0.8, bark.g).mul(0.2)).toVar();
    const pulse = sin(at.y.mul(1.5).sub(worldTime.mul(0.55)).add(at.w.mul(1.9))).mul(0.5).add(0.5).pow(3).toVar(), rim = dot(n, v).abs().oneMinus().max(0).pow(3), sap = mix(tint('#ffb35c'), tint('#ff8a7a'), smoothstep(0.3, 0.8, at.w.mul(0.23).fract())).toVar();
    const lit = water.light(p, n, v, woodColour, float(0.1), float(0)).add(sap.mul(vein.mul(pulse.mul(1.5).add(0.22)).add(rim.mul(0.1))).mul(D.glows.root)).toVar();
    lit.addAssign(lightRings.at(p).mul(vein.mul(0.8).add(0.1)));
    return vec4(lit, 1);
  })();
  return m;
};

const right = () => (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, upward = () => (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;

/** Tiny living things. In a sunbeam they sparkle, and in the dark some of them glow. */
export const createPlanktonMaterial = (water: Underwater): MeshBasicNodeMaterial => {
  const m = basic('plankton', { transparent: true, depthWrite: false, blending: AdditiveBlending }), vLight = passed('vec3', 'vPlanktonLight'), vAt = passed('vec2', 'vPlanktonAt'), M = D.motes;
  m.positionNode = Fn(() => {
    const seed = uint(instanceIndex).mul(uint(13)), r = [0, 1, 2, 3, 4].map((i) => hash(seed.add(uint(i * 80021 + 7)))) as unknown as Float[], t = worldTime, turn = r[3].mul(6.283);
    const wrap = (v: Float, size: number, eye: Float) => v.sub(eye).div(size).fract().sub(0.5).mul(size).add(eye);
    const p = vec3(
      wrap(r[0].mul(M.wide).add(t.mul(0.05)).add(sin(t.mul(0.23).add(turn)).mul(0.4)), M.wide, cameraPosition.x),
      wrap(r[1].mul(M.high).sub(t.mul(r[4].mul(0.03).add(0.012))).add(sin(t.mul(0.31).add(turn.mul(2.1))).mul(0.2)), M.high, cameraPosition.y),
      wrap(r[2].mul(M.wide).add(t.mul(-0.03)).add(cos(t.mul(0.19).add(turn.mul(1.4))).mul(0.4)), M.wide, cameraPosition.z),
    ).toVar();
    const range = p.sub(cameraPosition).length().toVar(), seen = smoothstep(M.wide * 0.5, M.wide * 0.3, range).mul(smoothstep(0.25, 0.9, range)).mul(step(p.y, water.level.sub(0.05))).toVar();
    const day = (water.sun as unknown as Vec3).mul(water.beam(p)).mul(water.left(water.level.sub(p.y))).mul(0.13).add(water.tint(p).mul(water.glow).mul(water.haze(p)).mul(0.5));
    // Someone who swims through wakes them.
    const woken = smoothstep(1.9, 0.5, range).mul(0.5), own = step(0.72, r[4]).mul(breath(r[3])).add(woken.mul(r[4])), night = deepHue(r[3].mul(0.72)).mul(own).mul(water.dim(p)).mul(M.glow);
    vLight.assign(day.add(night).add(lightRings.at(p).mul(0.9)).mul(seen));
    vAt.assign(positionGeometry.xy);
    const size = float(M.size).mul(r[4].mul(0.9).add(0.6)).max(range.mul(0.0009)).mul(3.4);
    return p.add(right().mul(positionGeometry.x.mul(size))).add(upward().mul(positionGeometry.y.mul(size)));
  })();
  m.fragmentNode = Fn(() => {
    const d = dot(vAt, vAt).toVar();
    return vec4(vLight.mul(exp(d.mul(-30)).add(exp(d.mul(-4.5)).mul(0.12)).mul(smoothstep(1, 0.6, d))), 1);
  })();
  return m;
};

/** Bubbles: steady columns from the ground, and free ones that someone has let go. `iFrom`: where they set out, and how high they rise. */
export const createBubbleMaterial = (water: Underwater, clock: UniformNode<'float', number>): MeshBasicNodeMaterial => {
  const m = basic('bubble', { transparent: true, depthWrite: false }), vAt = passed('vec4', 'vBubbleAt'), vLight = passed('vec3', 'vBubbleLight');
  m.positionNode = Fn(() => {
    const from = instanced('iFrom', 'vec4'), more = instanced('iMore', 'vec3'), own = more.y, size = more.z, way = from.w.sub(from.y).max(0.01).toVar(), speed = size.mul(11).add(0.24).toVar(); // xyz, top | since when, or below 0 for a column, own, radius
    const steady = step(more.x, -0.5), gone = mix(clock.sub(more.x), fract(clock.mul(speed).div(way).add(own.mul(7.31))).mul(way).div(speed), steady).toVar(), up = gone.mul(speed).toVar();
    const wobble = vec2(sin(up.mul(5.5).add(own.mul(30))), cos(up.mul(4.7).add(own.mul(50)))).mul(up.min(1.5).mul(0.05)).add(vec2(sin(own.mul(90)), cos(own.mul(70))).mul(up.mul(0.05).add(0.03)));
    const p = from.xyz.add(vec3(wobble.x, up, wobble.y)).toVar(), there = step(0, gone).mul(step(up, way)).mul(smoothstep(0, 0.08, up)), R = size.mul(up.mul(0.05).add(0.7)).mul(there);
    vAt.assign(vec4(positionGeometry.xy, own, there));
    vLight.assign((water.sun as unknown as Vec3).mul(water.beam(p).mul(0.5).add(0.02)).mul(water.left(water.level.sub(p.y))).add(water.tint(p).mul(water.glow).mul(water.haze(p)).mul(2.4)).add(lightRings.at(p)));
    const squash = sin(clock.mul(9).add(own.mul(60))).mul(0.1).add(1);
    return p.add(right().mul(positionGeometry.x.mul(R).mul(squash))).add(upward().mul(positionGeometry.y.mul(R).div(squash)));
  })();
  m.fragmentNode = Fn(() => {
    const d = vAt.xy.length().toVar(), rim = smoothstep(0.55, 0.93, d).mul(smoothstep(1, 0.95, d)), shine = hill(vAt.xy.sub(vec2(-0.32, 0.38)).length().div(0.16)), low = hill(vAt.xy.sub(vec2(0.3, -0.42)).length().div(0.2)).mul(0.35), much = max(rim.mul(0.75), shine.add(low)).mul(vAt.w);
    return vec4(vLight.mul(rim.mul(0.9).add(shine.mul(2.6)).add(low)).div(much.max(0.02)), much);
  })();
  return m;
};
