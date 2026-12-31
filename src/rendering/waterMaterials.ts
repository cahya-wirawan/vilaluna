import { BackSide, Color, DoubleSide, MeshBasicNodeMaterial, type Vector4, type DataTexture, type Node, type UniformArrayNode, type UniformNode } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, exp, float, Fn, hash, If, int, max, mix, normalLocal, positionGeometry, positionViewDirection, positionWorld,
  property, screenUV, smoothstep, step, sin, texture, uint, uniform, uv, varying, varyingProperty, vec2, vec3, vec4, viewportSharedTexture,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality, qualityName } from '../core/quality.ts';
import { flags } from '../core/flags.ts';
import type { Atmosphere } from './atmosphere.ts';
import { dream } from './dream.ts';
import { lightRings } from './lightRings.ts';
import type { LightWaves } from './lightWaves.ts';
import { nightGround, nightHue, shadeOf } from './night.ts';
import { rainfall } from './rain.ts';
import type { Reflection } from './reflection.ts';
import { season } from './season.ts';
import { TranslucentMaterial } from './translucent.ts';
import type { Underwater } from './underwater.ts';
import type { Wind } from './wind.ts';
import { hill } from './shared.ts';
import { wake } from './wake.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const W = CONFIG.water;
const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };

export interface WaterShading {
  atmosphere: Atmosphere;
  waves: LightWaves;
  wind: Wind;
  noise: DataTexture;
  ripples: DataTexture;
  reflection: Reflection;
  /** Seconds, advanced by the game, so rings and waves stop when it does. */
  clock: UniformNode<'float', number>;
  /** x, z, start time, strength. Negative strength: a steady source, such as a waterfall. */
  rings: UniformArrayNode<'vec4'>;
  ringCount: number;
  /** Light poured into the spring aloft: when (on the clock of the water), and its colour. */
  poured: UniformNode<'vec4', Vector4>;
}

/** Looks a direction up in the plain sky, with canyon walls where the open sky ends. */
const surroundings = (atmosphere: Atmosphere, dir: Vec3): Vec3 => {
  const open = smoothstep(0.1, 0.75, dir.z.negate()).max(smoothstep(0.35, 0.8, dir.x).mul(0.6));
  const wall = smoothstep(0.08, 0.5, dir.y).oneMinus().mul(open.oneMinus()).mul(0.8);
  return mix(atmosphere.radiance(dir), colour(CONFIG.light.bounce).mul(atmosphere.brightness).mul(0.55), wall);
};

/** The same from the lake: towers and cliffs stand all around it, blue with distance, and only between them is sky. It isn't the real outline, but ripples hide that. */
const shores = (atmosphere: Atmosphere, noise: DataTexture, dir: Vec3, at: Vec2, around: Vec3): Vec3 => {
  const S = W.lake.shores, flat = dir.xz.div(dir.xz.length().max(0.05)), place = flat.mul(S.turns).add(at.div(S.moves)).toVar();
  const high = smoothstep(S.gaps[0], S.gaps[1], texture(noise, place).r).mul(S.high).add(texture(noise, place.mul(3.7)).g.mul(S.rough)).add(S.least);
  const stone = smoothstep(high.add(S.soft), high.sub(S.soft), dir.y).mul(S.share), air = atmosphere.cooled(atmosphere.radiance(vec3(flat.x, 0.12, flat.y)), float(1)).mul(S.air);
  return mix(around, mix(colour(S.colour).mul(atmosphere.brightness), air, S.haze), stone);
};

/** Pools and streams, in one mesh. Depth, flow and foam were worked out by tools/bake-water.ts. */
export const createWaterMaterial = ({ atmosphere, waves, wind, noise, ripples, reflection, clock, rings, ringCount }: WaterShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, transparent: true, depthWrite: true });
  m.name = 'water';
  const detail = qualityName !== 'light' && !flags.plainWater;
  m.alphaTest = 0.012; // water that has thinned out to nothing must not hide the fall behind it
  m.mirrorsSky = false;
  // The mirror image already shows the planet, so only the sun adds a glint of its own.
  m.glint = atmosphere.daylight.sub(0.18).mul(4).clamp(0, 1);
  const vWater = varying(attribute('aWater', 'vec4')) as unknown as Vec4, vFlow = varying(attribute('aFlow', 'vec2')) as unknown as Vec2;
  const outNormal = property('vec3', 'waterNormal'), outLight = property('vec3', 'waterLight'), outMilk = property('vec3', 'waterMilk'), outAlpha = property('float', 'waterAlpha'), outRough = property('float', 'waterRough');

  const night = nightGround();
  m.colorNode = Fn(() => {
    const p = positionWorld, at = p.xz, depth = vWater.x.max(0).toVar(), calm = vWater.z.clamp(0, 1).toVar(), speed = vWater.w;
    const toEye = cameraPosition.sub(p).toVar(), range = toEye.length().toVar(), v = toEye.div(range).toVar();

    // Waves ride on the flow. Two copies fade in and out in turn, so neither ever stretches too far.
    const lake = step(p.y, CONFIG.world.fen.water + 0.4).mul(step(CONFIG.world.fen.water - 0.4, p.y)).toVar();
    const gust = smoothstep(0.34, 0.7, texture(noise, at.div(41).sub(wind.direction.mul(clock.mul(0.05)))).r).toVar();
    const flow = vFlow.add(wind.direction.mul(0.05)).toVar(), beat = clock.div(1.7).add(texture(noise, at.div(9)).g.mul(1.6)).toVar();
    const a = beat.fract().toVar(), b = beat.add(0.5).fract().toVar(), share = a.mul(2).sub(1).abs().toVar();
    const wave = (phase: Float, size: number, shift: number) => texture(ripples, at.sub(flow.mul(phase.sub(0.5).mul(1.7))).div(size).add(shift)) as unknown as Vec4;
    const broad = mix(wave(a, 3.1, 0), wave(b, 3.1, 0.37), share), fine = mix(wave(a, 0.93, 0.13), wave(b, 0.93, 0.71), share).toVar();
    const lively = mix(speed.mul(2.6).add(0.9), gust.mul(0.85).add(0.3), calm).toVar();
    const slope = broad.xy.mul(2).sub(1).add(fine.xy.mul(2).sub(1).mul(0.55)).mul(lively).mul(W.ripples).mul(smoothstep(0, 0.12, depth)).mul(mix(float(1), float(W.lake.ripples), lake)).toVar();

    if (detail) {
      // Capillary waves are visible only near the viewer, with less amplitude in still pools.
      const close = smoothstep(4, 24, range).oneMinus();
      slope.addAssign(fine.xy.mul(2).sub(1).mul(close).mul(gust.mul(0.45).add(0.15)).mul(W.ripples).mul(smoothstep(0.02, 0.16, depth)));
    }
    // On frosty mornings thin ice reaches out from the shores of quiet water. Long needles of it lie side by side.
    const needles = texture(noise, vec2(at.x.mul(0.86).add(at.y.mul(0.5)).mul(0.9), at.x.mul(-0.5).add(at.y.mul(0.86)).mul(0.22))).toVar(), edge = depth.sub(needles.g.sub(0.5).mul(0.07)).sub(texture(noise, at.div(5.3)).r.sub(0.5).mul(0.5)).toVar();
    const ice = season.ice.mul(smoothstep(season.ice.mul(0.4), season.ice.mul(0.4).sub(0.035), edge)).mul(smoothstep(0.55, 0.9, calm)).mul(smoothstep(0.02, 0.3, season.ice)).toVar();
    // Rings spread from falls and footsteps.
    const stirred = float(0).toVar(), woken = float(0).toVar();
    for (let i = 0; i < ringCount; i++) {
      const ring = rings.element(int(i)) as unknown as Vec4, away = at.sub(ring.xy).toVar(), d = away.length().max(0.02).toVar(), age = clock.sub(ring.z).max(0).toVar();
      const steady = sin(d.mul(8.5).sub(clock.mul(8))).mul(exp(d.mul(-0.36))).mul(smoothstep(0.1, 0.8, d));
      const front = d.sub(age.mul(0.85)).toVar();
      const passing = sin(front.mul(15)).mul(hill(front.div(age.mul(0.16).add(0.2)))).mul(exp(age.mul(-0.75)));
      slope.addAssign(away.div(d).mul(mix(passing, steady, step(ring.w, 0))).mul(ring.w.abs()).mul(W.rings).mul(calm));
      // Rings from a hand are stronger than any step. Their crests gather the sunlight, and glow a little at night.
      stirred.addAssign(passing.max(0).pow(3).mul(ring.w.sub(1).max(0)));
      woken.addAssign(mix(passing.max(0).pow(2), steady.max(0).pow(2).mul(0.35), step(ring.w, 0)).mul(ring.w.abs()));
    }
    // The wandering leaf leaves small waves behind, and light at night.
    const trail = vec3(0).toVar();
    If(lake.greaterThan(0.5).and(wake.count.greaterThan(0)), () => { trail.assign(wake.at(at as unknown as Vec2)); slope.addAssign(trail.xy.mul(CONFIG.boat.wake.waves)); });
    // Every raindrop draws a small ring of its own, in cells that take turns.
    If(rainfall.greaterThan(0.01).and(range.lessThan(38)), () => {
      for (const [cells, shift] of [[2.3, 0], [3.1, 0.47]]) {
        const spot = at.mul(cells).add(shift * 17), cell = spot.floor().toVar(), seed = uint(cell.x.add(2048)).mul(uint(4096)).add(uint(cell.y.add(2048))).add(uint(shift * 1000)).toVar();
        const turn = clock.mul(1.15).add(hash(seed)).toVar(), age = turn.fract().toVar(), again = seed.add(uint(turn.floor()).mul(uint(7919))).toVar();
        const away = spot.sub(cell).sub(vec2(hash(again), hash(again.add(uint(99991)))).mul(0.4).add(0.3)).toVar(), d = away.length().max(0.01).toVar(), front = d.sub(age.mul(0.42)).mul(24).toVar();
        const ring = sin(front.mul(1.6)).mul(exp(front.mul(front).mul(-0.35))).mul(age.oneMinus().max(0).pow(1.5)).mul(smoothstep(0.48, 0.36, d)).mul(step(hash(again.add(uint(5003))), rainfall.mul(0.9)));
        slope.addAssign(away.div(d).mul(ring).mul(CONFIG.rain.rings).mul(smoothstep(38, 12, range)));
      }
    });
    slope.mulAssign(ice.mul(0.94).oneMinus());
    slope.addAssign(needles.rb.sub(0.5).mul(ice).mul(0.1));
    const n = vec3(slope.x.negate(), 1, slope.y.negate()).normalize().toVar();
    const facing = dot(n, v).clamp(0.03, 1).toVar(), least = mix(float(W.mirror.least), float(W.lake.mirror.least), lake), mirror = facing.oneMinus().max(0).pow(mix(float(W.mirror.falloff), float(W.lake.mirror.falloff), lake)).mul(least.oneMinus()).add(least).toVar();

    // The bed, seen along the bent ray and dimmed by the water it crosses, on the way in and out.
    const bent = v.negate().refract(n, float(1 / 1.33)).toVar(), way = depth.div(bent.y.negate().max(0.25)).toVar(), bed = p.add(bent.mul(way.min(2.2))).toVar();
    // Over the wells of the fen the water is clear, and who looks down sees far into them. From the side it is like any other water.
    const from = CONFIG.deep.above, wells = CONFIG.world.deep.mouths.map(({ x, z, r, lip }) => smoothstep(r + lip * 0.6, r + lip + 1.4, at.distance(vec2(x, z))).oneMinus()
      .mul(smoothstep(from.within * 0.75, from.within, cameraPosition.xz.distance(vec2(x, z))).oneMinus()));
    const well = wells[0].max(wells[1]).mul(smoothstep(0.2, 0.55, v.y)).mul(smoothstep(from.height * 0.6, from.height, toEye.y).oneMinus()).toVar();
    const kept = exp(mix(vec3(...W.absorption), vec3(...from.absorption), well).mul(way.add(depth.mul(0.6))).negate()).toVar();
    const ray = atmosphere.lampDirection, spot = bed.xz.add(ray.xz.div(ray.y.max(0.25)).mul(depth)).toVar();
    const light1 = texture(ripples, spot.div(2.3).add(vec2(clock.mul(0.021), clock.mul(0.013)))).b, light2 = texture(ripples, vec2(spot.y, spot.x.negate()).div(1.9).add(vec2(clock.mul(-0.017), clock.mul(0.023)))).b;
    const web = light1.min(light2).mul(3).sub(0.32).mul(W.caustics).mul(smoothstep(0.02, 0.3, depth)).mul(exp(depth.mul(-0.7))).mul(smoothstep(20, 60, range).oneMinus()).toVar();
    const milky = exp(way.mul(mix(float(W.milkiness), from.milkiness, well)).negate()).oneMinus().toVar();
    const ambient = atmosphere.radiance(vec3(0, 1, 0)).mul(0.9).add(atmosphere.brightness.mul(0.075)).add(waves.around(at).mul(CONFIG.waves.water)), body = colour(W.milk).mul(milky).mul(ambient).toVar();

    // The mirror image: the real scene for the nearest pool, the open sky for everything else.
    const bounce = v.negate().reflect(n).toVar();
    bounce.y.assign(bounce.y.abs().max(0.02));
    const mirrored = bounce.normalize().toVar(), seen = surroundings(atmosphere, mirrored).toVar();
    If(lake.greaterThan(0.5), () => { seen.assign(shores(atmosphere, noise, mirrored, at, seen)); });
    if (reflection.enabled) {
      const straight = vec3(v.x.negate(), v.y, v.z.negate());
      const q = reflection.matrix.mul(vec4(p.add(straight.add(bounce.sub(straight).mul(0.8)).mul(7)), 1)).toVar(), place = q.xy.div(q.w.max(0.01)).mul(vec2(0.5, -0.5)).add(0.5).toVar();
      // Ripples look a little past the edge of the picture. There its last column goes on, or a stripe of another colour would run down the edge.
      const inside = smoothstep(-0.14, -0.05, place.x).mul(smoothstep(-0.14, -0.05, place.x.oneMinus())).mul(smoothstep(0, 0.02, place.y)).mul(smoothstep(0, 0.02, place.y.oneMinus()));
      const same = smoothstep(0.02, 0.1, p.y.sub(reflection.level).abs()).oneMinus();
      seen.assign(mix(seen, texture(reflection.target.texture, place.clamp(0.002, 0.998)).rgb, inside.mul(same).mul(smoothstep(0.6, 0.95, calm)).mul(reflection.weight)));
    }

    // Bubbles where water falls, runs steeply or meets the shore.
    const lap = sin(clock.mul(0.9).add(texture(noise, at.div(5)).r.mul(14))).mul(0.012).add(0.03);
    const shore = smoothstep(0.0, 0.012, depth).mul(smoothstep(lap, lap.add(0.035), depth).oneMinus()).mul(0.42);
    const amount = max(vWater.y, shore).toVar(), foam = smoothstep(amount.oneMinus(), amount.oneMinus().add(0.42), fine.w.mul(0.85).add(broad.w.mul(0.3))).mul(amount.min(1).mul(0.55).add(0.4)).mul(step(0.01, amount)).toVar();

    if (detail) {
      // Break up uniform foam using the two existing bubble fields; keep its silhouette.
      const close = smoothstep(3, 24, range).oneMinus();
      foam.mulAssign(fine.w.mul(0.35).add(0.75).mul(broad.w.mul(0.18).add(0.9)).sub(1).mul(close).add(1));
      foam.assign(foam.clamp(0, 1));
    }
    // Ice is milky like foam, brightest along its needles and at its rim.
    foam.assign(max(foam, ice.mul(smoothstep(0.44, 0.7, needles.r).mul(0.16).add(hill(edge.sub(season.ice.mul(0.37)).div(0.016) as unknown as Float).mul(0.3)).add(smoothstep(0.3, 0, edge).mul(0.22)).add(0.15))));
    // After dark, living light drifts in the water. It gathers in slow webs, along the shore, and wherever something stirs.
    const living = vec3(0).toVar();
    If(atmosphere.stars.greaterThan(0.01), () => {
      const swarm = smoothstep(0.42, 0.7, texture(noise, at.div(7.3).add(clock.mul(0.004))).level(int(0)).g).toVar(), webs = web.max(0).mul(swarm.mul(1.5).add(0.12));
      const amount = webs.add(woken.mul(1.5)).add(foam.mul(0.32)).add(smoothstep(0.5, 0.95, fine.w).mul(swarm).mul(speed.mul(0.7).add(0.12)));
      living.assign(night(shadeOf(at, swarm).mul(0.45)).mul(amount).mul(atmosphere.stars).mul(CONFIG.night.water));
      living.addAssign((wake.colour as unknown as Vec3).mul(trail.z).mul(webs.mul(1.6).add(fine.w.mul(0.3)).add(0.16)).mul(atmosphere.stars).mul(CONFIG.boat.wake.glow));
      If(lightRings.count.greaterThan(0), () => { living.addAssign(lightRings.at(p).mul(web.max(0).mul(1.5).add(foam.mul(0.5)).add(0.05)).mul(atmosphere.stars).mul(CONFIG.rings.ground)); });
    });

    outNormal.assign(n);
    outRough.assign(mix(float(W.roughness), float(0.6), foam.max(ice.mul(0.22))).add(smoothstep(10, 70, range).mul(0.12)));
    if (detail) outRough.assign(outRough.add(smoothstep(4, 24, range).oneMinus().mul(fine.w.sub(0.5)).mul(0.10).mul(foam.oneMinus())).clamp(0.04, 1));
    const clear = foam.oneMinus();
    const soft = smoothstep(0, 0.045, depth).toVar();
    if (quality.refraction) {
      const q = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(bed, 1))).toVar(), to = q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5).toVar();
      // Near the edge of the screen the bent ray would leave the picture, so it straightens out there.
      const border = smoothstep(0, 0.12, to.x).mul(smoothstep(0, 0.12, to.x.oneMinus())).mul(smoothstep(0, 0.16, to.y.oneMinus())).mul(W.refraction);
      // Where the bent ray lands on a plant standing in front of the water, look straight through instead.
      const bent = viewportSharedTexture(mix(screenUV, to, border).clamp(0.002, 0.998)).toVar(), straight = viewportSharedTexture(screenUV).rgb;
      const below = mix(straight, bent.rgb, smoothstep(0.9, 1, bent.a)).mul(kept).mul(web.add(1).max(0.4));
      outLight.assign(below.add(body).mul(mirror.oneMinus()).add(seen.mul(mirror)).mul(clear));
    outLight.addAssign(mix(vec3(1, 0.97, 0.86).mul(atmosphere.daylight), colour(CONFIG.touch.seed), waves.amount).mul(stirred).mul(CONFIG.touch.ringGlow));
      outLight.addAssign(living.mul(mirror.oneMinus()));
      outMilk.assign(colour(W.milk).mul(milky).mul(mirror.oneMinus()).mul(clear));
      outAlpha.assign(soft);
    } else {
      // Plain see-through water. Opacity can only dim all colours alike, so it follows red, which
      // fades first, and the green and blue that should still arrive from the bed are added back.
      const hidden = mix(kept.r, kept.g, well).mul(mirror.oneMinus()).oneMinus().max(foam).clamp(0.02, 1).toVar();
      const bedLight = colour(W.bed).mul(kept.sub(kept.r)).mul(web.add(1).max(0.4)).mul(well.oneMinus()).toVar();
      outLight.assign(body.add(bedLight.mul(ambient)).add(living).mul(mirror.oneMinus()).add(seen.mul(mirror)).mul(clear).div(hidden).min(4));
      outMilk.assign(colour(W.milk).mul(milky).add(bedLight.mul(2.6)).mul(mirror.oneMinus()).mul(clear).div(hidden));
      outAlpha.assign(hidden.mul(soft));
    }
    return vec4(colour(W.foam).mul(foam).mul(0.8), 1);
  })();
  m.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.emissiveNode = outLight;
  m.opacityNode = outAlpha;
  // Sunlight scattered back by the minerals. It carries the shadows of trees and clouds onto the water.
  m.transmission = ({ lightColor }) => lightColor.mul(outMilk).mul(0.085);
  return m;
};

/**
 * The same surface from below. Straight above, one looks out through a round window into the world above, bent at its rim.
 * Around it the water mirrors the ground of the pool and the dark further down.
 */
export const createUndersideMaterial = ({ atmosphere, ripples, clock, rings, ringCount }: WaterShading, water: Underwater): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial({ side: BackSide, transparent: true, depthWrite: true });
  m.name = 'underside';
  m.fog = false;
  const vWater = varying(attribute('aWater', 'vec4')) as unknown as Vec4, vFlow = varying(attribute('aFlow', 'vec2')) as unknown as Vec2, night = nightGround();
  m.fragmentNode = Fn(() => {
    const p = positionWorld, at = p.xz, depth = vWater.x.max(0.05).toVar(), ray = p.sub(cameraPosition).toVar(), range = ray.length().toVar(), d = ray.div(range).toVar();
    const drift = vFlow.mul(clock).mul(0.12), broad = texture(ripples, at.div(3.4).sub(drift).add(vec2(clock.mul(0.019), clock.mul(0.012)))).toVar() as unknown as Vec4, fine = texture(ripples, vec2(at.y, at.x.negate()).div(1.27).add(vec2(clock.mul(-0.026), clock.mul(0.021)))).toVar() as unknown as Vec4;
    const slope = broad.xy.mul(2).sub(1).add(fine.yx.mul(2).sub(1).mul(0.45)).mul(CONFIG.deep.ripples).mul(vWater.w.mul(0.8).add(1)).toVar(), woken = float(0).toVar();
    for (let i = 0; i < ringCount; i++) {
      const ring = rings.element(int(i)) as unknown as Vec4, away = at.sub(ring.xy).toVar(), off = away.length().max(0.02).toVar(), age = clock.sub(ring.z).max(0).toVar(), front = off.sub(age.mul(0.85)).toVar();
      const steady = sin(off.mul(8.5).sub(clock.mul(8))).mul(exp(off.mul(-0.36))).mul(smoothstep(0.1, 0.8, off)), passing = sin(front.mul(15)).mul(hill(front.div(age.mul(0.16).add(0.2)))).mul(exp(age.mul(-0.75)));
      const wave = mix(passing, steady, step(ring.w, 0)).mul(ring.w.abs()).toVar();
      slope.addAssign(away.div(off).mul(wave).mul(W.rings * 1.5));
      woken.addAssign(wave.max(0).pow(2));
    }
    const n = vec3(slope.x, -1, slope.y).normalize().toVar(), facing = dot(d, n).negate().clamp(0.02, 1).toVar();
    // Beyond this angle nothing from above gets in any more.
    const within = float(1).sub(facing.mul(facing).oneMinus().mul(1.333 * 1.333)).toVar(), open = smoothstep(0, 0.2, within).toVar();
    const out = d.refract(n, float(1.333)).toVar();
    out.assign(mix(vec3(d.x, d.y.max(0.02), d.z), out, step(0.001, within)).normalize());
    const onScreen = (q: Vec3) => { const s = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(q, 1))).toVar(); return { to: s.xy.div(s.w.max(0.01)).mul(vec2(0.5, -0.5)).add(0.5).toVar(), front: step(0.05, s.w) }; };
    const framed = (to: Vec2) => smoothstep(0, 0.1, to.x).mul(smoothstep(0, 0.1, to.x.oneMinus())).mul(smoothstep(0, 0.1, to.y)).mul(smoothstep(0, 0.1, to.y.oneMinus()));
    const above = surroundings(atmosphere, out).toVar(), mirror = d.reflect(n).toVar(), down = mirror.y.negate().max(0.06).toVar();
    // What the mirror shows: the ground of the pool where it is near, and otherwise the colour of the water there.
    const way = depth.div(down).toVar(), foot = p.add(mirror.mul(way.min(9))).toVar(), light = water.sky as unknown as Vec3, dark = water.tint(foot).mul(water.glow).mul(water.haze(foot)).toVar(), below = dark.toVar();
    if (quality.refraction) {
      const o = onScreen(p.add(out.mul(14)));
      above.assign(mix(above, viewportSharedTexture(o.to.clamp(0.002, 0.998)).rgb, framed(o.to).mul(o.front)));
      const b = onScreen(foot);
      below.assign(mix(dark, mix(dark, viewportSharedTexture(b.to.clamp(0.002, 0.998)).rgb, water.left(way).mul(0.85)), framed(b.to).mul(b.front).mul(smoothstep(12, 5, way))));
    }
    const gloss = facing.oneMinus().max(0).pow(4).mul(0.9).add(0.03), lit = mix(below, above, open.mul(gloss.oneMinus())).toVar();
    // Ripples gather light into bright lines, foam scatters it.
    const lines = broad.b.min(fine.b).mul(2.2), foam = smoothstep(vWater.y.oneMinus(), vWater.y.oneMinus().add(0.4), fine.w.mul(0.8).add(broad.w.mul(0.4))).mul(step(0.01, vWater.y));
    lit.addAssign(water.sun.mul(lines.mul(lines).mul(0.045).mul(open.mul(0.8).add(0.2)).add(foam.mul(0.16)).add(woken.mul(0.12))));
    lit.addAssign(light.mul(foam.mul(0.35)));
    If(atmosphere.stars.greaterThan(0.01), () => { lit.addAssign(night(shadeOf(at, broad.b).mul(0.45)).mul(lines.mul(0.16).add(woken.mul(1.2)).add(foam.mul(0.2))).mul(atmosphere.stars).mul(CONFIG.night.water)); });
    lit.addAssign(lightRings.at(p).mul(lines.mul(0.8).add(0.12)));
    return vec4(lit, smoothstep(0, 0.05, vWater.x));
  })();
  return m;
};

/**
 * Falling sheets. Texture coordinates count the time since the lip rather than metres, so the water
 * speeds up and tears into threads by itself.
 */
export const createFallMaterial = ({ atmosphere, noise, clock, poured }: WaterShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  m.name = 'fall';
  const detail = qualityName !== 'light' && !flags.plainWater;
  const vFall = passed('vec4', 'vFall'), vMore = passed('vec3', 'vFallMore'); // across -1..1, seconds since the lip, layer, seconds in total | half width, layer, 1 for the spring aloft
  m.positionNode = Fn(() => {
    const fall = attribute('aFall', 'vec4') as unknown as Vec4, side = attribute('aSide', 'vec4') as unknown as Vec4;
    const t = fall.y, sway = sin(clock.mul(1.7).add(t.mul(5)).add(fall.z.mul(3))).mul(t.mul(t)).mul(0.022);
    vFall.assign(fall);
    vMore.assign(vec3(side.w, fall.z, side.z));
    normalLocal.assign(vec3(side.x, 0.25, side.y).normalize());
    return positionGeometry.add(vec3(side.y, 0, side.x.negate()).mul(sway));
  })();
  const outAlpha = property('float', 'fallAlpha'), outLight = property('vec3', 'fallLight');
  m.colorNode = Fn(() => {
    const across = vFall.x, t = vFall.y, layer = vFall.z, total = vFall.w, metres = across.mul(vMore.x);
    const flow = t.sub(dream.falls).add(layer.mul(3.7)).toVar();
    const coarse = texture(noise, vec2(metres.mul(0.42).add(layer.mul(0.31)), flow.mul(0.23))).g, thread = texture(noise, vec2(metres.mul(1.15).add(layer.mul(0.63)).add(coarse.mul(0.05)), flow.mul(0.31))).a;
    const strands = coarse.mul(0.45).add(thread.mul(0.55)).toVar(), torn = t.div(total).toVar();
    // A very long fall comes apart: it opens into veils, and the water arrives in soft gusts.
    const veil = smoothstep(2.3, 3.4, total).mul(smoothstep(0.12, 0.75, torn)).toVar(), gusts = texture(noise, vec2(metres.mul(0.13).add(0.37), flow.mul(0.12))).r;
    const need = mix(float(0.22), float(0.43), torn.pow(0.7)).add(across.abs().pow(3).mul(0.2)).add(veil.mul(0.07));
    const body = smoothstep(need, need.add(0.22), strands).toVar();
    if (detail) {
      // Existing fine noise forms smaller ribbons in the falling sheet.
      const close = smoothstep(5, 28, cameraPosition.sub(positionWorld).length()).oneMinus();
      body.mulAssign(thread.mul(0.28).add(0.86).sub(1).mul(close).add(1));
      body.assign(body.clamp(0, 1));
    }
    const edge = smoothstep(0.72, 1, across.abs()).oneMinus();
    // Clear water bends over the lip. It takes most of a second of falling to fill with air and turn white.
    const air = smoothstep(0.12, 0.85, t).toVar(), glass = body.mul(0.3).add(0.12).mul(smoothstep(0, 0.16, t));
    outAlpha.assign(mix(glass, body.mul(0.85).add(torn.mul(0.1).add(0.06)), air).mul(edge).mul(mix(1, smoothstep(0.34, 0.62, gusts).mul(0.55).add(0.2), veil)));
    // After dark, bright threads fall along with the water, in the colours of the places it passes.
    outLight.assign(nightHue(positionWorld.x, positionWorld.y, shadeOf(positionWorld.xz, thread)).mul(smoothstep(0.42, 0.72, strands)).mul(body).mul(torn.mul(0.6).add(0.4)).mul(atmosphere.stars).mul(CONFIG.night.fall));
    // Light from the spring aloft falls as fast as the water itself, with a long tail of sparks.
    If(vMore.z.greaterThan(0.5), () => {
      const p = poured as unknown as Vec4, late = clock.sub(p.x).sub(t).toVar(), front = late.lessThan(0).select(hill(late.div(0.12)), exp(late.mul(-0.85)));
      outLight.addAssign(p.yzw.mul(front).mul(body.mul(0.35).add(smoothstep(0.4, 0.7, strands))).mul(CONFIG.answers.spring.strength).mul(atmosphere.stars.mul(0.6).add(0.4)));
    });
    return vec4(mix(colour(W.fall.clear).mul(body.mul(0.6).add(0.4)), colour(W.fall.colour).mul(body.mul(0.45).add(0.45)), air), 1);
  })();
  m.opacityNode = outAlpha;
  m.emissiveNode = outLight;
  m.roughnessNode = float(0.35);
  m.transmission = ({ lightDirection, lightColor }) => {
    const glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(5);
    return lightColor.mul(colour(W.fall.colour)).mul(glare.mul(0.9).add(0.12)).mul(1 / Math.PI);
  };
  return m;
};

/** Drops thrown up where a fall lands. Each one flies the same short arc again and again. */
export const createDropMaterial = (): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, transparent: true, depthWrite: false });
  m.name = 'drops';
  const vFade = passed('float', 'vDropFade');
  m.positionNode = Fn(() => {
    const foot = attribute('iFoot', 'vec4') as unknown as Vec4, r = attribute('iRandom', 'vec4') as unknown as Vec4; // foot xyz, spread | four random numbers
    const life = r.x.mul(0.35).add(0.5).toVar(), t = dream.falls.div(life).add(r.y).fract().toVar(), turn = r.z.mul(6.283).add(dream.falls.div(life).add(r.y).floor().mul(2.4)).toVar();
    const out = vec2(turn.cos(), turn.sin()).mul(r.w.mul(0.55).add(0.15)).mul(foot.w).toVar(), up = r.x.mul(1.3).add(0.9).mul(foot.w.mul(0.5).add(0.6)).toVar();
    const seconds = t.mul(life).toVar(), centre = vec3(foot.x.add(out.x.mul(seconds.mul(2).add(0.25))), foot.y.add(up.mul(seconds)).sub(seconds.mul(seconds).mul(W.fall.gravity * 0.5)), foot.z.add(out.y.mul(seconds.mul(2).add(0.25)))).toVar();
    vFade.assign(smoothstep(0, 0.12, t).mul(smoothstep(0.7, 1, t).oneMinus()));
    const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, size = r.w.mul(0.012).add(0.009);
    normalLocal.assign(vec3(0, 1, 0));
    return centre.add(right.mul(positionGeometry.x.mul(size))).add(vec3(0, positionGeometry.y.mul(size).mul(1.7), 0));
  })();
  m.colorNode = vec4(colour(W.fall.colour), 1);
  m.opacityNode = smoothstep(0.15, 0.5, uv().sub(0.5).length()).oneMinus().mul(vFade).mul(0.75);
  m.roughnessNode = float(0.4);
  m.transmission = ({ lightDirection, lightColor }) => lightColor.mul(dot(positionViewDirection, lightDirection).negate().max(0).pow(4).mul(1.2).add(0.2)).mul(1 / Math.PI);
  return m;
};

/** Drops thrown up where a fish breaks the surface. `bursts`: place, and the moment it happened. */
export const createBurstMaterial = ({ clock }: WaterShading, bursts: UniformArrayNode<'vec4'>, throws: UniformArrayNode<'vec4'>): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, transparent: true, depthWrite: false });
  m.name = 'spray';
  const vFade = passed('float', 'vSprayFade');
  m.positionNode = Fn(() => {
    const r = attribute('iRandom', 'vec4') as unknown as Vec4, burst = (bursts.element(int(r.x)) as unknown as Vec4).toVar(), t = clock.sub(burst.w).toVar(), thrown = (throws.element(int(r.x)) as unknown as Vec4).toVar();
    const turn = r.y.mul(6.283), out = r.z.mul(0.75).add(0.2).mul(thrown.y), up = r.w.mul(1.5).add(0.8).mul(r.z.mul(-0.35).add(1.1)).mul(thrown.w).toVar();
    const y = up.mul(t).sub(t.mul(t).mul(W.fall.gravity * 0.5)).toVar(), centre = burst.xyz.add(vec3(turn.cos().mul(out).mul(t.add(0.08)), y, turn.sin().mul(out).mul(t.add(0.08)))).toVar();
    vFade.assign(step(thrown.x.negate(), y).mul(step(t, 1.2)));
    const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, size = r.y.mul(37).fract().mul(0.013).add(0.007).mul(vFade).mul(thrown.z);
    normalLocal.assign(vec3(0, 1, 0));
    return centre.add(right.mul(positionGeometry.x.mul(size))).add(vec3(0, positionGeometry.y.mul(size).mul(1.5), 0));
  })();
  m.colorNode = vec4(colour(W.fall.colour), 1);
  m.opacityNode = smoothstep(0.15, 0.5, uv().sub(0.5).length()).oneMinus().mul(vFade).mul(0.8);
  m.roughnessNode = float(0.4);
  m.transmission = ({ lightDirection, lightColor }) => lightColor.mul(dot(positionViewDirection, lightDirection).negate().max(0).pow(4).mul(1.2).add(0.25)).mul(1 / Math.PI);
  return m;
};
