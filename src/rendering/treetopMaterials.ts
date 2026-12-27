// Down, sails and leaf-like tails of the two animals that live only in the crown of the great fan tree.
import { DoubleSide } from 'three/webgpu';
import { cos, float, Fn, fwidth, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { NOD_EYES, NOD_EYES_RADIUS, NODDLING } from '../wildlife/noddlingShape.ts';
import { SAIL_EYES, SAIL_EYES_RADIUS, SAIL_NECK, SAILKIN } from '../wildlife/sailkinShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, rotate, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const K = CONFIG.wildlife.sailkins, N = CONFIG.wildlife.noddlings;

/** Turns `v` by a nod and then sideways. */
const spin = (v: Vec3, yaw: Float, nod: Float): Vec3 => {
  const c = cos(nod), s = sin(nod), y = v.y.mul(c).sub(v.z.mul(s)), z = v.y.mul(s).add(v.z.mul(c)), c2 = cos(yaw), s2 = sin(yaw);
  return vec3(v.x.mul(c2).add(z.mul(s2)), y, z.mul(c2).sub(v.x.mul(s2))) as unknown as Vec3;
};

/** Almost black, with a warm rim and a spark of sky. `close`: how far the lids are shut. */
const eyeball = (p: Vec3, at: readonly number[], radius: number, close: Float, rim: Vec3, skin: Vec3): { colour: Vec3; spark: Float; lid: Float } => {
  const side = p.x.sign(), o = vec3(p.x.sub(side.mul(at[0])), p.y.sub(at[1]), p.z.sub(at[2])).div(radius).toVar(), ring = o.sub(vec3(side.mul(0.42), 0.02, -0.9)).length().toVar();
  const spark = smoothstep(0.26, 0.14, o.sub(vec3(side.mul(0.42).sub(0.3), 0.4, -0.84)).length()).add(smoothstep(0.13, 0.06, o.sub(vec3(side.mul(0.42).add(0.28), -0.3, -0.88)).length()).mul(0.45)).toVar();
  const lid = smoothstep(-0.06, 0.06, o.y.sub(close.mul(-1.4).add(0.98))).max(smoothstep(-0.06, 0.06, close.mul(0.6).sub(1).sub(o.y))).toVar(), seam = smoothstep(0.12, 0.04, o.y.add(0.42).sub(o.x.mul(o.x).mul(0.3)).abs()).mul(smoothstep(0.8, 1, close));
  return { colour: mix(mix(vec3(0.007, 0.006, 0.01), rim, smoothstep(0.62, 0.95, ring)), skin.mul(seam.mul(-0.75).add(1)), lid) as unknown as Vec3, spark: spark.mul(lid.oneMinus()) as unknown as Float, lid };
};

export const createSailkinMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'sailkin';
  const vNormal = passed('vec3', 'vSailNormal'), vPart = passed('vec4', 'vSailPart'), vRest = passed('vec3', 'vSailRest'), vLook = passed('vec4', 'vSailLook'), vChance = passed('float', 'vSailChance');
  m.positionNode = Fn(() => {
    // iPose: how far the sail is open, head turned and nodding, how hard it beats. iLook: lids, glow, chance, swing of the tail.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry;
    const p = rest.toVar(), n = attr('normal', 'vec3').toVar(), kind = part.x, open = pose.x, id = look.z.mul(31).toVar(), isSail = only(kind, SAILKIN.sail).toVar(), isPaw = only(kind, SAILKIN.paw).toVar(), isTail = only(kind, SAILKIN.tail).toVar(), isEar = only(kind, SAILKIN.ear).toVar();
    const wide = p.x.abs().mul(2).toVar(), held = isSail.add(isPaw).toVar();
    // In flight the air bows the sail, and its edge trembles. A beat runs outward through it.
    const beat = sin(time.mul(11).add(id).sub(wide.mul(1.7)).sub(p.z.mul(2))).mul(pose.w).mul(0.2).toVar(), belly = sin(part.y.mul(Math.PI)).mul(sin(part.z.mul(Math.PI))).mul(0.05).mul(isSail), rim = sin(time.mul(17).add(id).add(p.z.mul(26))).mul(part.z.pow(4)).mul(0.008).mul(isSail);
    const lift = wide.mul(wide).mul(beat.add(0.055)).add(belly).add(rim).mul(open).mul(held).toVar();
    n.addAssign(vec3(p.x.sign().mul(wide).mul(beat.add(0.055)).mul(-4), 0, cos(part.y.mul(Math.PI)).mul(sin(part.z.mul(Math.PI))).mul(-0.36)).mul(open).mul(isSail));
    p.y.addAssign(lift);
    // Folded, it lies around the body like a cloak, and the legs are drawn in.
    const fold = open.oneMinus().toVar(), round = wide.mul(1.9).min(1.75).toVar(), cloak = vec3(p.x.sign().mul(sin(round)).mul(0.088), cos(round).mul(0.082).sub(wide.mul(0.03)), p.z.mul(mix(float(0.82), float(0.62), wide)).add(0.02)).toVar();
    p.assign(mix(p, cloak, fold.mul(held)));
    n.assign(mix(n, vec3(p.x.sign().mul(sin(round)), cos(round), 0), fold.mul(held)));
    // The tail follows every bend, and hangs in a soft curve while it sits.
    const t = part.y.mul(isTail).toVar(), sway = look.w.mul(0.5).add(sin(time.mul(1.7).add(id).sub(t.mul(2.4))).mul(mix(float(0.1), float(0.05), open))).mul(t).mul(t).toVar();
    p.x.addAssign(sway);
    p.y.addAssign(t.mul(t).mul(mix(sin(time.mul(0.9).add(id)).mul(0.03).sub(0.12), sin(time.mul(2.3).add(id).sub(t.mul(3))).mul(0.05), open)));
    // The head turns on the neck, and the ears by themselves.
    const head = smoothstep(-0.17, -0.25, rest.z).mul(isSail.add(isPaw).oneMinus()).toVar(), neck = vec3(...SAIL_NECK), yaw = pose.y.mul(head) as unknown as Float, nod = pose.z.mul(head) as unknown as Float;
    p.addAssign(vec3(p.x.sign().mul(sin(time.mul(0.7).add(id.mul(1.3))).mul(0.012)), 0, open.mul(0.07).add(sin(time.mul(1.1).add(id)).mul(0.01))).mul(part.y).mul(isEar));
    p.assign(spin(p.sub(neck) as unknown as Vec3, yaw, nod).add(neck));
    n.assign(spin(n as unknown as Vec3, yaw, nod));
    // Breath and wind in the fur.
    p.addAssign(n.mul(only(kind, SAILKIN.tuft)).mul(part.y).mul(sin(time.mul(6).add(more.w.mul(40))).mul(wind.gust(place.xz).add(open.mul(0.5))).mul(0.006)));
    p.y.mulAssign(sin(time.mul(2.6).add(id)).mul(0.02).mul(held.oneMinus()).mul(isTail.oneMinus()).add(1));
    const world = rotate(n.normalize() as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(part); vRest.assign(rest); vLook.assign(look); vChance.assign(more.w);
    normalLocal.assign(world);
    return place.xyz.add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'sailFilm'), outGlow = property('vec3', 'sailGlow'), outRough = property('float', 'sailRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, who = vLook.z, isEye = only(kind, SAILKIN.eye).toVar(), isSail = only(kind, SAILKIN.sail).toVar(), isTail = only(kind, SAILKIN.tail).toVar(), isEar = only(kind, SAILKIN.ear).toVar(), isPaw = only(kind, SAILKIN.paw).toVar(), isDown = isEye.add(isSail).add(isTail).add(isEar).add(isPaw).oneMinus().toVar();
    const leaf = colour(K.leaf), deep = colour(K.deep), rim = colour(K.rim), fur = colour(K.fur), back = colour(K.back), glow = colour(K.glow);
    const wide = texture(noise, vec2(p.x.abs().mul(1.9).add(who.mul(5)), p.z.mul(1.9))).toVar(), fine = texture(noise, vec2(p.x.mul(9).add(who), p.z.mul(9).add(p.y.mul(7)))).toVar();
    // Pale below, green along the back with darker bands, and a pale mask around the eyes.
    const bands = smoothstep(0.35, 0.65, sin(p.z.mul(62).add(wide.r.mul(3))).mul(0.5).add(0.5)), over = smoothstep(-0.012, 0.03, p.y.add(wide.g.sub(0.5).mul(0.03))).mul(smoothstep(0.052, 0.09, vec3(p.x.abs().sub(0.045), p.y.sub(0.035), p.z.add(0.335)).length())).toVar();
    const down = mix(fur, mix(back, mix(back, fur, 0.4), bands.mul(0.55)), over).mul(fine.b.mul(0.35).add(0.82)).toVar(), nose = smoothstep(0.016, 0.01, vec3(p.x, p.y.sub(0.012), p.z.add(0.392)).length());
    const pelt = mix(mix(down.mul(0.62), mix(down, fur, 0.25).mul(1.1), along).mul(vChance.mul(0.24).add(0.88)), down.mul(0.55), only(kind, SAILKIN.skin)).toVar();
    pelt.assign(mix(pelt, vec3(0.03, 0.018, 0.02), nose));
    // Veins run out from the body and fork, like those of a leaf. The tail has one down the middle.
    const thread = (v: Float, width: number): Float => { const d = v.fract().sub(0.5).abs(); return smoothstep(float(width).add(fwidth(v).min(0.5)), float(width * 0.3), d).mul(smoothstep(0.9, 0.3, fwidth(v))) as unknown as Float; };
    const fan = along.mul(6).add(across.mul(across).mul(0.5)), ribs = thread(fan as unknown as Float, 0.07).max(thread(fan.mul(3).add(across.mul(1.4)) as unknown as Float, 0.1).mul(0.4)).mul(isSail), quill = smoothstep(0.16, 0.05, across.abs()).max(thread(along.mul(16).sub(across.abs().mul(1.6)) as unknown as Float, 0.1).mul(0.5)).mul(isTail), veins = ribs.max(quill).toVar();
    const edge = isSail.mul(smoothstep(0.8, 1, across)).add(isTail.mul(smoothstep(0.55, 1, across.abs()).mul(smoothstep(0.36, 0.5, along)))).toVar(), sheet = mix(mix(deep, leaf, smoothstep(0.1, 0.85, across.abs()).mul(0.7).add(wide.g.mul(0.35))), rim, edge.mul(0.8)).toVar();
    sheet.assign(mix(sheet, mix(leaf, fur, 0.45), veins.mul(0.45)));
    sheet.mulAssign(fine.b.mul(0.35).add(0.82));
    const ear = mix(down, mix(rim, colour(N.blush), 0.5), smoothstep(0.85, 0.3, across.abs()).mul(0.7)), paw = mix(down.mul(0.8), deep, along.mul(0.6));
    const eye = eyeball(p, SAIL_EYES, SAIL_EYES_RADIUS, vLook.x, rim.mul(0.5) as unknown as Vec3, down.mul(0.55) as unknown as Vec3);
    const thin = isSail.add(isTail).toVar(), base = pelt.mul(isDown).add(sheet.mul(thin)).add(ear.mul(isEar)).add(paw.mul(isPaw)).add(eye.colour.mul(isEye)).toVar();
    outFilm.assign(mix(leaf.mul(vec3(1.15, 1.4, 0.75)), rim.mul(1.4), edge).mul(veins.mul(-0.5).add(1)).mul(thin).add(ear.mul(vec3(1.2, 0.9, 0.7)).mul(isEar)).add(pelt.mul(isDown).mul(along).mul(0.4)));
    // At night its veins glow, and light runs outward while it calls.
    const night = atmosphere.stars.mul(K.nightGlow).toVar(), happy = vLook.y, dim = atmosphere.stars.mul(0.85).add(0.15), run = sin(across.abs().mul(5).sub(time.mul(1.6)).add(who.mul(9))).mul(0.4).add(0.6);
    outGlow.assign(mix(glow, rim, edge.mul(0.7)).mul(veins.mul(0.8).add(edge.mul(0.5)).add(0.05)).mul(thin).mul(night.mul(0.34).mul(run).add(happy.mul(dim).mul(0.75))));
    outGlow.addAssign(mix(glow, rim, 0.4).mul(isEar).mul(along).mul(night.mul(0.2).add(happy.mul(dim).mul(0.3))));
    outGlow.addAssign(vec3(0.9, 1, 0.95).mul(eye.spark).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.12)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(0.5).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.82), float(0.5), wetness.max(thin.mul(0.5))), float(0.05), isEye.mul(eye.lid.oneMinus())));
    return vec4(base.mul(mix(shade.mul(0.8).add(0.2), float(1), isEye.max(thin))), 1);
  })();
  const flat = only(vPart.x, SAILKIN.skin).add(only(vPart.x, SAILKIN.eye)).add(only(vPart.x, SAILKIN.paw)).oneMinus();
  m.normalNode = towardsEye(vNormal, flat as unknown as Float);
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.12));
  m.transmission = lightThrough(outFilm, 1.1, 1.2, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};

export const createNoddlingMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'noddling';
  const vNormal = passed('vec3', 'vNodNormal'), vPart = passed('vec4', 'vNodPart'), vRest = passed('vec3', 'vNodRest'), vLook = passed('vec4', 'vNodLook'), vMore = passed('vec4', 'vNodMore');
  m.positionNode = Fn(() => {
    // iPose: leaning to a side, head turned and nodding, taller. iLook: lids, fluffed up, glow, chance.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry;
    const p = rest.toVar(), n = attr('normal', 'vec3').toVar(), kind = part.x, id = look.w.mul(29).toVar(), isTuft = only(kind, NODDLING.tuft).toVar(), isTail = only(kind, NODDLING.tail).toVar(), isWing = only(kind, NODDLING.wing).toVar(), isFoot = only(kind, NODDLING.foot).toVar(), gust = wind.gust(place.xz).toVar();
    const head = smoothstep(0.42, 0.66, rest.y).mul(isWing.add(isTail).oneMinus()).toVar(), neck = vec3(0, 0.5, -0.02), yaw = pose.y.mul(head) as unknown as Float, nod = pose.z.mul(head) as unknown as Float;
    p.assign(spin(p.sub(neck) as unknown as Vec3, yaw, nod).add(neck));
    n.assign(spin(n as unknown as Vec3, yaw, nod));
    // Slow, deep breath. Pleased ones are twice as fluffy.
    const breath = sin(time.mul(1.25).add(id)).mul(0.016).add(look.y.mul(0.055)).toVar(), soft = isFoot.add(isTail).oneMinus();
    p.addAssign(p.sub(vec3(0, 0.4, 0)).mul(breath).mul(soft));
    p.addAssign(n.mul(isTuft).mul(part.y).mul(look.y.mul(0.085).add(more.x.mul(look.y).mul(0.06)).add(sin(time.mul(5).add(more.w.mul(40))).mul(gust).mul(0.014))));
    p.addAssign(vec3(more.x, 0.15, 0).mul(isWing).mul(part.y).mul(look.y.mul(0.09)));
    p.x.addAssign(isTail.mul(part.y).mul(part.y).mul(sin(time.mul(0.9).add(id)).mul(0.03).add(gust.mul(sin(time.mul(2.1).add(id))).mul(0.06)).sub(pose.x.mul(0.3))));
    p.assign(vec3(p.x.mul(pose.w.mul(-0.4).add(1)), p.y.mul(pose.w.mul(soft).add(1)), p.z.mul(pose.w.mul(-0.4).add(1))));
    // It leans over from its feet.
    const c = cos(pose.x), s = sin(pose.x), high = p.y.max(0).toVar(), tilt = (v: Vec3): Vec3 => vec3(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s)), v.z) as unknown as Vec3;
    p.assign(mix(p, tilt(p as unknown as Vec3), smoothstep(0, 0.25, high)));
    n.assign(tilt(n as unknown as Vec3).normalize());
    const world = rotate(n as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(part); vRest.assign(rest); vLook.assign(look); vMore.assign(more);
    normalLocal.assign(world);
    return place.xyz.add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'nodFilm'), outGlow = property('vec3', 'nodGlow'), outRough = property('float', 'nodRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, who = vLook.w, isEye = only(kind, NODDLING.eye).toVar(), isTuft = only(kind, NODDLING.tuft).toVar(), isSkin = only(kind, NODDLING.skin).toVar(), isWing = only(kind, NODDLING.wing).toVar(), isTail = only(kind, NODDLING.tail).toVar(), isFoot = only(kind, NODDLING.foot).toVar(), isBeak = only(kind, NODDLING.beak).toVar();
    const pale = colour(N.down), cap = colour(N.cap), wing = colour(N.wing), blush = colour(N.blush), amber = colour(N.amber), glow = colour(N.glow);
    const blotch = texture(noise, vec2(p.x.mul(0.9).add(who.mul(7)), p.z.mul(0.9).add(p.y.mul(0.6)))).toVar(), fine = texture(noise, vec2(p.x.mul(3).add(p.z.mul(2)), p.y.mul(3.4))).toVar();
    // A cap from the forehead over the back, pale cheeks and belly, and a blush below the eyes.
    const over = smoothstep(-0.08, 0.1, p.z.add(p.y.sub(0.72).mul(0.62)).add(blotch.r.sub(0.5).mul(0.22))).toVar(), stripe = smoothstep(0.075, 0.035, p.x.abs().sub(NOD_EYES[0]).abs()).mul(smoothstep(-0.05, -0.2, p.z)).mul(smoothstep(0.68, 0.74, p.y));
    const tone = mix(cap, mix(cap, amber, 0.35), smoothstep(0.5, 0.8, who)), down = mix(pale, tone, over.max(stripe.mul(0.75))).toVar();
    down.assign(mix(down, blush, smoothstep(0.12, 0.03, vec3(p.x.abs().sub(0.2), p.y.sub(0.56), p.z.add(0.27)).length()).mul(0.55)));
    down.mulAssign(fine.b.mul(0.32).add(0.84));
    const feather = mix(down.mul(0.66), mix(down, pale, 0.25).mul(1.08), along).mul(vMore.w.mul(0.22).add(0.88)).toVar();
    const quill = smoothstep(0.2, 0.05, across.abs()), ribs = sin(along.mul(58).add(across.abs().mul(9))).mul(0.09).add(0.95), leaf = mix(mix(wing.mul(0.7), wing, vMore.y), mix(wing, amber, 0.75), smoothstep(0.55, 1, along.max(across.abs().mul(0.8)))).mul(ribs).mul(quill.mul(0.3).add(1)).toVar();
    const eye = eyeball(p, NOD_EYES, NOD_EYES_RADIUS, vLook.x, mix(amber, blush, 0.4).mul(0.6) as unknown as Vec3, down.mul(0.6) as unknown as Vec3), thin = isWing.add(isTail).toVar();
    const base = down.mul(0.5).mul(isSkin).add(feather.mul(isTuft)).add(leaf.mul(thin)).add(eye.colour.mul(isEye)).add(amber.mul(0.5).mul(isFoot)).add(mix(amber, blush, along).mul(0.75).mul(isBeak)).toVar();
    outFilm.assign(feather.mul(isTuft).mul(along.mul(0.55).add(0.12)).add(leaf.mul(vec3(1.2, 1.35, 0.8)).mul(isTail)));
    // By night a soft light sits in the tips of their down. It swells while they sing.
    const night = atmosphere.stars.mul(N.nightGlow).toVar(), sings = vLook.z, dim = atmosphere.stars.mul(0.85).add(0.15), breast = smoothstep(0.1, -0.25, p.z).mul(smoothstep(0.1, 0.35, p.y)).mul(smoothstep(0.75, 0.5, p.y)).toVar();
    outGlow.assign(mix(glow, feather, 0.35).mul(isTuft).mul(along.mul(along)).mul(night.mul(0.11).mul(vMore.w.mul(0.8).add(0.4)).add(sings.mul(dim).mul(breast.mul(0.8).add(0.2)).mul(0.62))));
    outGlow.addAssign(mix(glow, amber, along).mul(thin).mul(quill.mul(0.6).add(along.mul(0.4))).mul(night.mul(0.22).add(sings.mul(dim).mul(0.3))));
    outGlow.addAssign(vec3(0.9, 1, 0.95).mul(eye.spark).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.12)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(0.5).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.85), float(0.55), wetness), float(0.04), isEye.mul(eye.lid.oneMinus())));
    return vec4(base.mul(mix(shade.mul(0.8).add(0.2), float(1), isEye.max(thin))).mul(wetness.mul(0.2).oneMinus()), 1);
  })();
  const flat = step(0.5, vPart.x).mul(step(vPart.x, float(2.5))).add(only(vPart.x, NODDLING.tail));
  m.normalNode = towardsEye(vNormal, flat as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = mix(vPart.w, float(1), step(0.5, vPart.x));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.8, 0.8, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
