import { DoubleSide } from 'three/webgpu';
import { cos, cross, dot, float, Fn, max, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { CLOUDWING, CLOUDWING_EYE, EYE_RADIUS, LEG, NECK, STANCE, WINGS } from '../wildlife/cloudwingShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, eyeball, lightThrough, only, passed, rotate, spin, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const C = CONFIG.wildlife.cloudwings, L = C.colours;

/** White feathers that let light through, and wings that fold. At night their edges, the crest and the ribbons shine softly. */
export const createCloudwingMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'cloudwing';
  const vNormal = passed('vec3', 'vCloudwingNormal'), vPart = passed('vec4', 'vCloudwingPart'), vRest = passed('vec3', 'vCloudwingRest'), vLook = passed('vec3', 'vCloudwingLook');
  m.positionNode = Fn(() => {
    // iPose: wing beat (radians), how hard it works, how far the wings are open, how upright it stands. iLook: head turned and nodding, lids, glow. iMore: turn of its way, bow, chance, how hard it brakes.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), own = attr('iMore', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry, kind = part.x, along = part.y;
    const isNeck = only(kind, CLOUDWING.neck).toVar(), isWing = only(kind, CLOUDWING.wing).toVar(), isLeg = only(kind, CLOUDWING.leg).toVar(), isRibbon = only(kind, CLOUDWING.ribbon).toVar(), isCrest = only(kind, CLOUDWING.crest).toVar(), onHead = only(kind, CLOUDWING.head).add(only(kind, CLOUDWING.eye)).add(isCrest).toVar(), isBody = only(kind, CLOUDWING.body).toVar();
    const beat = pose.x, effort = pose.y, open = pose.z, stands = pose.w, id = own.z.mul(37).toVar(), gust = wind.gust(place.xz).toVar(), breath = sin(time.mul(1.7).add(id)).toVar();
    const lean = stands.mul(STANCE.lean).add(own.w.mul(0.5).mul(stands.oneMinus())).toVar(), hip = vec3(...STANCE.hip);
    /** Turns around the x axis: with a positive angle, the front goes up. */
    const pitch = (v: Vec3, a: Float): Vec3 => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))) as unknown as Vec3; };
    const leaned = (v: Vec3): Vec3 => pitch(v.sub(hip) as unknown as Vec3, lean as unknown as Float).add(hip) as unknown as Vec3;

    const body = leaned(rest.mul(vec3(breath.mul(0.018).add(1), breath.mul(0.012).add(1), 1)) as unknown as Vec3), bodyNormal = pitch(attr('normal', 'vec3'), lean as unknown as Float);

    // The neck: a curve through four points, which bow and turn with the head.
    const bow = own.y.mul(stands).toVar(), aside = look.x, K = NECK.flies.map((f, i) => mix(vec3(...f), vec3(...NECK.stands[i]), stands).toVar());
    K[3].addAssign(vec3(sin(aside).mul(-0.16), breath.mul(0.006).sub(bow.mul(0.62)), cos(aside).oneMinus().mul(0.2).sub(bow.mul(0.26))).mul(stands.mul(0.8).add(0.2)));
    K[2].addAssign(vec3(sin(aside).mul(-0.06), bow.mul(-0.12), bow.mul(-0.2)).mul(stands));
    K[1].y.addAssign(bow.mul(0.12).mul(stands));
    K[0].assign(mix(K[0], leaned(vec3(...NECK.flies[0]) as unknown as Vec3), stands));
    const t = mix(along, float(1), onHead).toVar(), u = t.oneMinus().toVar(), middle = K[0].mul(u.mul(u).mul(u)).add(K[1].mul(u.mul(u).mul(t).mul(3))).add(K[2].mul(u.mul(t).mul(t).mul(3))).add(K[3].mul(t.mul(t).mul(t))).toVar();
    const way = K[1].sub(K[0]).mul(u.mul(u)).add(K[2].sub(K[1]).mul(u.mul(t).mul(2))).add(K[3].sub(K[2]).mul(t.mul(t))).normalize().toVar(), right = cross(way, vec3(0, 1, 0.12)).normalize().toVar(), above = cross(right, way).toVar();
    const ring = right.mul(cos(part.z)).add(above.mul(sin(part.z))).toVar(), neck = middle.add(ring.mul(more.x));
    // The head stays level, whatever the neck does.
    const nod = look.y.sub(bow.mul(0.75)).add(stands.mul(0.06)) as unknown as Float, held = rest.add(vec3(more.x.mul(0.014), breath.mul(0.006), 0).mul(isCrest).mul(along)).add(vec3(0, sin(time.mul(5).add(id)).mul(gust).mul(0.02), 0).mul(isCrest).mul(along.mul(along)));
    const face = middle.add(spin(held as unknown as Vec3, aside as unknown as Float, nod)), faceNormal = spin(attr('normal', 'vec3'), aside as unknown as Float, nod);

    // Wings. Open, each point follows the beat a little later the further out it is. Folded, they lie along the back, the small pair below the large one.
    const side = more.x, pair = more.y, root = mix(vec3(...WINGS[0].root), vec3(...WINGS[1].root), pair).toVar(), half = mix(float(WINGS[0].half), float(WINGS[1].half), pair).toVar(), long = mix(float(WINGS[0].folded), float(WINGS[1].folded), pair);
    const s = along, late = beat.sub(pair.mul(0.85)).toVar(), swing = effort.mul(0.62).add(0.035).toVar();
    // The mean angle up to this point, and the angle right here.
    const mean = float(0.13).sub(pair.mul(0.05)).sub(s.mul(0.1)).add(sin(late).mul(swing).mul(0.75)).add(sin(late.sub(1.1)).mul(swing).mul(s).mul(0.75)).add(own.w.mul(0.16)).add(sin(time.mul(2.3).add(id).add(s.mul(3))).mul(0.012).mul(gust)).toVar(), here = mean.add(s.mul(-0.1)).add(sin(late.sub(1.1)).mul(swing).mul(s).mul(0.75)).toVar();
    const r = rest.x.abs(), flown = vec3(side.mul(root.x.add(r.mul(cos(mean)))), root.y.add(r.mul(sin(mean))).add(rest.y).add(part.z.mul(s).mul(cos(late.sub(0.5))).mul(swing).mul(-0.07)), root.z.add(rest.z)).toVar();
    const tuck = sin(s.mul(0.8).add(0.17).mul(3.1416)).max(0).toVar(), folded = vec3(side.mul(root.x.add(0.052).add(tuck.mul(0.018)).sub(s.mul(0.085)).sub(pair.mul(0.012))), root.y.add(0.045).sub(part.z.mul(tuck).mul(0.19)).add(s.mul(0.035)).sub(pair.mul(0.03)), root.z.add(s.mul(long)).add(0.01)).toVar();
    // They open from the shoulder outward, and a gust lifts them while it stands.
    const wide = smoothstep(s.mul(0.35), s.mul(0.35).add(0.65), open).toVar(), wing = leaned(mix(folded, flown, wide) as unknown as Vec3), wingNormal = pitch(mix(vec3(side.mul(0.9), 0.4, -0.1), vec3(side.mul(sin(here)).negate(), cos(here), 0.06), wide).normalize() as unknown as Vec3, lean as unknown as Float);

    // Legs trail behind in flight, and come down in time for the ground.
    const swung = stands.oneMinus().mul(1.38).add(own.w.mul(-0.5).mul(stands.oneMinus())).negate() as unknown as Float, leg = pitch(more.yzw as unknown as Vec3, swung).add(vec3(side.mul(LEG.hip[0]), LEG.hip[1], LEG.hip[2])), legNormal = pitch(attr('normal', 'vec3'), swung);

    // Ribbons wave along their way behind it. While it stands, they hang down and come to lie on the ground.
    const far = along.mul(more.x).toVar(), wave = time.mul(2.6).sub(far.mul(3.4)).add(more.z.mul(1.7)).add(id).toVar(), ends = along.mul(0.085).add(0.012);
    const streams = vec3(more.z.mul(far.mul(0.1).add(0.03)).add(own.x.mul(far).mul(far).mul(0.5)).add(sin(wave.mul(0.7)).mul(ends)), sin(wave).mul(ends).add(0.035), far.add(0.32)), hangs = vec3(more.z.mul(far.mul(0.12).add(0.03)).add(sin(wave.mul(0.5)).mul(ends).mul(0.5)), max(far.mul(-0.95).sub(0.02), float(0.03 - STANCE.high)).add(sin(wave.mul(0.8)).mul(gust.mul(0.02))).add(smoothstep(0.6, 1.3, far).mul(sin(wave.mul(0.6)).mul(0.5).add(0.5)).mul(0.02)), far.mul(0.55).add(0.3).add(smoothstep(0.5, 1.4, far).mul(0.3)));
    const ribbon = mix(streams, hangs, stands).add(vec3(part.z.mul(more.y), 0, 0)), ribbonNormal = mix(vec3(0, 1, cos(wave).mul(0.3)), vec3(0, 0.55, 0.83), stands).normalize();

    const p = body.mul(isBody).add(neck.mul(isNeck)).add(face.mul(onHead)).add(wing.mul(isWing)).add(leg.mul(isLeg)).add(ribbon.mul(isRibbon)).toVar(), n = bodyNormal.mul(isBody).add(ring.mul(isNeck)).add(faceNormal.mul(onHead)).add(wingNormal.mul(isWing)).add(legNormal.mul(isLeg)).add(ribbonNormal.mul(isRibbon)).toVar();
    // A beat lifts the body a little, and lets it sink again.
    p.y.addAssign(sin(beat.add(2.6)).mul(effort).mul(0.045).mul(stands.oneMinus()).add(stands.mul(STANCE.high)));
    const world = rotate(n as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(vec4(part.xyz, mix(part.w, mix(float(1), pair.mul(-0.2).add(0.92), wide.oneMinus()), isWing))); vRest.assign(mix(rest, vec3(side, pair, half), isWing)); vLook.assign(vec3(look.z, look.w, own.z));
    normalLocal.assign(world);
    return place.xyz.add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'cloudwingFilm'), outGlow = property('vec3', 'cloudwingGlow'), outRough = property('float', 'cloudwingRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, isWing = only(kind, CLOUDWING.wing).toVar(), isHead = only(kind, CLOUDWING.head).toVar(), isEye = only(kind, CLOUDWING.eye).toVar(), isLeg = only(kind, CLOUDWING.leg).toVar(), isRibbon = only(kind, CLOUDWING.ribbon).toVar(), isCrest = only(kind, CLOUDWING.crest).toVar(), isNeck = only(kind, CLOUDWING.neck).toVar(), isBody = only(kind, CLOUDWING.body).toVar();
    const white = colour(L.white), dusk = colour(L.shade), rose = colour(L.rose), violet = colour(L.violet), beak = colour(L.beak), legs = colour(L.legs), glow = colour(L.glow);
    const grain = texture(noise, mix(vec2(p.x.mul(2).add(p.z.mul(3)), p.y.mul(3)), vec2(along.mul(1.3), across.mul(0.35).add(p.y.mul(0.5))), isWing)).toVar(), pair = p.y;
    // Long feathers side by side, each with a fine quill. Toward the tips they turn rose, then violet.
    const feather = along.mul(pair.mul(-4).add(11)).toVar(), quill = smoothstep(0.1, 0.03, feather.fract().sub(0.5).abs()).mul(smoothstep(0.25, 0.5, across)).toVar(), gap = smoothstep(0.42, 0.5, feather.fract().sub(0.5).abs()).mul(smoothstep(0.3, 0.8, across)).toVar(), tips = smoothstep(0.5, 1, along.mul(0.75).add(across.mul(0.38)).add(grain.r.sub(0.5).mul(0.25))).toVar();
    const plume = mix(mix(white, rose, tips), violet, smoothstep(0.55, 1, tips)).mul(gap.mul(-0.3).add(1)).mul(quill.mul(-0.1).add(1)).toVar();
    const coat = mix(white, dusk, smoothstep(0.45, 0.75, grain.g).mul(0.35)).toVar(), mask = smoothstep(-0.062, -0.085, p.z).toVar(), face = mix(coat, beak, mask).mul(smoothstep(-0.2, -0.1, p.z).mul(0.5).add(0.5)).toVar();
    // A rose stripe runs from the beak past the eye.
    face.assign(mix(face, rose, smoothstep(0.012, 0.004, p.y.sub(0.012).sub(p.z.mul(0.1)).abs()).mul(mask.oneMinus()).mul(0.55)));
    const eye = eyeball(p as unknown as Vec3, CLOUDWING_EYE, EYE_RADIUS, vLook.x as unknown as Float, beak.mul(0.4) as unknown as Vec3, dusk), ribbon = mix(white, mix(rose, violet, smoothstep(0.45, 1, along)), smoothstep(0.1, 0.75, along)), crest = mix(white, glow, smoothstep(0.3, 1, along));
    const base = coat.mul(isBody.add(isNeck)).add(face.mul(isHead)).add(eye.colour.mul(isEye)).add(plume.mul(isWing)).add(legs.mul(isLeg)).add(ribbon.mul(isRibbon)).add(crest.mul(isCrest)).toVar(), thin = isWing.add(isRibbon).add(isCrest).toVar();
    outFilm.assign(base.mul(thin).mul(1.1));
    const night = atmosphere.stars.toVar(), pleased = vLook.y, breath = sin(time.mul(0.7).add(vLook.z.mul(20))).mul(0.15).add(0.85), power = night.mul(C.nightGlow).mul(breath).add(pleased.mul(night.mul(0.7).add(0.12))).toVar();
    const edge = smoothstep(0.72, 1, across).mul(0.5).add(tips.mul(0.5)).add(quill.mul(0.35)).mul(isWing);
    outGlow.assign(mix(glow, violet, tips.mul(0.5)).mul(edge).mul(power));
    outGlow.addAssign(glow.mul(isCrest).mul(along.mul(along)).mul(power.mul(1.8)).add(mix(glow, rose, along).mul(isRibbon).mul(smoothstep(0, 1, along).mul(0.5).add(0.12)).mul(power)));
    outGlow.addAssign(white.mul(isBody.add(isNeck).add(isHead)).mul(night.mul(0.035)));
    outGlow.addAssign(vec3(0.9, 1, 1).mul(eye.spark).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.1)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(dot(vNormal, vec3(0, 0.5, 0)).add(0.5)).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.75), float(0.5), wetness), float(0.06), isEye));
    return vec4(base.mul(shade.mul(0.6).add(0.4)), 1);
  })();
  m.normalNode = towardsEye(vNormal, step(CLOUDWING.wing - 0.5, vPart.x).mul(only(vPart.x, CLOUDWING.leg).oneMinus()) as unknown as Float);
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.8, 0.5, 0.16);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
