import { fibres, wildlifeDetail } from './surfaceGrain.ts';
// The animals below the ponds of the fen: a shoal of small fish, drifting lanterns, and the moonwhale. Light comes from
// underwater.ts, like for everything down there.
import { Color, DoubleSide, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import {
  abs, asin, attribute, cameraPosition, cos, cross, dot, exp, float, Fn, fract, min, mix, modelNormalMatrix, normalLocal, positionGeometry, positionWorld, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { deepHue } from './deepMaterials.ts';
import { lightRings } from './lightRings.ts';
import type { Underwater } from './underwater.ts';
import { worldTime } from './worldTime.ts';
import { hill } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
const D = CONFIG.deep, M = D.whale;
const tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };
const instanced = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(name: string, type: T) => attribute(name, type) as unknown as Node<T>;
const basic = (name: string, more: ConstructorParameters<typeof MeshBasicNodeMaterial>[0] = {}) => { const m = new MeshBasicNodeMaterial(more); m.name = name; m.fog = false; return m; };

/** Small fish like slips of silver. They flash when they turn. `iAt`: place and beat of the tail, `iGo`: heading and half the length. */
export const createGlintMaterial = (water: Underwater): MeshBasicNodeMaterial => {
  const m = basic('glint', { side: DoubleSide }), vN = passed('vec3', 'vGlintNormal'), vIn = passed('vec4', 'vGlintIn'); // along, height, own, fin
  m.positionNode = Fn(() => {
    const at = instanced('iAt', 'vec4'), go = instanced('iGo', 'vec4'), own = instanced('iOwn', 'float'), part = attribute('aPart', 'vec2') as unknown as Vec2, n0 = attribute('normal', 'vec3') as unknown as Vec3; // way from the nose, 1 on a fin
    const f = go.xyz.normalize().toVar(), side = cross(vec3(0, 1, 0), f).add(vec3(1e-4, 0, 0)).normalize().toVar(), up = cross(f, side).toVar(), s = part.x;
    const bend = sin(at.w.sub(s.mul(3.6))).mul(s.mul(s).mul(0.3).add(0.015)), p = positionGeometry.mul(go.w).toVar();
    vN.assign(side.mul(n0.x).add(up.mul(n0.y)).add(f.mul(n0.z.add(n0.x.mul(cos(at.w.sub(s.mul(3.6)))).mul(s).mul(0.6)))));
    vIn.assign(vec4(s, positionGeometry.y, own, part.y));
    return at.xyz.add(side.mul(p.x.add(bend.mul(go.w)))).add(up.mul(p.y)).add(f.mul(p.z));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), n0 = vN.normalize().toVar(), n = n0.mul(dot(n0, v).sign()).toVar(), s = vIn.x, high = smoothstep(-0.12, 0.2, vIn.y).toVar(), own = vIn.z, fin = vIn.w;
    const silver = mix(vec3(0.5, 0.6, 0.55), vec3(0.03, 0.11, 0.085), high), stripe = hill(vIn.y.sub(0.045).div(0.035)).mul(smoothstep(0.1, 0.25, s)).mul(fin.oneMinus()), colour = mix(silver, vec3(0.12, 0.2, 0.16), fin).mul(0.34);
    const lit = water.light(p, mix(n, vec3(0, 1, 0), 0.25).normalize(), v, colour, float(0.35), float(0.16)).toVar();
    // Scales are small mirrors: whoever looks at the right moment sees them flash.
    const flash = dot(n, vec3(0.25, 0.75, 0.4).normalize().add(v).normalize()).max(0).pow(30).mul(fin.oneMinus());
    lit.addAssign(water.tint(p).mul(water.haze(p)).mul(water.glow).mul(flash).mul(1.7).add((water.sun as unknown as Vec3).mul(water.beam(p)).mul(water.left(water.level.sub(p.y))).mul(flash).mul(0.5)));
    lit.addAssign(mix(tint('#35f0d0'), tint('#6fa8ff'), step(0.72, own)).mul(stripe.mul(0.8).add(fin.mul(0.04))).mul(water.dim(p)));
    // Eye.
    const eye = vec2(s.sub(0.13).mul(1.9), vIn.y.sub(0.03)).length();
    lit.mulAssign(smoothstep(0.04, 0.062, eye).mul(0.94).add(0.06));
    lit.addAssign(lightRings.at(p).mul(stripe.add(0.15)));
    return vec4(lit, 1);
  })();
  return m;
};

/** Soft lanterns that swim by closing their bell. `iAt`: place and radius, `iMore`: how far closed, lean along x and z, light, `iOwn`. */
export const createLanternMaterial = (water: Underwater, noise: DataTexture): MeshBasicNodeMaterial => {
  const m = basic('deepLantern', { side: DoubleSide, transparent: true, depthWrite: false }), vN = passed('vec3', 'vLanternNormal'), vIn = passed('vec4', 'vLanternIn'), vMore = passed('vec3', 'vLanternMore'); // kind (0 bell, 1 arm, 2 thread), way down, angle, own | light, across, closed
  m.positionNode = Fn(() => {
    const at = instanced('iAt', 'vec4'), more = instanced('iMore', 'vec4'), own = instanced('iOwn', 'float'), part = attribute('aPart', 'vec4') as unknown as Vec4, n0 = attribute('normal', 'vec3') as unknown as Vec3; // kind, way down 0..1, angle, across
    const s = part.y, a = part.z, c = more.x.toVar(), kind = part.x, bell = step(kind, 0.5).toVar(), t = worldTime;
    // The bell: closing pulls its rim in and stretches it.
    const squeeze = float(1).sub(c.mul(s.mul(s)).mul(0.42)), dome = positionGeometry.mul(vec3(squeeze, c.mul(0.2).add(0.92), squeeze)).toVar();
    // Arms and threads hang from below, and follow late.
    const lag = sin(t.mul(0.9).sub(s.mul(4.2)).add(a.mul(2)).add(own.mul(30))).mul(s).mul(0.24), long = mix(float(1.7), float(3.7), step(1.5, kind)).mul(a.mul(7).sin().mul(0.16).add(1)), root = mix(float(0.16), float(0.86), step(1.5, kind)).mul(float(1).sub(c.mul(0.34)));
    const wide = mix(s.oneMinus().mul(0.2).add(0.02).mul(sin(s.mul(17).add(a.mul(5)).add(part.w.mul(1.5))).mul(0.34).add(1)), float(0.013), step(1.5, kind)), dir = vec2(cos(a), sin(a)), open = root.add(s.mul(mix(float(0.12), float(0.2), step(1.5, kind))));
    const tail = vec3(dir.x.mul(open).sub(dir.y.mul(part.w).mul(wide)).add(lag.mul(cos(a.add(1.3)))), s.mul(long).negate().mul(c.mul(0.12).add(0.94)).add(mix(float(-0.08), float(-0.12), step(1.5, kind))), dir.y.mul(open).add(dir.x.mul(part.w).mul(wide)).add(lag.mul(sin(a.add(1.3)))));
    const q = mix(tail, dome, bell).toVar(), lean = more.yz.mul(q.y.mul(-0.12).add(1)).toVar();
    // It leans into the way it swims. What hangs below stays behind.
    q.x.addAssign(lean.x.mul(q.y)); q.z.addAssign(lean.y.mul(q.y)); q.y.subAssign(dot(more.yz, q.xz).mul(0.8).mul(bell));
    vN.assign(mix(vec3(dir.x, 0.1, dir.y), n0, bell));
    vIn.assign(vec4(kind, s, a, own));
    vMore.assign(vec3(more.w, part.w, c));
    return at.xyz.add(q.mul(at.w));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), n = vN.normalize().toVar(), facing = dot(n, v).abs().toVar(), kind = vIn.x, s = vIn.y, a = vIn.z, own = vIn.w, bell = step(kind, 0.5).toVar(), hue = deepHue(fract(own.mul(3.9).add(0.1))).toVar(), pale = mix(hue, vec3(0.9, 1, 1), 0.45).toVar();
    const level = vMore.x.mul(1.5).add(vMore.z.mul(0.35)).add(0.5).toVar(), rim = facing.oneMinus().max(0).pow(2).toVar(), ribs = smoothstep(0.86, 1, sin(a.mul(8)).abs()).mul(smoothstep(0.12, 0.4, s)), hem = smoothstep(0.88, 1, s), clouds = (texture(noise, vec2(a.mul(0.16).add(own), s.mul(0.5).add(own.mul(3)))) as unknown as Vec4).g;
    // A light shines through from the top, and small ones sit along the hem.
    const rings = hill(s.div(0.3)).mul(0.8).add(smoothstep(0.35, 0.95, sin(a.mul(12))).mul(hill(s.sub(0.86).div(0.05))));
    const glow = mix(hue.mul(float(1).sub(vMore.y.abs()).mul(0.5).add(0.35)).mul(s.oneMinus().max(0).pow(1.4)), hue.mul(rim.mul(0.85).add(ribs.mul(0.42)).add(0.06).add(clouds.mul(0.1))).add(pale.mul(hem.mul(0.8).add(rings.mul(0.75)))), bell).toVar();
    if (wildlifeDetail) glow.mulAssign(fibres(a.mul(48), s.mul(34)).mul(bell).mul(0.09).add(1));
    const hidden = mix(s.oneMinus().mul(0.5).add(0.1), rim.mul(0.55).add(hem.mul(0.5)).add(rings.mul(0.35)).add(0.13), bell).clamp(0.03, 0.95).toVar();
    const lit = glow.mul(level).mul(water.dim(p).mul(0.6).add(0.4)).mul(mix(1, CONFIG.deep.night.lanterns, water.night)).add(water.light(p, n, v, mix(hue, vec3(1), 0.5).mul(0.3), float(0.4), float(0.2)).mul(hidden)).add(lightRings.at(p).mul(rim.add(hem).add(0.1)));
    return vec4(lit.div(hidden), hidden);
  })();
  return m;
};

/** What the moonwhale's shader has to know: how its spine bends, its tail, its eyelids and its song. */
export const createWhaleState = () => ({ bend: uniform(0), beat: uniform(0), effort: uniform(0.6), blink: uniform(0), /** Metres that the light of the song has run along it. */ front: uniform(-99), light: uniform(0), side: uniform(0) });
export type WhaleState = ReturnType<typeof createWhaleState>;

/**
 * The moonwhale. At rest it lies along z with its nose at -z. `aBody`: way from the nose to the tail 0..1, angle around the
 * spine (0 on its left, a quarter up), how far out on a fin, and which part: 0 body, 1 flukes, 2 and 3 the fins.
 */
export const createWhaleMaterial = (water: Underwater, noise: DataTexture, state: WhaleState): MeshBasicNodeMaterial => {
  const m = basic('moonwhale'), vBody = passed('vec4', 'vWhaleBody'), vRest = passed('vec3', 'vWhaleRest'), vN = passed('vec3', 'vWhaleNormal'), L = M.length;
  const { bend, beat, effort } = state;
  m.positionNode = Fn(() => {
    const body = attribute('aBody', 'vec4') as unknown as Vec4, n0 = (attribute('normal', 'vec3') as unknown as Vec3).toVar(), p = positionGeometry.toVar(), u = body.x, part = body.w, fin = step(1.5, part).toVar();
    // The long fins row slowly, each around its shoulder.
    const flap = sin(beat.mul(0.5).add(0.6)).mul(0.2).add(sin(beat.mul(0.23)).mul(0.1)).sub(0.12).mul(effort.mul(0.5).add(0.6)), out = body.z, left = step(part, 2.5).mul(2).sub(1);
    const angle = flap.mul(out.mul(0.75).add(0.35)).mul(fin).toVar(), c = cos(angle), s = sin(angle), sx = left.negate(), px = p.x.sub(sx.mul(L * 0.075)), py = p.y.add(L * 0.05);
    const turned = vec3(px.mul(c).sub(py.mul(s).mul(sx)).add(sx.mul(L * 0.075)), px.mul(s).mul(sx).add(py.mul(c)).sub(L * 0.05), p.z);
    p.assign(mix(p, turned, fin));
    n0.assign(mix(n0, vec3(n0.x.mul(c).sub(n0.y.mul(s).mul(sx)), n0.x.mul(s).mul(sx).add(n0.y.mul(c)), n0.z), fin));
    // Its tail beats up and down, in a wave that runs back along the body.
    const phase = beat.sub(u.mul(3.2)).toVar(), much = u.mul(u).mul(0.62).add(0.05).mul(effort).mul(0.5).toVar(), slope = cos(phase).mul(much).mul(-3.2 / L).add(sin(phase).mul(u.mul(0.62)).mul(effort).div(L));
    p.y.addAssign(sin(phase).mul(much));
    n0.assign(vec3(n0.x, n0.y, n0.z.sub(slope.mul(n0.y))));
    // It leans into its turns: the whole spine lies on a curve.
    const z = p.z.toVar();
    p.x.addAssign(bend.mul(z.mul(z)).mul(-0.5));
    n0.assign(vec3(n0.x, n0.y, n0.z.add(bend.mul(z).mul(n0.x))).normalize());
    vBody.assign(body);
    vRest.assign(positionGeometry);
    vN.assign(n0);
    normalLocal.assign(n0);
    return p;
  })();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, v = cameraPosition.sub(p).normalize().toVar(), n0 = modelNormalMatrix.mul(vN.normalize()).normalize().toVar(), rest = vRest, u = vBody.x, a = vBody.y, out = vBody.z, part = vBody.w, body = step(part, 0.5).toVar(), limb = body.oneMinus().toVar();
    // From belly to back on both sides alike. `a` itself begins and ends in the middle of one flank, where any pattern would break off.
    const up = mix(a, asin(sin(a).clamp(-1, 1)), body).toVar();
    const wide = (texture(noise, vec2(rest.z.mul(0.09), up.mul(0.12).add(rest.y.mul(0.05)))) as unknown as Vec4).toVar(), fine = (texture(noise, vec2(rest.z.mul(0.42).add(rest.x.mul(0.2)), up.mul(0.5).add(rest.y.mul(0.3)))) as unknown as Vec4).toVar();
    // Dark above, pale below, with a soft and uneven border. Long grooves run along the throat.
    const height = sin(a).toVar(), belly = smoothstep(0.02, -0.42, height.add(wide.r.sub(0.5).mul(0.55)).add(smoothstep(0.55, 0.9, u).mul(0.35))).mul(body).toVar(), under = smoothstep(0.1, -0.3, n0.y).mul(limb);
    const groove = smoothstep(0.55, 1, sin(a.mul(34)).abs()).mul(smoothstep(-0.12, -0.35, height)).mul(smoothstep(0.03, 0.09, u)).mul(smoothstep(0.5, 0.36, u)).mul(body).toVar();
    const shoulder = smoothstep(0.3, 0.1, out).mul(step(1.5, part)).toVar(); // the fins grow out of the pale belly
    const skin = mix(tint(M.back), tint(M.belly), belly.max(under.mul(0.7)).max(shoulder.mul(0.72))).mul(fine.g.mul(0.5).add(0.72)).mul(groove.mul(0.55).oneMinus()).toVar();
    skin.mulAssign(smoothstep(0.55, 0.75, wide.g.mul(0.6).add(fine.a.mul(0.4))).mul(0.5).mul(belly.oneMinus()).add(0.9));
    if (wildlifeDetail) skin.mulAssign(fibres(rest.z.mul(75), up.mul(62)).mul(0.12).add(1));
    // The mouth is a long, quiet line.
    const smile = hill(rest.y.add(L * 0.03).sub(u.sub(0.02).mul(u.sub(0.02)).mul(L * 0.5)).div(L * 0.0035)).mul(smoothstep(0.185, 0.165, u)).mul(body);
    skin.mulAssign(smile.mul(0.7).oneMinus());

    // Its eye: small, amber and calm.
    const e = vec2(rest.z.add(L * (0.42 - 0.185)), rest.y.add(L * 0.017)).div(L * 0.0105).toVar(), d = e.length().toVar(), lid = smoothstep(1.55, 1.1, d).mul(body).toVar(), open = state.blink.mul(-1.25).add(0.92).toVar(), ball = smoothstep(1.02, 0.94, d).mul(smoothstep(-0.05, 0.05, open.sub(e.y.add(0.12).abs()))).mul(body).toVar();
    const iris = mix(vec3(0.75, 0.42, 0.12), vec3(0.14, 0.06, 0.03), smoothstep(0.42, 0.95, d)), pupil = smoothstep(0.44, 0.36, vec2(e.x.mul(0.75), e.y.mul(1.15)).length());
    skin.assign(mix(skin, skin.mul(0.5), lid));

    const n = n0.add(fine.rgb.sub(0.5).mul(0.24)).normalize().toVar(), lit = water.light(p, n, v, skin, float(0.3), float(0.05)).toVar();
    // It carries some light of its own, or nobody would ever see how pale its belly is.
    lit.addAssign(skin.mul(water.tint(p).mul(water.haze(p).mul(water.glow).mul(2.6)).add(mix(tint(M.light[0]), tint(M.light[1]), 0.3).mul(state.light.mul(0.1).add(0.05)))).mul(dot(n, v).max(0).mul(0.6).add(0.4)));
    // A soft light from the water behind it draws its outline.
    lit.addAssign(water.tint(p).mul(water.haze(p)).mul(water.glow).mul(dot(n, v).max(0).oneMinus().max(0).pow(3)).mul(0.85));
    const look = mix(iris, vec3(0.008), pupil).mul(0.32).add(vec3(0.9, 1, 1).mul(hill(e.sub(vec2(-0.3, 0.34)).length().div(0.15)).mul(0.5)));
    lit.assign(mix(lit, look, ball));

    // Freckles of light in long lines, and a pale moon behind each eye. While it sings, light runs over it from the nose to the tail.
    const along = rest.z.add(L * 0.42).toVar(), shadeOf = smoothstep(0.1, 0.9, u), hue = mix(tint(M.light[0]), tint(M.light[1]), shadeOf).toVar(), front = state.front, run = hill(along.sub(front).div(0.85)).add(exp(along.sub(front).min(0).div(2.6)).mul(step(along, front)).mul(0.35)).mul(state.light).toVar();
    const freckle = (cells: number, size: number, shift: number) => {
      // a whole number of cells around the body, so that no spot is cut where the angle begins again
      const g = vec2(along.mul(cells).add(shift), a.mul(Math.round(cells * 0.92 * Math.PI * 2) / (Math.PI * 2))).toVar(), cell = g.floor().toVar(), r = (texture(noise, cell.mul(0.137).add(shift * 0.31)).level(float(0)) as unknown as Vec4).toVar(), off = g.sub(cell).sub(r.xy.sub(0.5).mul(0.68).add(0.5)).length(); // whole, inside its cell
      return smoothstep(size, size * 0.3, off).mul(step(0.5, r.z));
    };
    const lines = smoothstep(0.16, 0.03, abs(height.sub(sin(along.mul(0.55)).mul(0.1)).sub(0.12))).add(smoothstep(0.12, 0.02, abs(height.sub(0.62).add(sin(along.mul(0.7)).mul(0.06)))).mul(0.8)).toVar();
    const dots = freckle(2.8, 0.16, 0.4).mul(lines.add(0.12)).add(freckle(4.9, 0.16, 2.7).mul(lines.mul(0.7).add(0.05))).mul(body).mul(smoothstep(0.2, 0.3, u)).toVar(), edge = smoothstep(0.86, 1, out).mul(limb).mul(0.35).add(freckle(4, 0.16, 5.1).mul(limb).mul(shoulder.oneMinus()).mul(0.5));
    const q = vec2(along.sub(L * 0.31), a.sub(0.52).mul(L * 0.1)).toVar(), mirrored = vec2(along.sub(L * 0.31), float(Math.PI - 0.52).sub(a).mul(L * 0.1)), moon = min(q.length(), mirrored.length()).toVar(), bite = min(q.sub(vec2(0.17, 0.12)).length(), mirrored.sub(vec2(0.17, 0.12)).length()), crescent = smoothstep(0.44, 0.38, moon).mul(smoothstep(0.35, 0.42, bite)).mul(body);
    const calm = sin(worldTime.mul(0.33).sub(along.mul(0.5))).mul(0.25).add(0.6).mul(mix(1, CONFIG.deep.night.whale, water.night));
    lit.addAssign(hue.mul(dots.add(edge)).mul(calm.mul(0.62).add(run.mul(2.4))));
    lit.addAssign(mix(hue, vec3(1), 0.4).mul(crescent.mul(fine.g.mul(0.6).add(0.55))).mul(calm.mul(0.42).add(run.mul(1.1))));
    lit.addAssign(hue.mul(groove.mul(0.3).add(belly.mul(0.025))).mul(run));
    lit.addAssign(lightRings.at(p).mul(dots.mul(1.4).add(crescent).add(0.06)));
    return vec4(lit, 1);
  })();
  return m;
};
