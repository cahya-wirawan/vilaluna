import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { DoubleSide } from 'three/webgpu';
import { cos, dot, float, Fn, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { CORE, EYES, EYES_RADIUS, TUMBLER } from '../wildlife/tumblerShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, rotate, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const T = CONFIG.wildlife.tumblers;

/** Down and feathers around a small body that can roll itself into a ball. */
export const createTumblerMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'tumbler';
  const vNormal = passed('vec3', 'vTumblerNormal'), vPart = passed('vec4', 'vTumblerPart'), vRest = passed('vec3', 'vTumblerRest'), vLook = passed('vec4', 'vTumblerLook'), vChance = passed('float', 'vTumblerChance');
  m.positionNode = Fn(() => {
    // iPose: rolled up, stretch, head turned and nodding. iLook: lids, fluffed up, glow, chance.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry, kind = part.x, along = part.y;
    const p = rest.toVar(), n = attr('normal', 'vec3').toVar(), curl = pose.x, isTuft = only(kind, TUMBLER.tuft).toVar(), isEar = only(kind, TUMBLER.ear).toVar(), head = smoothstep(0.5, 0.72, rest.y).mul(only(kind, TUMBLER.foot).oneMinus()).toVar(), id = look.w.mul(29).toVar();
    // Ears swing after the hop, and turn by themselves now and then.
    const bend = along.mul(along).mul(isEar).toVar(), gust = wind.gust(place.xz).toVar();
    p.z.addAssign(bend.mul(pose.y.mul(0.9).add(sin(time.mul(1.3).add(id)).mul(0.05)).add(sin(time.mul(7).add(id).add(more.w.mul(3))).mul(gust).mul(0.04))));
    p.x.addAssign(bend.mul(sin(time.mul(0.8).add(id.mul(1.7)).add(rest.x.sign())).mul(0.06)));
    p.y.subAssign(bend.mul(pose.y.abs().mul(0.35)));
    // The head turns on the body.
    const spin = (v: Vec3, yaw: Float, nod: Float): Vec3 => { const c = cos(nod), s = sin(nod), y = v.y.mul(c).sub(v.z.mul(s)), z = v.y.mul(s).add(v.z.mul(c)), c2 = cos(yaw), s2 = sin(yaw); return vec3(v.x.mul(c2).add(z.mul(s2)), y, z.mul(c2).sub(v.x.mul(s2))) as unknown as Vec3; };
    const neck = vec3(0, 0.56, -0.02), yaw = pose.z.mul(head) as unknown as Float, nod = pose.w.mul(head) as unknown as Float;
    p.assign(spin(p.sub(neck) as unknown as Vec3, yaw, nod).add(neck));
    n.assign(spin(n as unknown as Vec3, yaw, nod));
    // Breathing, and feathers that stand up when it is pleased.
    const breath = sin(time.mul(2.1).add(id)).mul(0.012).add(look.y.mul(0.05)), out = p.sub(vec3(0, 0.42, 0)).toVar();
    p.addAssign(out.mul(breath).mul(step(0.12, rest.y)));
    p.addAssign(n.mul(isTuft).mul(along).mul(look.y.mul(0.075).add(sin(time.mul(5).add(more.w.mul(40))).mul(gust).mul(0.014))));
    p.assign(vec3(p.x.mul(pose.y.mul(-0.5).add(1)), p.y.mul(pose.y.add(1)), p.z.mul(pose.y.mul(-0.4).add(1))));
    // Into the ball: feet and face first, then the rest closes over them.
    const early = step(2.5, kind), share = smoothstep(0, 1, curl.mul(1.25).sub(early.oneMinus().mul(0.25))).toVar(), home = more.xyz.toVar();
    p.assign(mix(p.sub(vec3(...CORE)), home, share));
    n.assign(mix(n, home.normalize(), share).normalize());
    const world = rotate(n as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(part); vRest.assign(rest); vLook.assign(look); vChance.assign(more.w);
    normalLocal.assign(world);
    return place.xyz.add(vec3(0, CORE[1], 0).mul(place.w)).add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'tumblerFilm'), outGlow = property('vec3', 'tumblerGlow'), outRough = property('float', 'tumblerRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, who = vLook.w, isEye = only(kind, TUMBLER.eye).toVar(), isEar = only(kind, TUMBLER.ear).toVar(), isTuft = only(kind, TUMBLER.tuft).toVar(), isSkin = only(kind, TUMBLER.skin).toVar(), isFoot = only(kind, TUMBLER.foot).toVar();
    const cream = colour(T.cream), sage = colour(T.sage), teal = colour(T.teal), amber = colour(T.amber), coral = colour(T.coral), glow = colour(T.glow);
    const blotch = texture(noise, vec2(p.x.mul(0.8).add(who.mul(7)), p.z.mul(0.8).add(p.y.mul(0.5)))).toVar(), fine = texture(noise, vec2(p.x.mul(3).add(p.z.mul(2)), p.y.mul(3.4))).toVar();
    // Cream in front and below, sage or teal over the back, a warm blush on the cheeks.
    const dark = mix(sage, teal, smoothstep(0.55, 0.85, who)), warm = mix(sage, mix(amber, cream, 0.45), step(who, 0.3)), over = smoothstep(-0.16, 0.16, p.z.add(p.y.sub(0.55).mul(0.22)).add(blotch.r.sub(0.5).mul(0.55))).toVar();
    const down = mix(cream, mix(dark, warm, step(who, 0.3)), over).toVar(), cheek = smoothstep(0.13, 0.03, vec3(p.x.abs().sub(0.17), p.y.sub(0.645), p.z.add(0.3)).length());
    down.assign(mix(down, coral.mul(1.05), cheek.mul(0.5)));
    down.mulAssign(fine.b.mul(0.35).add(0.82));
    const skin = down.mul(vec3(0.5, 0.47, 0.44)).toVar(), nose = smoothstep(0.028, 0.02, vec3(p.x, p.y.sub(0.682).mul(1.3), p.z.add(0.392)).length());
    skin.assign(mix(skin, vec3(0.03, 0.018, 0.02), nose));
    const feather = mix(down.mul(0.62), mix(down, cream, 0.22).mul(1.08), along).mul(vChance.mul(0.22).add(0.88)).toVar();
    const quill = smoothstep(0.24, 0.04, across.abs()), ear = mix(mix(down, amber, 0.55), coral, smoothstep(0.35, 1, along)).mul(quill.mul(-0.22).add(1)).mul(sin(along.mul(60).add(across.abs().mul(9))).mul(0.09).add(0.95));
    const paw = mix(amber.mul(0.42), coral.mul(0.5), along).mul(fine.g.mul(0.5).add(0.7));

    // Eyes: almost black, with a warm rim and a spark of sky in them. Lids close from above and below.
    const o = vec3(p.x.sub(p.x.sign().mul(EYES[0])), p.y.sub(EYES[1]), p.z.sub(EYES[2])).div(EYES_RADIUS).toVar(), facing = vec3(p.x.sign().mul(0.42), 0.02, -0.9), ring = o.sub(facing).length().toVar();
    const spark = smoothstep(0.24, 0.13, o.sub(vec3(p.x.sign().mul(0.42).sub(0.3), 0.4, -0.84)).length()).add(smoothstep(0.13, 0.06, o.sub(vec3(p.x.sign().mul(0.42).add(0.28), -0.3, -0.88)).length()).mul(0.45)).toVar();
    const ball = mix(vec3(0.007, 0.006, 0.01), mix(amber, coral, 0.4).mul(0.55), smoothstep(0.62, 0.95, ring)), close = vLook.x, lid = smoothstep(-0.06, 0.06, o.y.sub(close.mul(-1.35).add(0.98))).max(smoothstep(-0.06, 0.06, close.mul(0.62).sub(1).sub(o.y))).toVar();
    const eye = mix(ball, down.mul(0.5), lid);

    if (wildlifeDetail) {
      // Down and feather barbs are attached to the resting body, never to the world.
      skin.mulAssign(fibres(p.x.mul(230).add(p.z.mul(84)), p.y.mul(95)).mul(nose.oneMinus()).mul(0.14).add(1));
      feather.mulAssign(fibres(across.mul(100), along.mul(70)).mul(0.16).add(1));
    }
    const base = skin.mul(isSkin).add(feather.mul(isTuft)).add(ear.mul(isEar)).add(paw.mul(isFoot)).add(eye.mul(isEye)).toVar();
    outFilm.assign(feather.mul(isTuft).mul(along.mul(0.55).add(0.12)).add(ear.mul(vec3(1.3, 0.95, 0.7)).mul(isEar)));
    const night = atmosphere.stars.mul(T.nightGlow).toVar(), happy = vLook.z, pulse = sin(time.mul(2.4).add(p.y.mul(7))).mul(0.25).add(0.75);
    outGlow.assign(mix(glow, feather, 0.35).mul(isTuft).mul(along.mul(along)).mul(night.mul(0.13).mul(vChance.mul(0.8).add(0.4)).add(happy.mul(pulse).mul(0.42).mul(atmosphere.stars.mul(0.8).add(0.2)))));
    outGlow.addAssign(mix(amber, coral, along).mul(isEar).mul(along).mul(night.mul(0.42).add(happy.mul(pulse).mul(0.6).mul(atmosphere.stars.mul(0.8).add(0.2)))));
    outGlow.addAssign(vec3(0.9, 1, 0.95).mul(spark).mul(lid.oneMinus()).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.1)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(dot(vNormal, vec3(0, 0.5, 0)).add(0.5)).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.85), float(0.55), wetness), float(0.04), isEye.mul(lid.oneMinus())));
    return vec4(base.mul(mix(float(1), shade.mul(0.8).add(0.2), isEye.oneMinus())).mul(wetness.mul(0.2).oneMinus()), 1);
  })();
  const thin = step(0.5, vPart.x).mul(step(vPart.x, float(2.5)));
  m.normalNode = towardsEye(vNormal, thin as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = mix(vPart.w, float(1), step(0.5, vPart.x));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.8, 0.8, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
