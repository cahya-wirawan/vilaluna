// Fur, wings, ribbons and crests of the animals that come for one season only. Each kind gets a shader of its own from the same pieces.
import { DoubleSide } from 'three/webgpu';
import { abs, cos, Discard, float, Fn, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { MIGRANT, MIGRANT_EYES, MIGRANT_NECKS, type Migrant } from '../wildlife/migrantShapes.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, eyeball, lightThrough, only, passed, rotate, spin, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { hill } from './shared.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const { whirlets: W, thrums: T, keepers: K, frostwing: F } = CONFIG.wildlife.migrants;
/** Where the wings of each kind are hinged: how far to the side, and how high. */
const HINGE: Record<Migrant, [number, number]> = { whirlet: [0.045, 0.045], thrum: [0.1, 0.23], keeper: [0, 0], frostwing: [0.05, 0.045] };
/** Where the head begins and where it is fully part of the head, along the axis on which it sits. */
const HEAD: Record<Migrant, [number, number]> = { whirlet: [-0.08, -0.17], thrum: [-0.22, -0.34], keeper: [0.88, 0.97], frostwing: [-0.17, -0.24] };

export const createMigrantMaterial = (who: Migrant, { atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = who;
  const vNormal = passed('vec3', 'vMigNormal'), vPart = passed('vec4', 'vMigPart'), vRest = passed('vec3', 'vMigRest'), vLook = passed('vec4', 'vMigLook'), vMore = passed('vec4', 'vMigMore');
  m.positionNode = Fn(() => {
    // iPose: wings, then the turned head or the ribbons, see `Migrants.update`. iLook: lids, glow, chance, seconds. iMore: whatever else a kind needs.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), extra = attr('iMore', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry;
    const p = rest.toVar(), n = attr('normal', 'vec3').toVar(), kind = part.x, along = part.y, id = look.z.mul(37).toVar(), isWing = only(kind, MIGRANT.wing).toVar(), isRibbon = only(kind, MIGRANT.ribbon).toVar(), isTuft = only(kind, MIGRANT.tuft).toVar(), isLimb = only(kind, MIGRANT.limb).toVar(), isCrest = only(kind, MIGRANT.crest).toVar(), isMound = only(kind, MIGRANT.mound).toVar(), gust = wind.gust(place.xz).toVar();
    // A wing turns around its hinge. Its tip lags behind, and so does the wing behind it.
    const beat = (angle: Float) => {
      const [hx, hy] = HINGE[who], c = cos(angle), s = sin(angle), x = p.x.abs().sub(hx), y = p.y.sub(hy), side = more.x;
      p.assign(mix(p, vec3(side.mul(x.mul(c).sub(y.mul(s)).add(hx)), x.mul(s).add(y.mul(c)).add(hy), p.z), isWing));
      n.assign(mix(n, vec3(side.mul(s).negate(), c, 0), isWing));
    };
    if (who === 'whirlet') {
      const flap = pose.x, swing = pose.y, lies = pose.z.toVar(), t = along, off = more.x, long = more.y, which = more.y;
      beat(flap.mul(mix(float(1.05), float(1.3), lies)).sub(which.mul(isWing).mul(0.12)).add(sin(time.mul(1.1).add(id)).mul(0.06)) as unknown as Float);
      p.y.addAssign(lies.mul(0.075).mul(isRibbon.oneMinus()));
      // In flight the ribbons trail behind and swing out in every curve. On the water they lie like the rays of a star.
      const a = off.mul(2.5).toVar(), far = long.mul(t).toVar(), slack = sin(time.mul(3.1).sub(t.mul(6.5)).add(more.w.mul(21)).add(id)).mul(0.13).mul(t), dive = sin(time.mul(2.6).sub(t.mul(5.6)).add(more.w.mul(33)).add(id)).mul(0.11).mul(t);
      const flies = vec3(p.x.add(swing.mul(t).mul(t).mul(long).mul(0.72)).add(off.mul(0.24).mul(t)).add(slack), p.y.add(dive).sub(t.mul(t).mul(0.2)), p.z.sub(swing.mul(swing).mul(t).mul(t).mul(0.5))), rests = vec3(sin(a).mul(far.mul(0.62).add(0.08)).add(cos(a).mul(p.x.sub(off.mul(0.02)).add(slack.mul(0.35)))), 0.012, cos(a).mul(far.mul(0.62).add(0.08)).sub(sin(a).mul(p.x.sub(off.mul(0.02)).add(slack.mul(0.35)))));
      p.assign(mix(p, mix(flies, rests, lies), isRibbon));
      n.assign(mix(n, vec3(slack.mul(1.5), 1, dive.mul(2)), isRibbon.mul(lies.oneMinus())));
      p.y.addAssign(sin(time.mul(1.3).add(id)).mul(0.012).mul(lies));
    }
    if (who === 'thrum') {
      const beats = pose.x.toVar(), sits = pose.w.toVar(), which = more.y;
      // At rest the wings lie back over the fur. Awake they are nothing but a shimmer.
      const back = beats.oneMinus().mul(1.12).toVar(), c = cos(back), s = sin(back), dx = p.x.abs().sub(0.1).toVar(), dz = p.z.add(0.1).toVar();
      p.assign(mix(p, vec3(more.x.mul(dx.mul(c).sub(dz.mul(s).mul(0.3)).add(0.1)), p.y.add(back.mul(0.05)), dx.mul(s).add(dz.mul(c)).sub(0.1)), isWing));
      beat(mix(float(-0.12), sin(time.mul(52).add(id).sub(which.mul(0.9))).mul(0.72).add(0.34), beats) as unknown as Float);
      // Legs hang a little in the air, and hold on when it sits.
      const leg = isLimb.mul(more.y.oneMinus()).toVar();
      p.addAssign(vec3(more.x.mul(-0.05), 0.12, float(0.09)).mul(sits.oneMinus()).mul(along.mul(0.75).add(0.25)).mul(leg));
      p.xz.addAssign(vec2(sin(time.mul(1.9).add(id).add(more.x)), cos(time.mul(1.6).add(id)).mul(0.7)).mul(isLimb.mul(more.y)).mul(along.mul(along)).mul(0.03));
      const breath = sin(time.mul(mix(float(2.4), float(1.1), sits)).add(id)).mul(0.018).toVar();
      p.addAssign(p.mul(breath).mul(isWing.add(isLimb).oneMinus()));
      p.addAssign(n.mul(isTuft).mul(along).mul(sin(time.mul(31).add(more.w.mul(40))).mul(beats).mul(0.004).add(look.y.mul(0.03)).add(sin(time.mul(4).add(more.w.mul(40))).mul(gust).mul(0.012))));
    }
    if (who === 'keeper') {
      const crest = pose.w.toVar(), out = pose.x.toVar(), fold = crest.oneMinus().mul(1.5).toVar(), c = cos(fold), s = sin(fold), o = p.sub(vec3(more.x.mul(0.03), 1.05, 0)).toVar();
      const spread = vec3(more.x.mul(0.03).add(o.x.mul(crest.mul(0.75).add(0.25))), o.y.mul(c).sub(o.z.mul(s)).add(1.05), o.y.mul(s).add(o.z.mul(c)).add(sin(time.mul(2.3).add(more.w.mul(30))).mul(along).mul(0.012)));
      p.assign(mix(p, spread, isCrest));
      n.assign(mix(n, vec3(more.x.mul(0.3), s, c.negate()), isCrest));
      out.assign(out.sub(1).mul(1.32));
      const head = smoothstep(...HEAD[who], rest.y).mul(isMound.oneMinus()).toVar(), neck = vec3(...MIGRANT_NECKS[who]);
      p.assign(spin(p.sub(neck) as unknown as Vec3, pose.y.mul(head) as unknown as Float, pose.z.mul(head) as unknown as Float).add(neck));
      n.assign(spin(n as unknown as Vec3, pose.y.mul(head) as unknown as Float, pose.z.mul(head) as unknown as Float));
      // It slides up out of the moss, and bends like a reed from there.
      const high = p.y.add(out).toVar(), bend = high.max(0).pow(2).mul(isMound.oneMinus()).toVar();
      p.y.assign(mix(high.sub(extra.x.mul(extra.x).add(extra.y.mul(extra.y)).mul(bend).mul(0.45)), p.y, isMound));
      p.x.addAssign(extra.x.mul(bend)); p.z.subAssign(extra.y.mul(bend));
      p.assign(mix(p, vec3(p.x, p.y.sub(extra.z.oneMinus().mul(0.09)), p.z), isMound));
    }
    if (who === 'frostwing') {
      const flap = pose.x, lag = extra.x, which = more.y, far = more.z.toVar(), tail = smoothstep(0.5, 1, along).mul(which).toVar();
      beat(flap.mul(which.mul(-0.16).add(1)).add(lag.mul(far.mul(far)).mul(0.8)).sub(which.mul(lag).mul(0.25)) as unknown as Float);
      const drift = sin(time.mul(1.5).add(id).sub(along.mul(5))).mul(0.05).add(lag.mul(-0.2)).toVar();
      p.y.addAssign(tail.mul(tail).mul(drift).mul(isWing));
      p.x.addAssign(tail.mul(tail).mul(more.x).mul(sin(time.mul(1.1).add(id).sub(along.mul(4)))).mul(0.045).mul(isWing));
      p.addAssign(n.mul(isTuft).mul(along).mul(sin(time.mul(3).add(more.w.mul(40)))).mul(0.004));
      p.y.addAssign(isCrest.mul(along).mul(sin(time.mul(1.2).add(more.x))).mul(0.012));
    }
    if (who !== 'keeper') {
      const head = smoothstep(...HEAD[who], rest.z).mul(isWing.add(isRibbon).oneMinus()).mul(isLimb.mul(more.y.oneMinus()).oneMinus()).toVar(), neck = vec3(...MIGRANT_NECKS[who]), yaw = (who === 'whirlet' ? float(0) : pose.y.mul(head)) as unknown as Float, nod = (who === 'whirlet' ? float(0) : pose.z.mul(head)) as unknown as Float;
      p.assign(spin(p.sub(neck) as unknown as Vec3, yaw, nod).add(neck));
      n.assign(spin(n as unknown as Vec3, yaw, nod));
    }
    const world = rotate(n.normalize() as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(part); vRest.assign(rest); vLook.assign(look); vMore.assign(more);
    normalLocal.assign(world);
    return place.xyz.add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'migFilm'), outGlow = property('vec3', 'migGlow'), outRough = property('float', 'migRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y.toVar(), across = vPart.z.toVar(), shade = vPart.w, p = vRest, chance = vLook.z, glows = vLook.y.toVar(), night = atmosphere.stars.toVar(), slow = sin(time.mul(0.6).add(chance.mul(23))).mul(0.2).add(0.8).toVar(), dim = night.mul(0.85).add(0.15);
    const isEye = only(kind, MIGRANT.eye).toVar(), isTuft = only(kind, MIGRANT.tuft).toVar(), isSkin = only(kind, MIGRANT.skin).toVar(), isWing = only(kind, MIGRANT.wing).toVar(), isRibbon = only(kind, MIGRANT.ribbon).toVar(), isLimb = only(kind, MIGRANT.limb).toVar(), isCrest = only(kind, MIGRANT.crest).toVar(), isMound = only(kind, MIGRANT.mound).toVar();
    const blotch = texture(noise, vec2(p.x.mul(1.1).add(chance.mul(7)), p.z.mul(1.1).add(p.y.mul(0.7)))).toVar(), fine = texture(noise, vec2(p.x.mul(3.3).add(p.z.mul(2)), p.y.mul(3.6))).toVar();
    // What each kind wears: its coat, wings, ribbons or crest, limbs, and the light in them.
    const coat = vec3(0).toVar(), leaf = vec3(0).toVar(), light = vec3(0).toVar(), rim = vec3(0).toVar(), film = float(1).toVar(), limbs = vec3(0).toVar();
    const quill = hill(across.div(0.14) as unknown as Float), rib = (many: number, bent: number, wide = 0.42) => hill(sin(across.mul(many).add(along.mul(bent))).div(wide) as unknown as Float);
    if (who === 'whirlet') {
      const C = W.colours, back = smoothstep(-0.02, 0.055, p.y.add(blotch.r.sub(0.5).mul(0.05))).mul(smoothstep(-0.24, -0.1, p.z));
      coat.assign(mix(colour(C.down), mix(colour(C.back), colour(C.edge), smoothstep(0.62, 0.95, chance)), back));
      const tip = smoothstep(0.55, 1, along), veins = rib(9, 7).mul(0.16).toVar();
      leaf.assign(mix(mix(colour(C.back), colour(C.wing), smoothstep(0, 0.45, along)), colour(C.edge), tip.max(smoothstep(0.75, 1, across.abs()).mul(0.6))).mul(veins.oneMinus()));
      leaf.assign(mix(leaf, mix(colour(C.ribbon), colour(C.tip), smoothstep(0.3, 1, along)), isRibbon));
      leaf.assign(mix(leaf, mix(colour(C.back), colour(C.down), along), isCrest));
      light.assign(mix(colour(C.glow), colour(C.tip), along).mul(isRibbon.mul(along.mul(0.8).add(0.2)).mul(night.mul(0.6).mul(slow).add(glows.mul(dim).mul(0.9)))));
      light.addAssign(leaf.mul(isWing).mul(veins.mul(3).add(tip.mul(0.5)).add(0.15)).mul(night.mul(0.24).mul(slow).add(glows.mul(dim).mul(0.5))));
      rim.assign(colour(C.back).mul(0.5));
    }
    if (who === 'thrum') {
      const C = T.colours, face = smoothstep(-0.27, -0.33, p.z), rings = sin(p.z.mul(17).add(blotch.r.sub(0.5).mul(1.6)).add(0.4)).toVar(), band = smoothstep(-0.25, 0.25, rings);
      coat.assign(mix(colour(C.cream), mix(colour(C.band), colour(C.dark), smoothstep(0.12, 0.34, p.z)), band.mul(face.oneMinus()).mul(smoothstep(-0.2, -0.05, p.y.add(0.02)).mul(0.8).add(0.2))));
      coat.assign(mix(coat, colour(C.glow), smoothstep(0.1, 0.02, vec3(p.x.abs().sub(0.13), p.y.add(0.015), p.z.add(0.42)).length()).mul(0.5)));
      const veins = rib(6, 5, 0.3).max(quill.mul(0.6)).toVar();
      leaf.assign(mix(colour(C.wing), colour(C.vein).mul(0.6), veins.mul(0.75)));
      film.assign(1.3);
      limbs.assign(mix(colour(C.leg), colour(C.glow), smoothstep(0.85, 1, along).mul(vMore.y)));
      light.assign(colour(C.glow).mul(isTuft.mul(along).mul(band.oneMinus()).mul(night.mul(0.14).mul(slow).add(glows.mul(dim).mul(0.45)))));
      light.addAssign(mix(colour(C.vein), colour(C.glow), 0.3).mul(isWing).mul(veins).mul(night.mul(0.2).add(glows.mul(dim).mul(0.4))));
      light.addAssign(colour(C.glow).mul(isLimb.mul(vMore.y)).mul(smoothstep(0.85, 1, along)).mul(night.mul(0.7).mul(slow).add(glows.mul(0.4)).add(0.05)));
      rim.assign(colour(C.band).mul(0.5));
    }
    if (who === 'keeper') {
      const C = K.colours, front = smoothstep(0.015, -0.03, p.z.sub(sin(p.y.clamp(0, 1).mul(Math.PI)).mul(0.03))).mul(smoothstep(1.03, 0.98, p.y)), ring = hill(sin(p.y.mul(33).add(blotch.g.mul(1.5))).sub(1).div(0.5) as unknown as Float).mul(smoothstep(0.98, 0.9, p.y)).mul(front.mul(0.7).oneMinus());
      coat.assign(mix(mix(colour(C.skin), colour(C.belly), front), colour(C.stripe), ring.mul(0.75)).mul(smoothstep(-0.25, 0.25, p.y).mul(0.5).add(0.5)));
      coat.assign(mix(coat, colour(C.tip), smoothstep(0.05, 0.015, vec3(p.x.abs().sub(0.05), p.y.sub(0.975), p.z.add(0.085)).length()).mul(0.4)));
      leaf.assign(mix(mix(colour(C.skin), colour(C.crest), smoothstep(0.3, 0.6, along)), colour(C.tip), smoothstep(0.7, 1, along)));
      leaf.assign(mix(leaf, mix(colour(C.mound).mul(0.5), colour(C.mound).mul(1.1), fine.r.mul(0.6).add(shade.mul(0.5))), isMound));
      limbs.assign(mix(colour(C.crest), colour(C.stripe), 0.3));
      light.assign(mix(colour(C.glow), colour(C.tip), along).mul(isCrest).mul(smoothstep(0.45, 0.8, along)).mul(night.mul(0.6).mul(slow).add(glows.mul(dim).mul(0.9)).add(glows.mul(0.05))));
      light.addAssign(colour(C.glow).mul(isSkin).mul(ring).mul(night.mul(0.16).mul(slow).add(glows.mul(dim).mul(0.35))));
      rim.assign(colour(C.stripe).mul(0.5));
    }
    if (who === 'frostwing') {
      const C = F.colours, since = vLook.w, front = vMore.y.oneMinus(), far = vMore.z;
      coat.assign(mix(colour(C.down), colour(C.body), smoothstep(0, 0.25, p.z).mul(sin(p.z.mul(70)).mul(0.3).add(0.6))));
      // Ribs from the root to the rim, and between them ice flowers like on a window.
      const warp = blotch.r.sub(0.5).mul(2.4).toVar(), ribs = rib(10, 1.5, 0.2).toVar(), twigs = hill(sin(along.mul(46).add(abs(sin(across.mul(5).add(along.mul(0.75)).add(Math.PI / 2))).mul(9)).add(warp)).div(0.36) as unknown as Float).mul(smoothstep(0.32, 0.6, fine.g.mul(0.5).add(blotch.b.mul(0.5)))).toVar(), ice = ribs.max(twigs.mul(0.8)).mul(smoothstep(0.5, 0.66, along).mul(vMore.y).mul(0.85).oneMinus()).toVar();
      const spot = vec2(along.sub(mix(float(0.3), float(0.6), front)).mul(mix(float(2.6), float(2.2), front)), across.sub(mix(float(0.05), float(0.12), front)).mul(0.62)).length().toVar(), ring = hill(spot.sub(0.2).div(0.045) as unknown as Float), pupil = smoothstep(0.13, 0.08, spot), border = smoothstep(0.72, 1, across.abs().max(along.mul(front))).toVar();
      leaf.assign(mix(mix(colour(C.wing), colour(C.down), smoothstep(0.35, 0, along)), colour(C.deep), border.mul(0.7).max(pupil.mul(0.85)).max(smoothstep(0.55, 0.95, along).mul(vMore.y).mul(0.35))));
      leaf.assign(mix(leaf, colour(C.vein), ice.mul(0.4).mul(border.oneMinus())));
      leaf.assign(mix(leaf, colour(C.eye), ring.mul(0.8)));
      leaf.assign(mix(leaf, colour(C.down), isCrest.mul(0.9)));
      // Light runs out from the body when it answers, and the ice keeps glowing while it rests.
      const runs = hill(far.sub(since.mul(0.62)).div(0.16) as unknown as Float).mul(smoothstep(3, 1.6, since)).toVar();
      light.assign(mix(colour(C.glow), colour(C.eye), ring).mul(isWing).mul(ice.mul(0.75).add(ring.mul(1.1)).add(0.05)).mul(night.mul(0.8).add(0.1)).mul(glows.mul(0.52).mul(slow).add(runs.mul(1.5))));
      light.addAssign(colour(C.glow).mul(isTuft.mul(along).mul(0.13).add(isCrest.mul(0.25))).mul(night).mul(glows));
      limbs.assign(colour(C.body).mul(0.7));
      rim.assign(colour(C.deep).mul(0.6));
      film.assign(0.9);
    }
    // Feelers are combs, not leaves.
    if (who === 'frostwing') Discard(isCrest.greaterThan(0.5).and(across.abs().greaterThan(0.1)).and(sin(along.mul(110).add(across.abs().mul(5))).greaterThan(-0.15)));
    coat.mulAssign(fine.b.mul(0.3).add(0.85));
    const feather = mix(coat.mul(0.64), coat.mul(1.1), along).mul(vMore.w.mul(0.24).add(0.88)).toVar(), thin = isWing.add(isRibbon).add(isCrest).toVar();
    const eye = eyeball(p, MIGRANT_EYES[who].at, MIGRANT_EYES[who].radius, vLook.x as unknown as Float, rim as unknown as Vec3, coat.mul(0.6) as unknown as Vec3);
    const base = coat.mul(who === 'keeper' ? 0.9 : 0.55).mul(isSkin).add(feather.mul(isTuft)).add(leaf.mul(thin.add(isMound))).add(eye.colour.mul(isEye)).add(limbs.mul(isLimb)).toVar();
    outFilm.assign(feather.mul(isTuft).mul(along.mul(0.55).add(0.12)).add(leaf.mul(film).mul(thin)));
    outGlow.assign(light.add(vec3(0.9, 1, 0.95).mul(eye.spark).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.14))));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(0.5).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.85), float(0.55), wetness), float(0.04), isEye.mul(eye.lid.oneMinus())));
    return vec4(base.mul(mix(shade.mul(0.8).add(0.2), float(1), isEye.max(thin))).mul(wetness.mul(0.15).oneMinus()), 1);
  })();
  const kindOf = vPart.x, flat = only(kindOf, MIGRANT.tuft).add(only(kindOf, MIGRANT.wing)).add(only(kindOf, MIGRANT.ribbon)).add(only(kindOf, MIGRANT.crest));
  m.normalNode = towardsEye(vNormal, flat as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = mix(float(1), vPart.w, only(kindOf, MIGRANT.skin).add(only(kindOf, MIGRANT.mound)));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.85, 0.8, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
