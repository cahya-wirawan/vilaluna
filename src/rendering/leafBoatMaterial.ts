// The wandering leaf, its blossom, and the ripple lilies: one material for all of them.
import { DoubleSide, Vector2, Vector4 } from 'three/webgpu';
import { cameraPosition, cos, dot, exp, float, Fn, If, int, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { BLOOM, BOAT, FIRST_LILY_KIND } from '../world/leafBoatShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float, type Vec3, type Vec4 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { season } from './season.ts';
import { hill, sharedArray } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const B = CONFIG.boat, L = B.look, F = B.lilies, WATER = CONFIG.world.fen.water;

/**
 * `pose`: where the leaf is, how far it lies above its place, and which way it points. `mood`: how far its light is up, how much of
 * that is a voice, how far its blossom is open, and seconds since the last step on it. `known`: one number for each petal.
 */
export const createBoatState = (lilies: number) => {
  const parts = Array.from({ length: lilies }, () => new Vector4(0, 0, F.asleep, 0)), known = Array.from({ length: Math.ceil(BLOOM.petals / 4) }, () => new Vector4());
  return { pose: uniform(new Vector4()), tip: uniform(new Vector2(0, 0)), mood: uniform(new Vector4(0, 0, 0, 1e3)), known, petals: sharedArray(known as never[], 'vec4' as never) as never, parts, lilies: sharedArray(parts as never[], 'vec4' as never) as never };
};
export type BoatState = ReturnType<typeof createBoatState>;

export const createBoatMaterial = ({ atmosphere, waves, noise }: AnimalShading, { pose, tip, mood, petals, lilies }: BoatState): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'leaf boat';
  const vNormal = passed('vec3', 'vBoatNormal'), vPart = passed('vec4', 'vBoatPart'), vMore = passed('vec4', 'vBoatMore'), vHue = passed('vec3', 'vBoatHue');
  const hues = F.hues.map((h) => colour(h)), row = (list: unknown, i: Float): Vec4 => (list as { element(i: unknown): Vec4 }).element(int(i.add(0.5)));
  m.positionNode = Fn(() => {
    const part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), base = attr('aBase', 'vec4').toVar(), kind = part.x, n = attr('normal', 'vec3').toVar(), p = positionGeometry.toVar(), lit = float(0).toVar(), open = float(0).toVar(), hue = vec3(1).toVar();
    const lily = kind.greaterThan(FIRST_LILY_KIND - 0.5), state = vec4(0).toVar();
    If(lily, () => { state.assign(row(lilies, base.w)); open.assign(state.z); lit.assign(state.w); })
      .Else(() => { const four = row(petals, base.w.div(4).floor() as unknown as Float), c = base.w.mod(4); lit.assign(c.lessThan(0.5).select(four.x, c.lessThan(1.5).select(four.y, c.lessThan(2.5).select(four.z, four.w)))); open.assign(mood.z); });
    // The colour of a group of lilies is also that of its petal in the blossom.
    const group = lily.select(base.y, base.w).toVar();
    hue.assign(hues[0] as unknown as Vec3);
    for (let i = 1; i < hues.length; i++) hue.assign(mix(hue, hues[i] as unknown as Vec3, step(i - 0.5, group)));
    If(kind.greaterThan(BOAT.petal - 0.5).and(kind.lessThan(BOAT.petal + 0.5)).or(kind.greaterThan(BOAT.bloom - 0.5).and(kind.lessThan(BOAT.bloom + 0.5))), () => {
      // A petal stands almost upright while it sleeps and leans in at its end. As it opens, it leans out, and its end bends back.
      const t = part.y, s = part.z, late = smoothstep(part.w.mul(0.35), part.w.mul(0.35).add(0.65), open).toVar(), breath = sin(time.mul(0.55).add(part.w.mul(20)).add(base.w.mul(2))).mul(0.03).mul(late);
      const from = mix(float(0.62), float(1.02).sub(part.w.mul(0.42)), late).add(breath).toVar(), bend = mix(float(-1.12), float(0.62), late).toVar(), length = more.y;
      const a1 = from.add(bend.mul(t).mul(0.5)).toVar(), a2 = from.add(bend.mul(t)).toVar();
      const out = sin(from).add(sin(a1).mul(4)).add(sin(a2)).mul(length.mul(t).div(6)).add(more.w), up = cos(from).add(cos(a1).mul(4)).add(cos(a2)).mul(length.mul(t).div(6));
      const wide = more.z.mul(sin(t.mul(0.86).add(0.1).pow(0.72).mul(3.1416)).max(0).pow(0.8)).toVar(), cup = s.mul(s).mul(wide).mul(mix(float(0.75), float(0.32), late)), way = vec2(cos(more.x), sin(more.x)).toVar(), side = vec2(way.y.negate(), way.x);
      p.assign(vec3(way.x.mul(out.sub(cup.mul(cos(a2)))).add(side.x.mul(s).mul(wide)), up.add(cup.mul(sin(a2)).mul(0.7)), way.y.mul(out.sub(cup.mul(cos(a2)))).add(side.y.mul(s).mul(wide))));
      const face = vec2(cos(a2).negate(), sin(a2));
      n.assign(vec3(way.x.mul(face.x).sub(side.x.mul(s).mul(0.5)), face.y, way.y.mul(face.x).sub(side.y.mul(s).mul(0.5))).normalize());
    });
    If(kind.greaterThan(BOAT.core - 0.5).and(kind.lessThan(BOAT.core + 0.5)), () => { p.mulAssign(vec3(1, 1, 1).mul(smoothstep(0.1, 0.6, open).mul(0.6).add(0.4))); });
    If(kind.greaterThan(BOAT.bloom - 0.5).and(kind.lessThan(BOAT.heart + 0.5)), () => {
      // The blossom hangs from its tendril and looks back at whoever sits on the leaf. It swings a little.
      const [ax, ay, az] = BLOOM.axis, l = Math.hypot(ax, ay, az), y = vec3(ax / l, ay / l, az / l), f = Math.hypot(az, ax), x = vec3(az / f, 0, -ax / f), z = vec3((ay * ax) / (l * f), -(ax * ax + az * az) / (l * f), (ay * az) / (l * f));
      const turn = (v: Vec3) => x.mul(v.x).add(y.mul(v.y)).add(z.mul(v.z)) as unknown as Vec3;
      p.assign(turn(p as unknown as Vec3).add(vec3(...BLOOM.at)));
      n.assign(turn(n as unknown as Vec3));
    });
    If(lily.not(), () => {
      // What the leaf carries sways as it goes.
      const high = p.y.sub(0.5).max(0).mul(smoothstep(-1, -1.6, p.z)).toVar();
      p.x.addAssign(sin(time.mul(0.9)).mul(0.05).mul(high)); p.z.addAssign(cos(time.mul(0.7)).mul(0.035).mul(high));
      // Its rim gives a little with every wave.
      p.y.addAssign(sin(time.mul(1.1).add(p.z.mul(2.1)).add(p.x)).mul(0.006).mul(smoothstep(0.5, 1, p.x.abs())));
      const c = cos(tip.x), s = sin(tip.x), y = p.y.mul(c).sub(p.z.mul(s)), z = p.y.mul(s).add(p.z.mul(c)), c2 = cos(pose.w), s2 = sin(pose.w);
      const ny = n.y.mul(c).sub(n.z.mul(s)), nz = n.y.mul(s).add(n.z.mul(c));
      p.assign(vec3(p.x.mul(c2).add(z.mul(s2)).add(pose.x), y.add(pose.y), z.mul(c2).sub(p.x.mul(s2)).add(pose.z)));
      n.assign(vec3(n.x.mul(c2).add(nz.mul(s2)), ny, nz.mul(c2).sub(n.x.mul(s2))));
    }).Else(() => {
      p.addAssign(vec3(base.x.add(state.x), float(WATER).add(sin(time.mul(0.8).add(base.x.mul(1.3)).add(base.z)).mul(0.006)), base.z.add(state.y)));
    });
    vNormal.assign(n); vPart.assign(part); vMore.assign(vec4(open, lit, base.w, positionGeometry.z)); vHue.assign(hue);
    normalLocal.assign(n);
    return p;
  })();

  const outFilm = property('vec3', 'boatFilm'), outGlow = property('vec3', 'boatGlow'), outRough = property('float', 'boatRough'), outNormal = property('vec3', 'boatNormalOut');
  m.colorNode = Fn(() => {
    const kind = vPart.x, t = vPart.y.toVar(), s = vPart.z.clamp(-1, 1).toVar(), chance = vPart.w, is = (k: number) => only(kind, k).greaterThan(0.5), night = atmosphere.stars.toVar(), open = vMore.x, lit = vMore.y;
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), n = vNormal.normalize().toVar(), edge = dot(n, seen).abs().oneMinus().max(0).toVar();
    const base = vec3(0).toVar(), film = vec3(0).toVar(), glow = vec3(0).toVar(), dull = float(0.6).toVar(), own = colour(L.light), breath = sin(time.mul((Math.PI * 2) / F.glow.breath).add(vMore.z.mul(1.7))).mul(0.24).add(0.76).toVar();
    outNormal.assign(n);
    If(is(BOAT.leaf).or(is(BOAT.skin)), () => {
      const inner = only(kind, BOAT.leaf).toVar(), along = chance.toVar(), across = mix(float(1), s.abs(), inner).toVar();
      const half = step(0, s).mul(inner).toVar(), grain = texture(noise, vec2(along.mul(1.9), s.mul(1.1).mul(inner).add(t.mul(0.4)))).toVar(), fine = texture(noise, vec2(along.mul(9), s.mul(4.3).add(t))).toVar();
      // One rib down the middle. Others leave it to both sides in turn, thinner and thinner, and smaller ones lie across between those.
      const bow = along.mul(11).add(half.mul(0.46)).add(grain.r.mul(0.09)).add(0.15).toVar(), near = bow.fract().sub(0.5).abs().mul(2).oneMinus().toVar(), thin = across.mul(-0.062).add(0.095).toVar(), far = smoothstep(1.0, 0.66, across).toVar();
      const side = hill(near.div(thin) as unknown as Float).mul(far).toVar(), groove = hill(near.div(thin.mul(4.2)) as unknown as Float).sub(side).max(0).mul(far).toVar(), middle = hill(across.div(along.mul(-0.02).add(0.029)) as unknown as Float).mul(inner).toVar();
      const rung = across.mul(19).add(bow.floor().mul(0.37)).add(near.mul(0.7)).add(grain.b.mul(2.2)).toVar(), rungs = hill(rung.fract().sub(0.5).div(0.07) as unknown as Float).mul(smoothstep(0.08, 0.4, near)).mul(0.26).toVar();
      // Between them is a net of the finest ones, and every mesh of it is a small cushion.
      const mesh = texture(noise, vec2(along.mul(23).add(across.mul(5)), across.mul(11).sub(along.mul(3)))).toVar(), net = smoothstep(0.5, 0.62, mesh.g).mul(0.09).add(rungs).mul(smoothstep(0.98, 0.8, across.mul(inner))).toVar(), ribs = middle.max(side.mul(0.75)).toVar();
      const green = mix(mix(season.emerald as unknown as Vec3, season.green as unknown as Vec3, smoothstep(0.3, 0.62, grain.r)), season.lime as unknown as Vec3, smoothstep(0.35, 0.7, fine.b.mul(0.4).add(across.mul(0.3)).add(grain.b.mul(0.25))).mul(0.42)).toVar();
      green.assign(mix(green, colour(L.skin).mul(0.7), inner.oneMinus().mul(0.6)));
      const rim = smoothstep(0.9, 0.985, across.add(fine.r.sub(0.5).mul(0.05))).mul(inner).max(inner.oneMinus().mul(smoothstep(0.17, 0.02, t.add(fine.r.sub(0.5).mul(0.1))))).toVar();
      // The outer side grows darker towards the water, and there its ribs stand out.
      const low = smoothstep(0.12, 0.7, t.add(grain.r.sub(0.5).mul(0.35))).mul(inner.oneMinus()).toVar();
      base.assign(green.mul(fine.g.mul(0.36).add(mesh.r.mul(0.22)).add(0.6)).mul(across.mul(inner).mul(0.3).add(0.92)).mul(groove.mul(-0.34).add(1)));
      base.assign(mix(base, (season.emerald as unknown as Vec3).mul(fine.g.mul(0.3).add(0.3)), low.mul(0.85)));
      base.assign(mix(base, colour(L.rib).mul(0.6), ribs.mul(mix(float(0.68), float(0.5), low)).add(net)));
      base.assign(mix(base, colour(L.rim).mul(fine.r.mul(0.5).add(0.55)), rim.mul(0.8)));
      base.assign(mix(base, season.white, season.rime.mul(smoothstep(0.55, 0.95, n.y)).mul(smoothstep(0.35, 0.75, fine.r.add(across.mul(0.3)))).mul(0.55)));
      film.assign(mix(green.mul(vec3(1.3, 1.5, 0.7)).mul(1.5), colour(L.rim).mul(1.4), rim.mul(0.7)).mul(low.mul(-0.55).add(1)).mul(ribs.mul(-0.45).add(1)).mul(groove.mul(-0.2).add(1)));
      // Soft light in the ribs. It rises when somebody steps on, and runs outwards with a hum.
      const runs = hill(across.mul(1.2).add(along.sub(0.36).abs().mul(1.5)).sub(mood.w.mul(1.15)).div(0.24) as unknown as Float).mul(exp(mood.w.mul(-0.9))).toVar();
      const strength = night.mul(0.92).add(0.08).mul(mood.x).mul(breath.mul(0.4).add(0.6)).add(runs.mul(night.mul(0.7).add(0.1))).toVar();
      glow.assign(mix(own, vec3(0.75, 1, 0.55), middle).mul(ribs.mul(0.62).add(net.mul(0.6)).add(0.045)).mul(low.mul(-0.6).add(1)).mul(strength).add(colour(L.rim).mul(rim).mul(strength).mul(0.35)));
      dull.assign(mix(float(0.56), float(0.72), fine.r).add(ribs.mul(0.1)));
      outNormal.assign(n.add(vec3(grain.r.sub(0.5), 0, fine.g.sub(0.5)).mul(0.2)).add(vec3(mesh.r.sub(0.5), 0, mesh.b.sub(0.5)).mul(0.22)).add(vec3(0, side.mul(0.06), 0)).normalize());
    });
    If(is(BOAT.stem), () => {
      const g = texture(noise, vec2(t.mul(4), s.mul(0.7))).toVar();
      base.assign(mix(mix(colour(L.skin).mul(0.6), season.green as unknown as Vec3, g.r), colour(L.rim).mul(0.7), smoothstep(0.55, 0.75, g.g).mul(0.6)));
      film.assign(base.mul(0.8)); dull.assign(0.5);
      glow.assign(own.mul(night.mul(mood.x).mul(0.2)).mul(breath));
    });
    If(is(BOAT.bead), () => {
      const shine = edge.pow(2.5);
      base.assign((season.green as unknown as Vec3).mul(0.4)); dull.assign(0.03);
      glow.assign(atmosphere.middle.mul(atmosphere.brightness).mul(shine.mul(0.8).add(0.05)).add(own.mul(night).mul(0.05)));
    });
    If(is(BOAT.bloom), () => {
      // Pale as long as the leaf knows nothing. Each group of lilies gives one petal its colour, and its light.
      const pale = mix(vec3(0.5, 0.62, 0.42), vec3(0.66, 0.55, 0.62), smoothstep(0.2, 1, t)), deep = vHue.pow(vec3(1.75)).toVar(), c = mix(pale, deep.mul(0.95).add(0.03), lit.mul(smoothstep(-0.1, 0.3, t))).toVar(), line = hill(s.div(0.16) as unknown as Float).mul(0.3);
      base.assign(c.mul(0.9).mul(line.mul(-0.8).add(1)).mul(night.mul(lit).mul(-0.45).add(1))); film.assign(c.mul(0.9)); dull.assign(0.6);
      glow.assign(deep.mul(lit).mul(night.mul(0.72).add(0.05)).mul(breath).mul(t.mul(0.6).add(0.45).add(line.mul(1.6))).mul(open.mul(0.7).add(0.7)).add(pale.mul(night).mul(mood.x).mul(0.12)));
    });
    If(is(BOAT.heart), () => { base.assign(vec3(0.7, 0.75, 0.35)); glow.assign(vec3(1, 0.86, 0.5).mul(t).mul(night.mul(0.7).add(0.1)).mul(open.mul(1.1).add(0.25)).mul(breath)); });
    If(is(BOAT.petal), () => {
      const inner = step(0.5, chance), pale = vHue.mul(0.55).add(0.4), c = mix(mix(season.lime as unknown as Vec3, pale, smoothstep(0.02, 0.4, t)), vHue.mul(0.8).add(0.1), smoothstep(0.5, 1, t).mul(0.55).add(inner.mul(0.15))).toVar(), veins = hill(s.div(0.14) as unknown as Float).mul(0.22).add(hill(s.abs().sub(0.5).div(0.1) as unknown as Float).mul(0.12)).toVar();
      // The outer petals of a sleeping one are still green.
      c.assign(mix(mix(c, (season.green as unknown as Vec3).mul(1.1), inner.oneMinus().mul(0.72)), c, smoothstep(0.1, 0.6, open)));
      base.assign(c.mul(veins.mul(-1.1).add(1)).mul(night.mul(-0.5).add(1))); film.assign(c.mul(1.1)); dull.assign(0.6);
      // Awake, the light sits in the heart, runs along the veins and gathers once more at the ends.
      const deep = vHue.pow(vec3(1.7)).toVar();
      glow.assign(mix(deep, vHue.mul(0.7).add(0.3), exp(t.mul(-3.2))).mul(lit).mul(mix(t.mul(0.5).add(0.2), exp(t.mul(-2.6)).mul(0.95).add(smoothstep(0.62, 1, t).mul(0.2)).add(0.1), smoothstep(0.1, 0.7, open))).mul(veins.mul(2.4).add(0.72)).mul(breath));
    });
    If(is(BOAT.core), () => { base.assign(vec3(0.85, 0.8, 0.4)); glow.assign(mix(vec3(1, 0.9, 0.55), vHue, 0.25).mul(t).mul(lit.mul(1.5)).mul(breath)); });
    If(is(BOAT.pad), () => {
      const g = texture(noise, vec2(s.mul(2.3).add(chance.mul(7)), t.mul(0.9).add(chance))).toVar(), ribs = hill(s.mul(7).add(chance).fract().sub(0.5).div(t.mul(-0.05).add(0.11)) as unknown as Float).mul(0.5);
      const c = mix(mix(season.emerald as unknown as Vec3, season.green as unknown as Vec3, g.r), season.lime as unknown as Vec3, ribs.mul(0.6)).toVar();
      base.assign(mix(c, colour(L.rim).mul(0.6), smoothstep(0.86, 1, t).mul(0.55))); film.assign(c.mul(1.1)); dull.assign(0.4);
      glow.assign(vHue.mul(ribs.add(0.14).add(smoothstep(0.84, 1, t).mul(0.35))).mul(lit.mul(0.3).add(night.mul(0.09))));
    });
    outFilm.assign(film);
    // The leaf stays green when the light of the trees passes, so it takes only a little of that.
    const passing = waves.around(positionWorld.xz).toVar();
    outGlow.assign(glow.add(base.mul(mix(passing, vec3(dot(passing, vec3(0.3, 0.5, 0.2))), 0.75)).mul(CONFIG.waves.ground).mul(0.26)));
    outRough.assign(mix(dull, dull.mul(0.62), wetness).clamp(0.03, 1));
    return vec4(base, 1);
  })();
  const kindOf = vPart.x, solid = only(kindOf, BOAT.stem).add(only(kindOf, BOAT.bead)).add(only(kindOf, BOAT.skin));
  m.normalNode = towardsEye(outNormal as unknown as Vec3, solid.oneMinus() as unknown as Float);
  m.roughnessNode = outRough;
  // Below the rim it is a little darker.
  m.aoNode = mix(float(1), smoothstep(WATER - 0.12, WATER + 0.2, positionWorld.y).mul(0.4).add(0.6), only(kindOf, BOAT.leaf).add(only(kindOf, BOAT.skin)));
  m.emissiveNode = outGlow;
  // A low sun would turn a wide leaf white.
  m.glint = mix(float(0.3), float(1), only(kindOf, BOAT.bead)) as unknown as Float;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.95, 0.8, 0.14);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
