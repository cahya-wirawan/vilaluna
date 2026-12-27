import { DoubleSide, Vector4, type UniformArrayNode } from 'three/webgpu';
import { cameraPosition, cos, cross, dFdx, dFdy, Discard, dot, float, floor, Fn, fract, hash, If, int, length, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, uint, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { DREAM_LINES, SKY } from '../world/skyShapes.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float, type Vec2, type Vec3, type Vec4 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { LAYERS } from './groundTextures.ts';
import { each, hill, sharedArray, sharedCount } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const R = CONFIG.skyRocks, C = R.colours, TAU = Math.PI * 2;
const list = (count: number) => { const values = Array.from({ length: count }, () => new Vector4()); return { values, node: sharedArray(values as never[], 'vec4' as never) as unknown as UniformArrayNode<'vec4'> }; };

/** What is going on up there. */
export const createSkyState = () => ({
  /** For each of the eight: how far it is awake, for how many seconds, where it is in its slow round, and how hard its air blows. */
  rocks: list(8),
  /** How far each string swings. */
  strings: list(R.harp.strings),
  /** How far each cup is tipped, and how full it is. The last one is the hollow in the moss. */
  cups: list(R.cups.count + 1),
  /** Rings on the pool: where they began, and for how many seconds. */
  rings: list(3),
  /** Lines between the stars that make up a picture. */
  dream: list(DREAM_LINES),
  lines: sharedCount(),
});
export type SkyState = ReturnType<typeof createSkyState>;

/** Everything on the floating rocks that is not a plant or an animal. */
export const createSkyMaterial = ({ atmosphere, waves, wind, noise, maps }: AnimalShading, { rocks, strings, cups, rings, dream, lines }: SkyState): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.name = 'sky rocks';
  const vNormal = passed('vec3', 'vSkyNormal'), vPart = passed('vec4', 'vSkyPart'), vMore = passed('vec4', 'vSkyMore'), vRest = passed('vec3', 'vSkyRest'), vState = passed('vec4', 'vSkyState'), vOwn = passed('float', 'vSkyOwn');
  const entry = (from: { node: UniformArrayNode<'vec4'> }, at: Float) => from.node.element(int(at.add(0.5))) as unknown as Vec4;
  m.positionNode = Fn(() => {
    const part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), base = attr('aBase', 'vec4').toVar(), n = attr('normal', 'vec3').toVar(), kind = part.x, chance = more.x, p = positionGeometry.toVar(), is = (k: number) => only(kind, k).greaterThan(0.5);
    const state = entry(rocks, more.w).toVar(), awake = smoothstep(0, 1, state.x).toVar(), own = float(0).toVar(), eye = cameraPosition.sub(positionWorld).toVar(), away = eye.length().toVar();
    /** Turns a ribbon along `way` towards whoever looks. */
    const ribbon = (way: Vec3, wide: Float) => { const side = cross(way, eye.div(away)).normalize().toVar(); p.addAssign(side.mul(part.z).mul(wide)); n.assign(cross(side, way).normalize()); };
    If(is(SKY.string), () => {
      const swing = entry(strings, more.y).x.toVar(), belly = sin(part.y.mul(Math.PI)).toVar(), way = n.toVar();
      own.assign(swing);
      p.z.addAssign(belly.mul(swing).mul(0.03).mul(sin(time.mul(float(41).sub(more.y.mul(1.7))))));
      p.z.addAssign(sin(time.mul(1.1).add(more.y.mul(0.5))).mul(wind.gust(positionWorld.xz)).mul(belly).mul(0.012));
      // Never thinner than a pixel, so that they don't flicker from further away.
      ribbon(way as unknown as Vec3, away.mul(0.0006).max(0.0042).add(belly.mul(swing).mul(0.011)) as unknown as Float);
    });
    If(is(SKY.wing), () => {
      // Asleep they hang below their twig with folded wings, like leaves. Awake they circle around the tree.
      const out = more.y, on = more.z, side = part.z, id = chance.mul(61).toVar(), up = smoothstep(chance.mul(0.76), chance.mul(0.76).add(0.24), state.x).toVar();
      own.assign(up);
      const rest = sin(time.mul(0.7).add(id)).mul(0.05).add(1.38), beat = sin(time.mul(chance.mul(2).add(8)).add(id).sub(on.mul(6))).mul(0.62).add(0.28), flap = mix(rest, beat, up).toVar();
      const round = time.mul(chance.mul(0.16).add(0.34)).add(id).toVar(), wide = sin(id.mul(3)).mul(0.55).add(1.45).toVar(), high = sin(id.mul(5)).mul(R.moths.high * 0.5).add(R.moths.high * 0.5 + 1.35).add(sin(time.mul(0.9).add(id)).mul(0.22));
      const path = vec3(cos(round).mul(wide), high, sin(round).mul(wide)), centre = mix(base.xyz, path, up).toVar();
      // The way round, seen from above: they look where they fly.
      const yaw = mix(base.w.add(sin(time.mul(0.9).add(id)).mul(0.08)), round.negate(), up).toVar(), c = cos(yaw).toVar(), s = sin(yaw).toVar(), hang = up.oneMinus().mul(Math.PI * 0.94).toVar(), ch = cos(hang).toVar(), sh = sin(hang).toVar();
      const x = out.mul(cos(flap)).mul(side).add(out.mul(side.abs().oneMinus())).toVar(), y0 = out.mul(sin(flap)).mul(side.abs()).toVar(), y = y0.mul(ch).sub(on.mul(sh)).sub(up.oneMinus().mul(0.012)).toVar(), z = y0.mul(sh).add(on.mul(ch)).toVar(), nx = sin(flap).mul(side).negate().toVar(), ny = cos(flap).mul(ch).toVar(), nz = cos(flap).mul(sh).toVar();
      p.assign(centre.add(vec3(x.mul(c).add(z.mul(s)), y, z.mul(c).sub(x.mul(s)))));
      n.assign(vec3(nx.mul(c).add(nz.mul(s)), ny, nz.mul(c).sub(nx.mul(s))).normalize());
    });
    const isBowl = only(kind, SKY.cup).add(only(kind, SKY.dew)).toVar(), isBead = only(kind, SKY.lamp).mul(step(1.5, more.y)).toVar();
    If(isBowl.add(isBead).greaterThan(0.5), () => {
      // A cup tips around the joint that holds it.
      const cup = entry(cups, mix(more.y, more.z, isBead) as unknown as Float).toVar(), aim = mix(more.z, base.w, isBead).toVar(), a = cup.x.mul(R.cups.tips).toVar(), axis = vec3(sin(aim), 0, cos(aim).negate()).toVar(), c = cos(a).toVar(), s = sin(a).toVar();
      const turned = (v: Vec3) => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v)).mul(c.oneMinus()));
      own.assign(cup.y);
      const isDew = only(kind, SKY.dew);
      p.y.subAssign(isDew.mul(cup.y.oneMinus()).mul(0.085));
      p.assign(base.xyz.add(turned(p.sub(base.xyz) as unknown as Vec3)));
      n.assign(turned(n as unknown as Vec3));
      // Hardly any dew left: its surface closes up.
      p.assign(mix(p, base.xyz, isDew.mul(smoothstep(0.12, 0.02, cup.y))));
    });
    If(is(SKY.stream), () => {
      const cup = entry(cups, more.y).toVar(), flow = smoothstep(0.35, 0.85, cup.x).mul(smoothstep(0, 0.35, cup.y)).toVar();
      own.assign(flow);
      ribbon(n.normalize() as unknown as Vec3, flow.mul(mix(more.z.mul(0.24), float(0.012), part.y)) as unknown as Float);
    });
    If(is(SKY.speck), () => {
      // Dust that climbs with the air. The breath of the ground carries it higher than that of the lilies.
      const vent = step(6.5, more.w), t = fract(time.mul(chance.mul(0.05).add(mix(float(0.05), float(0.13), vent))).add(chance.mul(7.3))).toVar(), id = chance.mul(91), wide = t.mul(mix(float(0.5), float(1.1), vent));
      own.assign(mix(atmosphere.stars.mul(0.7).add(0.3), state.w, vent).mul(sin(t.mul(Math.PI)).max(0)));
      p.assign(base.xyz.add(p.sub(base.xyz).mul(own).mul(away.mul(0.05).max(1))));
      p.addAssign(vec3(sin(id.add(t.mul(5))).mul(wide), t.mul(more.y), cos(id.add(t.mul(4))).mul(wide)));
    });
    // The mound rises with its breath, and the mouth opens.
    const breath = step(6.5, more.w).mul(state.w).toVar(), soft = only(kind, SKY.mouth).add(only(kind, SKY.moss)).mul(more.z).toVar();
    p.y.addAssign(breath.mul(soft).mul(0.05));
    p.xz.mulAssign(breath.mul(only(kind, SKY.mouth)).mul(smoothstep(0.5, 0.2, length(p.xz))).mul(0.16).add(1));
    const isLeaf = only(kind, SKY.leaf), thin = only(kind, SKY.blade).add(only(kind, SKY.straw).mul(0.3)).add(only(kind, SKY.down)).mul(0.6).add(isLeaf.mul(2.2));
    p.xz.addAssign(wind.direction.mul(wind.gust(positionWorld.xz).mul(0.03).add(sin(time.mul(1.7).add(chance.mul(23)).add(positionGeometry.x.mul(3))).mul(0.006))).mul(part.y).mul(thin));
    p.xz.addAssign(p.xz.div(length(p.xz).max(0.1)).mul(breath).mul(only(kind, SKY.blade)).mul(part.y).mul(0.035));
    vNormal.assign(n); vPart.assign(part); vMore.assign(more); vRest.assign(positionGeometry); vState.assign(vec4(awake, state.yzw)); vOwn.assign(own);
    normalLocal.assign(n);
    return p;
  })();

  const outFilm = property('vec3', 'skyFilm'), outGlow = property('vec3', 'skyGlow'), outRough = property('float', 'skyRough'), outNormal = property('vec3', 'skyNormal');
  /** Stars in a grid that lies some way below the water. */
  const stars = (q: Vec2, cells: number, size: number, share: number): Vec3 => {
    const at = q.mul(cells).toVar(), cell = floor(at).toVar(), seed = uint(cell.x.add(512)).mul(uint(1024)).add(uint(cell.y.add(512))).toVar(), a = hash(seed), b = hash(seed.add(uint(1500000))), c = hash(seed.add(uint(3000000))).toVar(), d = hash(seed.add(uint(4500000))).toVar();
    const off = length(at.sub(cell).sub(vec2(a, b).mul(0.6).add(0.2))), big = d.pow(4).mul(1.3).add(0.6).mul(size);
    return mix(vec3(1, 0.82, 0.62), vec3(0.66, 0.84, 1), c).mul(smoothstep(big, big.mul(0.2), off)).mul(step(c, share)).mul(sin(time.mul(d.mul(1.1).add(0.5)).add(a.mul(40))).mul(0.2).add(0.8)).mul(d.mul(0.9).add(0.35)) as unknown as Vec3;
  };
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, chance = vMore.x, who = vMore.w, awake = vState.x, age = vState.y, puff = vState.w, is = (k: number) => only(kind, k).greaterThan(0.5);
    const at = positionWorld.xz.toVar(), rough = texture(noise, at.mul(4.3).add(positionWorld.y.mul(2.1))).toVar(), grain = texture(noise, at.mul(1.3).add(positionWorld.y)).toVar(), night = atmosphere.stars.toVar(), slow = sin(time.mul(0.6).add(chance.mul(29))).mul(0.2).add(0.8).toVar();
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), n = vNormal.normalize().toVar(), edge = dot(n, seen).abs().oneMinus().toVar();
    const green = colour(C.moss), deep = colour(C.deep), mint = colour(C.mint), gold = colour(C.gold), rose = colour(C.rose), blue = colour(C.blue), ember = colour(C.ember);
    const base = vec3(0).toVar(), film = vec3(0).toVar(), glow = vec3(0).toVar(), dull = float(0.86).toVar(), day = atmosphere.brightness.toVar();
    outNormal.assign(n);
    // The scan of the moss, as on the rock around. Sampling inside a branch needs its own gradients.
    const metres = CONFIG.ground.scale.moss, uv = at.div(metres).toVar(), dx = dFdx(at).div(metres).toVar(), dy = dFdy(at).div(metres).toVar(), scan = (map: typeof maps.surface) => texture(map, uv).depth(int(LAYERS.indexOf('moss'))).grad(dx, dy) as unknown as Vec4;
    const moss = mix(deep, green, smoothstep(0.2, 0.75, rough.g.mul(0.45).add(grain.r.mul(0.35)).add(texture(noise, at.mul(13)).b.mul(0.2)))).toVar();
    If(is(SKY.moss), () => {
      // Rough like the moss of the rock around it. Its edge is sunk into that.
      const low = texture(noise, at.mul(2.3).add(positionWorld.y.mul(1.7))), photo = scan(maps.albedoHeight).toVar(), relief = scan(maps.surface).toVar();
      outNormal.assign(n.add(vec3(low.r.sub(0.5).mul(0.6).add(relief.x.mul(2).sub(1)), 0, low.g.sub(0.5).mul(0.6).add(relief.y.mul(2).sub(1)))).normalize());
      base.assign(mix(moss, colour(CONFIG.ground.mossFresh), 0.35).mul(dot(photo.rgb, vec3(0.2126, 0.7152, 0.0722))).mul(R.mossBright).mul(relief.w.mul(0.5).add(0.5)));
      dull.assign(relief.z.mul(0.3).add(0.66));
      const vein = hill(texture(noise, vRest.xz.mul(0.6)).g.sub(0.5).div(0.03)).mul(smoothstep(0.98, 0.3, along)), vent = step(6.5, who);
      glow.assign(mix(mint, ember, vent).mul(vein).mul(night.mul(0.05).add(awake.mul(night.mul(0.2).add(0.04))).add(vent.mul(puff).mul(night.mul(0.3).add(0.05)))));
    });
    If(is(SKY.bark), () => {
      const ridge = sin(across.mul(TAU * 4).add(vMore.y.mul(5)).add(grain.r.mul(4))).mul(0.5).add(0.5).toVar(), wood = mix(colour(C.wood).mul(0.62), colour(C.wood).mul(1.25), ridge.mul(0.55).add(rough.b.mul(0.45))).toVar(), over = smoothstep(0.1, 0.75, n.y.add(rough.r.sub(0.5).mul(1.1))).toVar();
      base.assign(mix(wood, moss.mul(1.05), over.mul(0.85)));
      // Light runs through its bark while it is awake.
      const run = hill(fract(vMore.y.mul(0.42).sub(age.mul(0.33))).sub(0.5).div(0.16)).mul(awake), crack = hill(ridge.div(0.24));
      glow.assign(mint.mul(crack).mul(run.mul(night.mul(0.5).add(0.12)).add(night.mul(0.05))).mul(over.mul(0.5).oneMinus()));
    });
    If(is(SKY.string), () => {
      const swing = vOwn, core = smoothstep(1, 0.15, across.abs()), hue = mix(colour(C.string), mix(mint, gold, chance), 0.45).toVar(), run = hill(fract(along.sub(time.mul(0.12)).add(chance.mul(2.3))).sub(0.5).div(0.12));
      base.assign(hue.mul(0.75)); film.assign(hue.mul(0.5));
      glow.assign(hue.mul(core.mul(0.7).add(0.3)).mul(night.mul(0.32).add(0.05).add(run.mul(night.mul(0.35).add(0.05))).add(swing.mul(night.mul(0.9).add(0.55)))));
      dull.assign(0.25);
    });
    If(is(SKY.blade), () => { const c = mix(deep, green.mul(1.25), along.mul(0.7).add(chance.mul(0.35))).mul(rough.b.mul(0.4).add(0.75)).toVar(); base.assign(c); film.assign(c.mul(vec3(1.4, 1.3, 0.6)).mul(along.mul(0.5).add(0.1))); glow.assign(mint.mul(c).mul(along).mul(night.mul(0.05).add(awake.mul(night.mul(0.25))))); });
    If(is(SKY.leaf), () => {
      const rib = hill(across.div(0.12)), veins = sin(along.mul(30).sub(across.abs().mul(8))).mul(0.1).add(0.9), c = mix(deep.mul(1.25), colour(C.leaf).mul(1.15), chance.mul(0.75).add(0.2)).mul(veins).mul(rib.mul(0.4).add(0.95)).toVar();
      base.assign(c); film.assign(c.mul(vec3(1.3, 1.25, 0.6)));
      glow.assign(mint.mul(rib.mul(0.3).add(hill(across.abs().sub(1).div(0.1)).mul(0.25))).mul(night.mul(0.22).add(awake.mul(night.mul(0.4)))).mul(slow));
      dull.assign(0.55);
    });
    If(is(SKY.straw), () => { const c = mix(colour(C.straw).mul(0.55), colour(C.straw), chance.mul(1.3)).mul(rough.g.mul(0.5).add(0.7)).mul(mix(vec3(1), vec3(0.7, 0.95, 0.6), smoothstep(0.5, 0.8, grain.g))); base.assign(c); film.assign(c.mul(0.6)); glow.assign(gold.mul(awake).mul(night.mul(0.12).add(0.02)).mul(along)); });
    If(is(SKY.down), () => { const c = mix(mix(colour(C.down), green, 0.5), mix(colour(C.down), green, 0.1), along).mul(chance.mul(0.3).add(0.5)); base.assign(c); film.assign(c.mul(0.4)); glow.assign(gold.mul(along).mul(night.mul(0.08).add(awake.mul(night.mul(0.2).add(0.05)))).mul(slow)); });
    If(is(SKY.lamp), () => {
      // 0: buds. 1: knots of the strings. 2: beads of dew.
      const knot = step(0.5, vMore.y).mul(step(vMore.y, 1.5)), bead = step(1.5, vMore.y), hue = mix(mix(mix(gold, mint, step(0.36, chance)), rose, step(0.74, chance)), mix(mint, blue, bead), knot.add(bead)).toVar();
      base.assign(hue.mul(0.5)); film.assign(hue.mul(0.5));
      glow.assign(hue.mul(night.mul(1.05).mul(slow).add(0.07).add(awake.mul(night.mul(0.4).add(0.16)))).mul(edge.mul(0.45).add(0.65)));
      dull.assign(0.3);
    });
    If(is(SKY.speck), () => { const hue = mix(mix(gold, rose, step(0.5, chance)), mix(ember, gold, chance), step(6.5, who)); base.assign(hue.mul(0.5)); glow.assign(hue.mul(night.mul(0.5).add(0.42)).mul(slow)); });
    If(is(SKY.wing), () => {
      // Folded, a leaf. Open, a flame.
      const body = step(across.abs(), 0.5).toVar(), up = vOwn, rib = sin(along.mul(26)).mul(0.08).add(0.92).mul(hill(along.sub(0.74).div(0.07)).mul(0.4).oneMinus()), leaf = mix(colour(C.leaf), colour(C.pale), chance.mul(0.75).add(along.mul(0.2))).toVar(), hue = mix(mix(gold, ember, smoothstep(0.35, 0.5, chance)), rose, smoothstep(0.74, 0.84, chance)).toVar();
      base.assign(mix(mix(leaf, mix(hue, vec3(1), smoothstep(0.8, 1, along).mul(0.3)), up.mul(0.8)).mul(rib).mul(0.85), vec3(0.09, 0.075, 0.05), body));
      film.assign(mix(leaf.mul(vec3(1.1, 1.1, 0.45)), hue, up).mul(body.oneMinus()).mul(0.6));
      glow.assign(mix(mix(leaf, gold, 0.5), hue, up).mul(mix(along.mul(0.75).add(0.25), float(1.1), body)).mul(night.mul(mix(float(0.09), float(0.75), up)).add(up.mul(0.12))).mul(slow));
      dull.assign(0.5);
    });
    If(is(SKY.cup), () => {
      const lip = smoothstep(0.72, 0.98, along).toVar(), veins = sin(across.mul(TAU * 11)).mul(0.5).add(0.5), inside = step(0, dot(n, seen)).toVar(), c = mix(colour(C.cup).mul(0.55), colour(C.cup).mul(1.05), along).mul(veins.mul(0.22).add(0.85)).toVar();
      base.assign(mix(mix(c, colour(C.pale), inside.mul(0.35)), colour(C.rim), lip.mul(0.7)));
      film.assign(mix(c.mul(vec3(1.2, 1.2, 0.6)), colour(C.rim), lip).mul(0.45));
      glow.assign(mix(blue, colour(C.rim), lip).mul(night.mul(0.13).mul(slow).add(awake.mul(night.mul(0.3).add(0.06)))).mul(lip.mul(0.9).add(veins.mul(0.25)).add(0.15)));
      dull.assign(0.42);
    });
    If(is(SKY.stream), () => {
      const streak = texture(noise, vec2(across.mul(0.23).add(chance), along.mul(0.35).sub(time.mul(1.5)))).r.toVar();
      Discard(streak.add(across.abs().mul(0.35)).greaterThan(0.76));
      base.assign(mix(blue, vec3(1), 0.6).mul(0.8)); film.assign(vec3(0.6, 0.8, 0.9));
      glow.assign(mix(blue, vec3(0.8, 1, 1), streak).mul(night.mul(0.6).add(day.mul(0.18)).add(0.05)));
      dull.assign(0.12);
    });
    If(is(SKY.dew), () => {
      const flat = seen.y.negate().clamp(0, 1).oneMinus(), swell = texture(noise, at.mul(1.4).add(time.mul(0.02))).toVar();
      outNormal.assign(n.add(vec3(swell.r.sub(0.5).mul(0.12), 0, swell.g.sub(0.5).mul(0.12))).normalize());
      base.assign(blue.mul(0.1)); dull.assign(0.06);
      glow.assign(atmosphere.middle.mul(day).mul(flat.pow(2).mul(0.7).add(0.16)).add(mix(blue, mint, 0.4).mul(night.mul(0.22).mul(slow).add(smoothstep(0.75, 1, along).mul(0.12).mul(night.add(0.2))))));
    });
    If(is(SKY.mouth), () => {
      // Pale lips outside, and the deeper it goes the warmer it is.
      const inside = smoothstep(0.42, 1, along).toVar(), fold = sin(across.mul(TAU * 8)).mul(0.5).add(0.5), skin = mix(moss, mix(colour(C.pale), ember, 0.3), smoothstep(0.1, 0.36, along)).toVar();
      base.assign(mix(skin.mul(fold.mul(0.25).add(0.8)), vec3(0.09, 0.035, 0.02), inside));
      film.assign(ember.mul(smoothstep(0.1, 0.4, along)).mul(0.4));
      glow.assign(mix(ember, vec3(1, 0.7, 0.35), inside.mul(puff)).mul(inside.mul(0.9).add(smoothstep(0.2, 0.42, along).mul(0.16))).mul(puff.mul(0.85).add(0.15)).mul(night.mul(0.55).add(day.mul(0.35)).add(0.14)));
      dull.assign(0.55);
    });
    If(is(SKY.water), () => {
      // Rings bend the surface, and with it everything that lies below.
      const p = vRest.xz.toVar(), lean = vec2(0).toVar(), crest = float(0).toVar();
      each(int(3), (i) => {
        const ring = rings.node.element(i) as unknown as Vec4, off = p.sub(ring.xy).toVar(), d = length(off).max(0.02).toVar(), front = d.sub(ring.z.mul(R.pool.water * 2 / R.pool.ring)).toVar(), w = hill(front.div(0.13)).mul(ring.z.mul(-0.75).exp()).mul(step(ring.z, 12)).toVar();
        lean.addAssign(off.div(d).mul(cos(front.mul(34))).mul(w));
        crest.addAssign(w.mul(sin(front.mul(34)).max(0)));
      });
      const swell = texture(noise, at.mul(0.35).add(vec2(time.mul(0.008), time.mul(0.006)))).toVar();
      lean.addAssign(vec2(swell.r.sub(0.5), swell.g.sub(0.5)).mul(0.1));
      outNormal.assign(vec3(lean.x.mul(0.3).negate(), 1, lean.y.mul(0.3).negate()).normalize());
      // The deeper something lies, the more it moves against the shore as somebody walks along.
      const slope = seen.xz.div(seen.y.negate().max(0.3)).toVar(), below = (depth: number) => p.add(slope.mul(depth)).add(lean.mul(depth * 0.35 + 0.03)) as unknown as Vec2;
      const q = below(1.5), cloud = texture(noise, q.mul(0.13)).toVar(), wisps = texture(noise, q.mul(0.4).add(0.3)).toVar(), milky = smoothstep(0.42, 0.72, cloud.r.mul(0.6).add(wisps.g.mul(0.4))).toVar();
      const sky = mix(colour(C.water).mul(0.6), mix(blue, colour(C.violet), smoothstep(0.35, 0.65, cloud.g)).mul(0.2), milky).toVar();
      sky.addAssign(stars(below(0.45), 6.5, 0.085, 0.42).mul(1.5));
      sky.addAssign(stars(below(0.95), 11, 0.1, 0.5));
      sky.addAssign(stars(below(1.7), 17, 0.13, 0.5).mul(milky.mul(0.9).add(0.25)));
      // Somebody has touched the water: some of the stars are joined by lines, one after the other.
      If(awake.greaterThan(0.01), () => {
        const f = below(0.3).div(0.78).toVar(), sum = float(0).toVar(), k = float(0).toVar();
        each(lines, (i) => {
          const line = dream.node.element(i) as unknown as Vec4, a = line.xy, b = line.zw, ab = b.sub(a), t = dot(f.sub(a), ab).div(dot(ab, ab).max(1e-4)).clamp(0, 1).toVar(), d = length(f.sub(a).sub(ab.mul(t))), on = smoothstep(k.mul(0.2), k.mul(0.2).add(0.7), age).toVar();
          sum.addAssign(smoothstep(0.022, 0.004, d).mul(0.32).mul(step(t, on)).add(hill(length(f.sub(a)).div(0.03)).mul(1.5)).add(hill(length(f.sub(b)).div(0.03)).mul(1.5).mul(smoothstep(0.8, 1, on))).mul(on));
          k.addAssign(1);
        });
        sky.mulAssign(awake.mul(0.45).oneMinus());
        sky.addAssign(mix(vec3(0.75, 0.9, 1), gold, 0.25).mul(sum.min(1.8)).mul(awake));
      });
      base.assign(vec3(0.004, 0.008, 0.014)); dull.assign(0.06);
      const flat = seen.y.negate().clamp(0, 1).oneMinus(), mirror = atmosphere.middle.mul(day).mul(flat.pow(5).mul(0.8).add(0.03)), rim = smoothstep(0.9, 1, along);
      glow.assign(sky.mul(night.oneMinus().mul(day).mul(0.8).add(0.62)).mul(flat.pow(5).oneMinus()).add(mirror).add(mix(blue, mint, 0.5).mul(rim.mul(0.12).add(crest.mul(0.22))).mul(night.mul(0.8).add(0.35))));
    });

    outFilm.assign(film);
    outGlow.assign(glow.add(base.mul(waves.around(at)).mul(CONFIG.waves.ground).mul(0.7)));
    outRough.assign(mix(dull, dull.mul(0.62), wetness).clamp(0.04, 1));
    return vec4(base.mul(shade), 1);
  })();
  const kindOf = vPart.x, solid = [SKY.moss, SKY.bark, SKY.water, SKY.dew, SKY.mouth, SKY.lamp].reduce((sum, k) => sum.add(only(kindOf, k)), float(0) as Float);
  m.normalNode = towardsEye(outNormal as unknown as Vec3, solid.oneMinus() as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = vPart.w;
  m.emissiveNode = outGlow;
  m.transmission = lightThrough(outFilm, 0.9, 0.7, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
