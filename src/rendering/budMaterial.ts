import { Color, DoubleSide } from 'three/webgpu';
import { cameraPosition, cos, dot, float, Fn, Loop, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { ARC, BUD } from '../world/budShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, towardsEye, type Float, type Vec2, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { season } from './season.ts';
import { hill } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const C = CONFIG.bud.colours, STEPS = 9;

/** `open`: 0 closed, 1 open. `beat`: the light in it swells, 0..1. `stir`: it answers somebody, 0..1. `glow`: how much light there is in it. `faded`: what is left of it, 0 on the day when it opens, 1 later. */
export const createBudState = () => ({ open: uniform(0), beat: uniform(0), stir: uniform(0), glow: uniform(1), faded: uniform(0), tone: uniform(new Color(C.heart)) });
export type BudState = ReturnType<typeof createBudState>;

/** The great bud. Every part is a blade that bends along its length, one way while the bud is closed and another way when it is open. */
export const createBudMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading, { open, beat, stir, glow, faded, tone }: BudState): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'bud';
  const vNormal = passed('vec3', 'vBudNormal'), vAt = passed('vec3', 'vBudAt'), vPart = passed('vec2', 'vBudPart');
  m.positionNode = Fn(() => {
    const t = positionGeometry.x.toVar(), side = positionGeometry.y.toVar(), turn = positionGeometry.z.toVar(), part = attr('aPart', 'vec4').toVar(), kind = part.x, chance = part.y;
    const sepal = only(kind, BUD.sepal).toVar(), petal = only(kind, BUD.petal).toVar(), leaf = only(kind, BUD.leaf).toVar(), thread = only(kind, BUD.thread).toVar(), hull = sepal.add(petal).toVar();
    const inner = petal.mul(step(part.z, ARC * 0.9)).toVar();
    // The outer ones give way first.
    const late = petal.mul(chance.mul(0.14).add(0.12)).add(inner.mul(0.12)).add(thread.mul(0.3)).toVar(), wide = smoothstep(late, late.add(0.7), open).toVar(), shut = wide.oneMinus().toVar();
    // Open, they lie on the ground, and they dry and shrink a little.
    const long = part.z.mul(mix(float(1), petal.mul(0.62).add(sepal.mul(0.78)).add(leaf.mul(1.35)).add(thread), wide)).mul(mix(float(1), petal.mul(0.82).add(sepal.mul(0.95)).add(leaf).add(thread.mul(0.5)), faded)).toVar();
    const breath = sin(time.mul(0.62)).mul(0.5).add(beat).add(stir.mul(1.2)).mul(0.018).toVar();
    /** How steep it is at a share of its length. Closed, all of them follow the same outline: round below, and drawn out to a point above. */
    const bend = (u: Float): Float => {
      const on = u.mul(part.z).div(ARC).toVar();
      const round = mix(float(-0.15), float(1.45), smoothstep(0, 0.4, on)).add(smoothstep(0.4, 0.74, on).mul(1.1)).sub(smoothstep(0.76, 1, on).mul(0.7)).sub(smoothstep(0.62, 1, u).mul(sepal).mul(chance.mul(0.5).add(0.75)));
      // Open, they are even in the middle, where somebody sleeps. The inner ones rise around that like the rim of a nest.
      const outer = float(0.1).add(smoothstep(0.35, 0.58, u).mul(0.3)).sub(smoothstep(0.6, 1, u).mul(chance.mul(0.4).add(0.3))), nest = float(0.1).add(smoothstep(0.5, 0.7, u).mul(1.05)).sub(smoothstep(0.72, 1, u).mul(chance.mul(0.45).add(0.65)));
      const flat = mix(outer, nest, inner).mul(petal).add(sepal.mul(float(0.16).sub(smoothstep(0, 0.5, u).mul(0.16)).sub(smoothstep(0.55, 1, u).mul(chance.mul(0.2)))));
      // The leaves at its foot lie around it like a collar. Upright, they would be dark spots before its light.
      const low = mix(float(0.6).sub(u.mul(chance.mul(0.45).add(0.62))), float(0.34).sub(u.mul(chance.mul(0.3).add(0.34))), wide);
      return mix(round, flat, wide).mul(hull).add(leaf.mul(low)).add(thread.mul(float(1.36).sub(wide.mul(0.2)).add(sin(u.mul(3).add(chance.mul(20))).mul(0.2)))) as unknown as Float;
    };
    const r = hull.mul(0.05).add(sepal.mul(0.045)).sub(inner.mul(shut).mul(0.04)).add(leaf.mul(0.2)).add(thread.mul(mix(float(0.3), float(0.98), wide).add(chance.mul(0.12)))).toVar(), y = leaf.mul(0.02).add(thread.mul(wide).mul(0.2)).toVar(), piece = t.div(STEPS).toVar();
    Loop(STEPS, ({ i }) => {
      const a = bend((float(i).add(0.5)).mul(piece) as unknown as Float).toVar();
      r.addAssign(cos(a).mul(piece).mul(long)); y.addAssign(sin(a).mul(piece).mul(long));
    });
    r.addAssign(hull.mul(shut).mul(hill(t.sub(0.36).div(0.3) as unknown as Float)).mul(breath));
    const angle = bend(t as unknown as Float).toVar();
    // Across, a closed petal lies around the bud, and an open one is a shallow dish.
    const taper = hull.mul(smoothstep(-0.12, 0.34, t).mul(smoothstep(1.03, 0.52, t).pow(0.8))).add(leaf.mul(sin(t.mul(2.7).add(0.35)).max(0))).add(thread.mul(t.mul(-0.5).add(1))).toVar(), half = part.w.mul(taper).toVar();
    const curve = mix(float(1).div(r.max(0.09)).mul(0.96), inner.mul(0.5).add(0.42), wide).mul(hull).add(leaf.mul(1.4)).add(thread).toVar(), beta = curve.mul(half).mul(side).clamp(-1.5, 1.5).toVar(), across = sin(beta).div(curve).toVar(), inward = cos(beta).oneMinus().div(curve).toVar();
    // Drawn out to the tip, the closed petals are wound around each other.
    turn.addAssign(shut.mul(t.mul(t)).mul(petal.mul(0.95).add(sepal.mul(0.22))));
    const c = cos(turn).toVar(), s = sin(turn).toVar(), ripple = sin(t.mul(11).add(chance.mul(9))).mul(side.abs().pow(2)).mul(0.028).mul(hull).mul(smoothstep(0.3, 0.8, t)).toVar();
    // In the frame of the part: outwards, up, and to its side.
    const out = r.sub(sin(angle).mul(inward.add(ripple))).toVar(), up = y.add(cos(angle).mul(inward.add(ripple))).toVar();
    // Petals lie over each other, not in each other.
    out.addAssign(hull.mul(wide.oneMinus()).mul(side.mul(0.02)));
    up.addAssign(hull.mul(wide).mul(chance.mul(0.03).add(petal.mul(0.05)).add(inner.mul(0.05)).add(0.012)));
    const n = vec3(sin(angle).negate().mul(cos(beta)), cos(angle).mul(cos(beta)), sin(beta).negate()).toVar();
    const p = vec3(out.mul(c).sub(across.mul(s)), up, out.mul(s).add(across.mul(c))).toVar(), gust = wind.gust(positionWorld.xz as unknown as Vec2).toVar(), loose = up.mul(0.012).add(leaf.mul(t).mul(0.05)).add(thread.mul(t).mul(0.05));
    p.xz.addAssign(wind.direction.mul(gust.add(sin(time.mul(1.2).add(chance.mul(17))).mul(0.3))).mul(loose));
    // It doesn't stand quite straight.
    p.x.addAssign(up.mul(up).mul(0.03).mul(open.oneMinus()));
    p.y.assign(p.y.max(0.006));
    vNormal.assign(vec3(n.x.mul(c).sub(n.z.mul(s)), n.y, n.x.mul(s).add(n.z.mul(c)))); vAt.assign(vec3(t, side, chance)); vPart.assign(vec2(kind, wide));
    normalLocal.assign(vNormal);
    return p;
  })();

  const outFilm = property('vec3', 'budFilm'), outGlow = property('vec3', 'budGlow'), outRough = property('float', 'budRough'), outShade = property('float', 'budShade');
  m.colorNode = Fn(() => {
    const t = vAt.x.clamp(0, 1).toVar(), side = vAt.y.clamp(-1, 1).toVar(), chance = vAt.z, kind = vPart.x, wide = vPart.y, sepal = only(kind, BUD.sepal).toVar(), petal = only(kind, BUD.petal).toVar(), leaf = only(kind, BUD.leaf).toVar(), thread = only(kind, BUD.thread).toVar();
    const night = atmosphere.stars.toVar(), own = tone as unknown as Vec3, seen = positionWorld.sub(cameraPosition).normalize().toVar(), edge = dot(vNormal.normalize(), seen).abs().oneMinus().toVar();
    const grain = texture(noise, vec2(side.mul(0.35).add(chance.mul(7)), t.mul(1.1).add(chance.mul(3)))).toVar(), fine = texture(noise, vec2(side.mul(1.6).add(chance), t.mul(3.7))).toVar();
    // Veins run from the root to the rim, and closer together towards the tip.
    const veins = hill(sin(side.mul(mix(float(13), float(7), t)).add(grain.r.mul(1.6))).div(0.34) as unknown as Float).toVar(), rib = hill(side.div(0.11) as unknown as Float).mul(smoothstep(1, 0.7, t)).toVar(), rim = smoothstep(0.72, 1, side.abs().max(t.mul(0.98))).toVar();
    const green = mix(colour(C.sepal).mul(season.tint as unknown as Vec3), colour(C.rib), rib.mul(0.7).add(veins.mul(0.25)).add(rim.mul(0.3)).clamp(0, 1)).mul(fine.g.mul(0.6).add(0.62)).mul(grain.b.mul(0.35).add(0.82)).toVar();
    // Moss at the foot of the sepals, as on everything here.
    green.assign(mix(green, colour(C.sepal).mul(0.55).mul(fine.r.mul(0.9).add(0.5)), smoothstep(0.42, 0.62, grain.g.mul(0.6).add(smoothstep(0.5, 0, t).mul(0.4))).mul(sepal)));
    const blush = mix(mix(colour(C.rib), colour(C.inside), smoothstep(0.04, 0.34, t)), colour(C.fringe), smoothstep(0.5, 1, t).mul(0.75).add(rim.mul(0.35)).clamp(0, 1)).mul(veins.mul(-0.12).add(1)).mul(fine.g.mul(0.24).add(0.85)).toVar();
    // What has dried is pale, with a green heart.
    blush.assign(mix(blush, mix(colour(C.rib), colour(C.fringe), smoothstep(0.1, 0.9, t)).mul(0.82), faded.mul(0.7)));
    const base = green.mul(sepal.add(leaf)).add(blush.mul(petal)).add(colour(C.fringe).mul(thread)).toVar();
    base.assign(mix(base, season.white, season.rime.mul(smoothstep(0, 0.8, vNormal.y)).mul(0.6)));
    // Somebody small lies in it, and the light around them shines through. The veins stand dark before it.
    const heart = hill(t.sub(0.33).div(0.34) as unknown as Float).mul(wide.oneMinus()), lit = night.mul(0.62).add(0.05).mul(beat.mul(0.62).add(0.38)).add(stir.mul(night.mul(0.5).add(0.16))).mul(glow).toVar();
    const shines = own.mul(heart).mul(lit).mul(petal.mul(0.8).add(mix(vec3(1), colour(C.rib).mul(1.5), 0.75).mul(sepal.mul(0.5)))).mul(veins.mul(-0.42).add(1)).mul(rib.mul(-0.5).add(1)).mul(edge.mul(-0.45).add(1)).toVar();
    // Its light falls on the leaves around it.
    shines.addAssign(mix(own, colour(C.rib), 0.7).mul(leaf).mul(lit).mul(wide.oneMinus()).mul(smoothstep(1, 0.1, t)).mul(base).mul(0.9));
    // The tips glow a little on every night, and so do the threads and what lies open.
    shines.addAssign(mix(own, colour(C.fringe), 0.4).mul(night.mul(petal.mul(smoothstep(0.55, 1, t).mul(0.16).add(rim.mul(0.1)).add(wide.mul(0.05))).add(thread.mul(smoothstep(0.6, 1, t).mul(1.5).add(0.1)))).add(thread.mul(smoothstep(0.75, 1, t)).mul(0.25))).mul(faded.mul(-0.55).add(1)));
    outFilm.assign(base.mul(petal.mul(1.25).add(sepal.mul(0.7)).add(leaf.mul(1)).add(thread)));
    outGlow.assign(shines.add(base.mul(waves.around(positionWorld.xz)).mul(CONFIG.waves.ground).mul(0.6)));
    outRough.assign(mix(mix(float(0.68), float(0.5), petal), float(0.34), wetness).clamp(0.05, 1));
    outShade.assign(mix(float(1), smoothstep(-0.1, 0.35, t).mul(0.6).add(0.4), sepal.add(petal)));
    return vec4(base, 1);
  })();
  m.normalNode = towardsEye(vNormal as unknown as Vec3, float(1) as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = outShade.mul(step(-1, vAt.x));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.06));
  m.transmission = lightThrough(outFilm, 0.9, 0.7, 0.16);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
