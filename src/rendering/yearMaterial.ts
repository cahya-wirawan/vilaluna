import { Color, DoubleSide, Vector2, Vector4 } from 'three/webgpu';
import { cameraPosition, cos, Discard, dot, exp, float, Fn, If, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { YEAR } from '../world/yearShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float, type Vec2, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { season } from './season.ts';
import { hill } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const T = CONFIG.seasons.tree, C = T.colours;

/** What is going on in the tree. `shares`: green, seeds, frost, buds. `round`: seconds until all that hangs there had its turn. `tone`: the colour of its light. */
export const createYearState = () => ({ shares: uniform(new Vector4(1, 0, 0, 0)), stir: uniform(0), age: uniform(1e3), round: uniform(1), at: uniform(new Vector2(...T.at)), tone: uniform(new Color(C.drop)) });
export type YearState = ReturnType<typeof createYearState>;

/** The tree of the year: wood, leaves, and everything that it carries in one season and not in the others. */
export const createYearMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading, { shares, stir, age, round, at, tone }: YearState, scale: Record<'part' | 'more' | 'base', number[]>): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'year';
  const vNormal = passed('vec3', 'vYearNormal'), vPart = passed('vec4', 'vYearPart'), vMore = passed('vec4', 'vYearMore'), vRest = passed('vec3', 'vYearRest'), vPulse = passed('vec3', 'vYearPulse');
  const green = shares.x as unknown as Float, seeds = shares.y as unknown as Float, frost = shares.z as unknown as Float, buds = shares.w as unknown as Float, awake = smoothstep(0, 1, stir);
  m.positionNode = Fn(() => {
    const full = (name: string, [x, y, z, w]: number[]) => attr(name, 'vec4').mul(vec4(x, y, z, w)).toVar(), part = full('aPart', scale.part), more = full('aMore', scale.more), base = full('aBase', scale.base), n = attr('normal', 'vec3').toVar(), kind = part.x, chance = more.x, p = positionGeometry.toVar(), from = base.xyz.toVar(), is = (k: number) => only(kind, k).greaterThan(0.5);
    // Seconds since the turn of this piece has come, and how strongly it answers.
    const since = age.sub(more.y.mul(round)).toVar(), pulse = smoothstep(-0.04, 0.14, since).mul(exp(since.max(0).mul(-0.95))).mul(awake).toVar(), light = float(0).toVar();
    // Scales a piece around the place where it grows, sooner or later than the others.
    const grown = (share: Float) => { const k = smoothstep(chance.mul(0.5), chance.mul(0.5).add(0.5), share).toVar(); p.assign(from.add(p.sub(from).mul(k))); return k; };
    // Whatever hangs swings around the place where it is tied.
    const swing = (loose: number) => {
      const long = from.y.sub(p.y).toVar(), a = sin(time.mul(chance.mul(0.7).add(1.3)).add(chance.mul(40))).mul(0.05).add(wind.gust(at as unknown as Vec2).mul(0.09)).add(pulse.mul(sin(since.mul(8))).mul(loose)).toVar(), way = vec2(cos(chance.mul(6.283)), sin(chance.mul(6.283)));
      p.x.addAssign(wind.direction.x.add(way.x).mul(a).mul(long)); p.z.addAssign(wind.direction.y.add(way.y).mul(a).mul(long));
    };
    If(is(YEAR.leaf), () => {
      grown(frost.oneMinus() as unknown as Float);
      p.assign(from.add(p.sub(from).mul(green.mul(1.32).add(seeds.mul(0.95)).add(buds.mul(0.5)).add(frost.mul(0.4)))));
      const a = sin(time.mul(chance.mul(2).add(2.2)).add(chance.mul(50))).mul(wind.gust(at as unknown as Vec2).mul(0.5).add(0.12).add(awake.mul(0.22)));
      p.addAssign(n.mul(a).mul(part.y).mul(0.022));
    });
    If(is(YEAR.petal), () => {
      grown(buds);
      // Blossoms spread wider while the tree is awake, from the trunk outwards.
      light.assign(hill(from.xz.length().sub(age.mul(0.62)).div(0.42) as unknown as Float).mul(awake).add(awake.mul(0.18)));
      p.assign(from.add(p.sub(from).mul(light.mul(0.35).add(1))));
    });
    If(is(YEAR.drop), () => { grown(green); swing(0.3); });
    If(is(YEAR.core), () => { grown(seeds); swing(0.12); });
    If(is(YEAR.ice), () => { grown(frost); swing(0.26); });
    If(is(YEAR.husk), () => {
      grown(seeds);
      // The papery leaves fold back, and let go what they have kept.
      const open = smoothstep(0, 1.3, since).mul(smoothstep(0, 0.5, stir)).toVar(), t = part.y, way = vec3(cos(more.w), 0, sin(more.w));
      p.addAssign(way.mul(open.mul(t.mul(t)).mul(0.085))); p.y.addAssign(open.mul(t.mul(t)).mul(0.06));
      n.assign(n.add(vec3(0, open.mul(t).mul(0.8), 0)).normalize());
      swing(0.12);
      light.assign(open);
    });
    If(is(YEAR.thread), () => {
      const owner = part.z, share = only(owner, YEAR.drop).mul(green).add(only(owner, YEAR.husk).mul(seeds)).add(only(owner, YEAR.ice).mul(frost)) as unknown as Float;
      grown(share);
      swing(0.26);
    });
    If(is(YEAR.litter), () => { grown(buds); });
    If(is(YEAR.flake), () => {
      // Petals and sparks sink to the ground, down rises, and ice hardly falls at all.
      const life = mix(float(3.6), float(5.2), frost.add(seeds).min(1)).toVar(), k = age.sub(chance.mul(3.4)).div(life).clamp(0, 1).toVar(), shown = smoothstep(0, 0.08, k).mul(smoothstep(1, 0.86, k)).mul(smoothstep(0, 0.3, stir)).toVar(), id = more.y.mul(6.283).toVar();
      const y = mix(more.w.mul(k.oneMinus()).add(0.03), more.w.add(k.mul(1.7)), seeds).toVar(), wide = k.mul(0.7).add(0.1), a = id.add(k.mul(life).mul(1.5)).toVar(), b = id.mul(2.7).add(k.mul(life).mul(2.6)).toVar();
      const centre = vec3(from.x.add(cos(a).mul(wide).mul(0.42)).add(wind.direction.x.mul(k).mul(0.5)), y, from.z.add(sin(a).mul(wide).mul(0.42)).add(wind.direction.y.mul(k).mul(0.5))).toVar();
      const size = more.z.mul(mix(float(0.02), float(0.009), green.add(frost).min(1))).mul(shown), u = part.y, v = part.z;
      p.assign(centre.add(vec3(cos(b), sin(b).mul(0.8), sin(id)).mul(u).add(vec3(sin(id).negate(), cos(b).mul(0.7), cos(id)).mul(v)).mul(size)));
      n.assign(vec3(sin(b), cos(b).abs().add(0.3), cos(id)).normalize());
      light.assign(shown);
    });
    // The wind moves the crown as a whole, and all that grows on it.
    const loose = is(YEAR.litter).or(is(YEAR.flake)).select(float(0), smoothstep(0.35, 2.9, from.y)).toVar(), gust = wind.gust(at as unknown as Vec2).toVar();
    p.xz.addAssign(wind.direction.mul(gust.mul(0.055).mul(loose)).add(vec2(sin(time.mul(0.9).add(from.z.mul(1.7))), cos(time.mul(0.75).add(from.x.mul(1.9)))).mul(loose.mul(0.012))).add(vec2(sin(time.mul(6).add(from.y.mul(3))), cos(time.mul(5.3).add(from.x.mul(4)))).mul(loose).mul(awake).mul(0.004)));
    vNormal.assign(n); vPart.assign(part); vMore.assign(more); vRest.assign(positionGeometry); vPulse.assign(vec3(pulse, light, since));
    normalLocal.assign(n);
    return p;
  })();

  const outFilm = property('vec3', 'yearFilm'), outGlow = property('vec3', 'yearGlow'), outRough = property('float', 'yearRough'), outNormal = property('vec3', 'yearNormal');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y.clamp(-1, 1).toVar(), across = vPart.z.clamp(-1, 1).toVar(), chance = vMore.x, is = (k: number) => only(kind, k).greaterThan(0.5), night = atmosphere.stars.toVar(), slow = sin(time.mul(0.5).add(chance.mul(29))).mul(0.18).add(0.82).toVar(), pulse = vPulse.x.clamp(0, 1), light = vPulse.y.clamp(0, 1.4);
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), n = vNormal.normalize().toVar(), edge = dot(n, seen).abs().oneMinus().toVar(), glint = edge.max(0).pow(3).toVar();
    const base = vec3(0).toVar(), film = vec3(0).toVar(), glow = vec3(0).toVar(), dull = float(0.8).toVar(), blossom = colour(C.blossom), rim = colour(C.rim), own = tone as unknown as Vec3;
    outNormal.assign(n);
    If(is(YEAR.wood), () => {
      const around = vPart.z, grain = texture(noise, vec2(around.mul(1.3).add(chance.mul(7)), along.mul(1.4).add(chance.mul(3)))).toVar(), fine = texture(noise, vec2(around.mul(5).add(chance), along.mul(2.2))).toVar(), thick = vMore.z;
      base.assign(mix(colour(C.deep), colour(C.bark), smoothstep(0.32, 0.66, grain.r.mul(0.55).add(fine.g.mul(0.45)))).mul(fine.b.mul(0.35).add(0.8)));
      // Moss climbs up from the ground, and lies on whatever is thick enough to carry it.
      const moss = smoothstep(0.46, 0.62, grain.g.mul(0.5).add(smoothstep(0.75, 0, vRest.y).mul(0.42)).add(n.y.mul(0.2)).add(fine.r.mul(0.12))).mul(smoothstep(0.2, 0.5, thick)).max(smoothstep(0.3, 0.08, vRest.y).mul(fine.r.mul(0.5).add(0.6)).min(1)).toVar();
      base.assign(mix(base, colour(C.moss).mul(season.tint as unknown as Vec3).mul(fine.g.mul(0.7).add(0.55)), moss));
      base.assign(mix(base, season.white, season.rime.mul(smoothstep(-0.1, 0.75, n.y)).mul(0.8)));
      dull.assign(mix(float(0.72), float(0.9), moss));
      // Light rises in it when it wakes. At night a little of it always does.
      const vein = mix(float(0.42), hill(sin(around.mul(18.85).add(along.mul(5)).add(grain.b.mul(3))).div(0.34)), smoothstep(0.25, 0.6, thick)).mul(moss.oneMinus()).toVar(), climbs = hill(vRest.y.sub(age.mul(1.15)).div(0.34)).mul(awake);
      glow.assign(own.mul(vein.mul(0.8).add(0.12)).mul(climbs.mul(night.mul(0.8).add(0.4)).add(night.mul(frost.mul(0.09).add(0.085)).mul(slow)).add(awake.mul(night.mul(0.16).add(0.03)))));
    });
    If(is(YEAR.leaf), () => {
      const c = mix(mix(season.emerald as unknown as Vec3, season.green as unknown as Vec3, smoothstep(0, 0.4, chance)), season.lime as unknown as Vec3, smoothstep(0.35, 1, chance)).toVar();
      c.assign(mix(c, colour(C.husk).mul(0.62), seeds.mul(smoothstep(0.35, 1.05, along.add(across.abs().mul(0.3)))).mul(0.62)));
      const rib = hill(across.div(0.16) as unknown as Float).mul(0.3).add(0.92);
      base.assign(c.mul(rib).mul(along.mul(0.3).add(0.8)).mul(1.15)); film.assign(c.mul(vec3(1.25, 1.35, 0.75)).mul(1.5));
      glow.assign(own.mul(hill(across.div(0.2) as unknown as Float).mul(0.5).add(along.pow(2).mul(0.5))).mul(night.mul(0.13).mul(slow)));
      dull.assign(0.55);
    });
    If(is(YEAR.petal).or(is(YEAR.litter)), () => {
      const t = is(YEAR.litter).select(across.mul(0.5).add(0.5), along).toVar(), c = mix(mix(rim.mul(0.92), blossom, smoothstep(0, 0.3, t)), mix(blossom, rim, chance.mul(0.7)), smoothstep(0.35, 1, t)).toVar();
      base.assign(c.mul(0.92)); film.assign(c.mul(0.8));
      glow.assign(mix(rim, blossom, 0.3).mul(night.mul(0.2).mul(slow).add(light.mul(night.mul(0.5).add(0.05)))));
      dull.assign(0.6);
    });
    If(is(YEAR.drop), () => {
      const c = mix(colour(C.drop), colour(C.gold), smoothstep(0.55, 0.75, chance)).toVar(), heart = edge.oneMinus().max(0).pow(1.5);
      base.assign(c.mul(0.35)); film.assign(c.mul(0.9));
      glow.assign(c.mul(heart.mul(0.8).add(0.2)).mul(night.mul(0.85).mul(slow).add(0.14).add(pulse.mul(2.2))).add(atmosphere.middle.mul(atmosphere.brightness).mul(glint).mul(0.5)));
      dull.assign(0.08);
    });
    If(is(YEAR.husk), () => {
      const veins = hill(sin(along.mul(17).add(across.abs().mul(4))).div(0.5) as unknown as Float).mul(0.16).add(hill(across.div(0.09) as unknown as Float).mul(0.3)), c = mix(colour(C.husk), season.lime as unknown as Vec3, smoothstep(0.35, 0, along).mul(0.75)).mul(veins.oneMinus()).toVar();
      base.assign(c.mul(0.85)); film.assign(c.mul(1.2));
      // The seeds inside shine through.
      glow.assign(mix(colour(C.core), colour(C.husk), along).mul(hill(along.sub(0.55).div(0.3) as unknown as Float)).mul(night.mul(0.34).mul(slow).add(0.07).add(light.mul(0.25)).add(pulse.mul(0.35))).mul(veins.oneMinus()));
      dull.assign(0.65);
    });
    If(is(YEAR.core), () => { const c = colour(C.core); base.assign(c.mul(0.7)); glow.assign(c.mul(edge.oneMinus().mul(0.8).add(0.3)).mul(night.mul(0.6).mul(slow).add(0.14).add(pulse.mul(1)))); });
    If(is(YEAR.ice), () => {
      const c = colour(C.ice).toVar(), cloud = texture(noise, vec2(across.mul(0.4).add(chance.mul(9)), along.mul(0.7).add(chance))).r;
      base.assign(c.mul(cloud.mul(0.4).add(0.34))); film.assign(c.mul(0.9));
      glow.assign(mix(own, c, 0.4).mul(night.mul(0.48).mul(slow).add(pulse.mul(night.mul(1.2).add(0.7))).add(0.02)).mul(along.oneMinus().mul(0.6).add(0.4)).add(atmosphere.middle.mul(atmosphere.brightness).mul(glint.mul(0.8).add(0.12))));
      dull.assign(0.07);
    });
    If(is(YEAR.thread), () => { base.assign(mix(colour(C.moss).mul(0.8), colour(C.ice).mul(0.7), only(vPart.z, YEAR.ice))); glow.assign(own.mul(night.mul(0.03).add(pulse.mul(0.2)))); });
    If(is(YEAR.flake), () => {
      const r = vec2(along, across).length().toVar(), spark = green.add(frost).min(1), petal = across.mul(0.3).add(0.72);
      Discard(mix(along.abs().div(petal).max(r), r, spark.max(seeds)).greaterThan(0.96));
      base.assign(mix(mix(blossom, rim, chance.mul(0.7)), own.mul(0.5), spark.max(seeds)));
      glow.assign(own.mul(exp(r.mul(r).mul(-3))).mul(mix(night.mul(0.2), night.mul(1.4).add(0.6), spark.max(seeds.mul(0.7)))));
    });
    outFilm.assign(film);
    outGlow.assign(glow.add(base.mul(waves.around(positionWorld.xz)).mul(CONFIG.waves.ground).mul(0.6)));
    outRough.assign(mix(dull, dull.mul(0.62), wetness).clamp(0.04, 1));
    return vec4(base, 1);
  })();
  const kindOf = vPart.x, solid = only(kindOf, YEAR.wood).add(only(kindOf, YEAR.drop)).add(only(kindOf, YEAR.core)).add(only(kindOf, YEAR.ice));
  m.normalNode = towardsEye(outNormal as unknown as Vec3, solid.oneMinus() as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = mix(float(1), vPart.w, only(kindOf, YEAR.wood).add(only(kindOf, YEAR.leaf)).add(only(kindOf, YEAR.petal)).min(1)).mul(step(0, vRest.y.add(1)));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.06));
  m.transmission = lightThrough(outFilm, 0.95, 0.8, 0.14);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
