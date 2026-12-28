import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { DoubleSide, type UniformArrayNode } from 'three/webgpu';
import { cameraPosition, cos, cross, dot, float, Fn, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { EYE, EYE_RADIUS, joint, JOINT_COUNT, JOINTS, ROWS } from '../wildlife/striderBody.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, skinned, towardsEye, type Float } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const S = CONFIG.wildlife.striders, HEAD = JOINTS[joint('head')];

/** Feathered skin, plumes like reeds, and thin fans, in one material. `rows` is written by StriderPose. */
export const createStriderMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading, rows: UniformArrayNode<'vec4'>): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'strider';
  if (ROWS !== JOINT_COUNT * 3 + 1) throw new Error('rows per strider');
  const vNormal = passed('vec3', 'vStriderNormal'), vRest = passed('vec3', 'vStriderRest'), vUp = passed('vec3', 'vStriderUp'), vPart = passed('vec4', 'vStriderPart'), vFace = passed('vec4', 'vStriderFace'), vChance = passed('float', 'vStriderChance');
  m.positionNode = Fn(() => {
    const s = skinned(rows, ROWS), part = attr('aPart', 'vec4').toVar(), chance = attr('aMore', 'vec4').w.toVar(), flat = attr('normal', 'vec3'), n = s.vector(flat).normalize().toVar(), at = s.point(positionGeometry).toVar();
    const plume = only(part.x, 4).toVar(), crest = only(part.x, 5).toVar(), loose = part.y.mul(part.y).mul(plume).toVar();
    const gust = wind.gust(at.xz).toVar(), beat = sin(time.mul(chance.mul(0.7).add(1.5)).add(chance.mul(41)).add(part.y.mul(2.2))).toVar();
    at.xz.addAssign(wind.direction.mul(loose.mul(gust.mul(0.17).add(beat.mul(0.03).mul(gust.add(0.35))))));
    at.y.addAssign(loose.mul(beat.mul(0.022).add(gust.mul(0.05))));
    at.addAssign(n.mul(sin(time.mul(17).add(part.z.mul(9))).mul(part.y).mul(crest).mul(s.face.x).mul(0.007)));
    vNormal.assign(n); vRest.assign(positionGeometry); vUp.assign(flat); vPart.assign(part); vFace.assign(s.face); vChance.assign(chance);
    const thin = step(3.5, part.x);
    normalLocal.assign(n.mul(mix(float(1), step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1), thin)));
    return at;
  })();

  const outFilm = property('vec3', 'striderFilm'), outGlow = property('vec3', 'striderGlow'), outRough = property('float', 'striderRough'), outNormal = property('vec3', 'striderNormal');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, n = vUp.normalize().toVar(), voice = vFace.x;
    const isBody = only(kind, 0).toVar(), isLeg = only(kind, 1).toVar(), isThroat = only(kind, 2).toVar(), isEye = only(kind, 3).toVar(), isPlume = only(kind, 4).toVar(), isCrest = only(kind, 5).toVar();
    const wide = texture(noise, vec2(p.z.mul(0.9).add(p.x.mul(0.7)).add(vFace.z.mul(0.37)), p.y.mul(0.9).sub(p.x.mul(0.6)))).toVar(), round = n.x.mul(0.55).add(dot(n, vec3(0, 0.25, 0.3))).toVar(), fine = texture(noise, vec2(along.mul(2.6), round.mul(1.9))).toVar(), barb = texture(noise, vec2(p.y.mul(3.2).add(p.z.mul(2.1)), round.mul(3.7).add(p.z.mul(4.4)))).toVar();
    const back = colour(S.back), dusk = colour(S.dusk), pearl = colour(S.pearl), coral = colour(S.coral), amber = colour(S.amber), glow = colour(S.glow);

    // Trunk, neck and head: green above, pearl in front and below, with fine dark streaks where they meet.
    const side = dot(n, vec3(0, 0.62, 0.78)).add(wide.r.sub(0.5).mul(0.9)).toVar(), above = smoothstep(-0.42, 0.4, side).toVar();
    const skin = mix(pearl.mul(barb.b.mul(0.55).add(0.66)), mix(back, dusk, smoothstep(0.4, 0.75, wide.g)).mul(barb.g.mul(0.8).add(0.6)), above).toVar();
    const streak = smoothstep(0.5, 0.72, fine.b).mul(smoothstep(0.95, 0.35, side.add(0.25).abs())).mul(smoothstep(0.27, 0.36, along)).mul(smoothstep(0.86, 0.74, along));
    skin.assign(mix(skin, dusk, streak.mul(0.75)));
    // Face: a dark band through the eye, and a bill that turns from amber to dusk.
    const face = vec3(p.x.abs(), p.y, p.z).sub(vec3(...HEAD)).toVar(), headY = face.y, band = smoothstep(0.03, 0.012, headY.sub(EYE[1]).add(face.z.sub(EYE[2]).mul(-0.22)).abs()).mul(smoothstep(0.82, 0.835, along)).mul(smoothstep(0.95, 0.88, along));
    skin.assign(mix(skin, dusk.mul(0.55), band.mul(0.9)));
    const bill = smoothstep(0.885, 0.91, along).toVar(), slit = smoothstep(0.005, 0.002, headY.sub(face.z.add(0.1).mul(0.235)).add(0.006).abs()).mul(bill).mul(smoothstep(0.97, 0.94, along));
    skin.assign(mix(skin, mix(mix(dusk, back, 0.4), amber.mul(vec3(1, 0.78, 0.55)), smoothstep(0.92, 0.985, along)), bill));
    skin.mulAssign(slit.mul(0.7).oneMinus().mul(fine.a.mul(0.5).add(0.78)));

    // Legs: dusky, ringed with small plates, coral at the joints.
    const plates = sin(along.mul(150)).mul(0.5).add(0.5), joints = smoothstep(0.036, 0.004, along.sub(0.333).abs().min(along.sub(0.667).abs())).toVar();
    const shin = mix(back, colour(S.leg), smoothstep(0.1, 0.3, along)).mul(plates.mul(0.3).add(0.8)).toVar();
    shin.assign(mix(shin, coral.mul(vec3(0.72, 0.7, 0.7)), joints.mul(0.75)));
    shin.assign(mix(shin, pearl.mul(0.45), smoothstep(1.2, 2, along).mul(0.6)));

    // Eye: amber around a wide dark pupil. The lids close from above.
    const o = face.sub(vec3(...EYE)).div(EYE_RADIUS).toVar(), ring = o.sub(vec3(0.84, 0.06, -0.42)).length().toVar(), iris = mix(amber, amber.mul(vec3(0.4, 0.2, 0.1)), smoothstep(0.62, 0.86, ring)).mul(barb.a.mul(0.5).add(0.75));
    const ball = mix(vec3(0.004, 0.005, 0.006), iris, smoothstep(0.5, 0.56, ring).mul(smoothstep(0.94, 0.86, ring))), lid = smoothstep(-0.05, 0.05, o.y.sub(vFace.y.mul(-1.9).add(0.86))).toVar();
    const eye = mix(ball, dusk.mul(0.5), lid);

    // Plumes: a dark quill, reed green, and tips the colour of dry grass.
    const pale = step(1, vChance), luck = vChance.sub(pale), quill = smoothstep(0.32, 0.05, across.abs()), blade = mix(mix(dusk, colour(S.plume), smoothstep(0, 0.45, along)), colour(S.plumeTip), smoothstep(0.55, 1, along.add(luck.sub(0.5).mul(0.35)))).mul(luck.mul(0.45).add(0.72)).mul(quill.mul(0.28).oneMinus()).toVar();
    blade.assign(mix(blade, pearl.mul(luck.mul(0.3).add(0.74)), pale));

    if (wildlifeDetail) {
      const grain = fibres(across.mul(105), along.mul(55));
      blade.mulAssign(grain.mul(0.14).add(1));
      skin.mulAssign(fibres(p.y.mul(145).add(p.z.mul(65)), p.x.mul(92)).mul(bill.oneMinus()).mul(0.11).add(1));
      shin.mulAssign(fibres(along.mul(260), across.mul(20)).mul(0.10).add(1));
    }
    // Fans: thin skin between ribs, coral with an amber rim.
    const rib = cos(across.mul(37.7)).mul(0.5).add(0.5).toVar(), spots = smoothstep(0.16, 0.05, vec2(across.mul(6).add(0.5).fract().sub(0.5).mul(0.8), along.sub(0.8).mul(1.4)).length()).toVar();
    const fan = mix(mix(back, coral, smoothstep(0.02, 0.4, along)), mix(amber, pearl, 0.35), smoothstep(0.4, 0.95, along)).mul(rib.pow(3).mul(-0.35).add(1)).toVar(), edge = dot(vNormal.normalize(), cameraPosition.sub(positionWorld).normalize()).abs().oneMinus().toVar(), sac = mix(mix(amber, pearl, 0.45), coral.mul(0.75), edge.mul(0.85).add(sin(p.y.mul(420).add(p.z.mul(90))).mul(0.12))).toVar();

    const base = skin.mul(isBody).add(shin.mul(isLeg)).add(sac.mul(isThroat)).add(eye.mul(isEye)).add(blade.mul(isPlume)).add(fan.mul(isCrest)).toVar();
    outFilm.assign(blade.mul(vec3(1.35, 1.35, 0.6)).mul(along.mul(0.7).add(0.15)).mul(isPlume).add(fan.mul(vec3(1.6, 0.95, 0.6)).mul(isCrest)).add(sac.mul(isThroat).mul(0.7)));

    // Light of its own: rows of small lamps on the neck, the throat and the fans. All of them run with the voice.
    const night = atmosphere.stars.mul(S.nightGlow).toVar(), run = sin(along.mul(26).sub(time.mul(3.1))).mul(0.5).add(0.5), song = voice.mul(run.mul(0.7).add(0.3)).toVar();
    const lamp = (row: Float) => smoothstep(0.3, 0.12, vec2(along.mul(46).fract().sub(0.5), row).length()), rowOf = dot(n, vec3(0, -0.5, -0.6)).sub(0.3).mul(1.5) as unknown as Float;
    const lamps = lamp(rowOf).mul(isBody).mul(smoothstep(0.34, 0.4, along)).mul(smoothstep(0.82, 0.76, along)).toVar();
    base.assign(mix(base, glow.mul(0.6), lamps.mul(0.5)));
    outGlow.assign(glow.mul(lamps).mul(night.mul(0.55).add(song.mul(1.5))));
    outGlow.addAssign(glow.mul(joints).mul(isLeg).mul(night.mul(0.1).add(song.mul(0.12))));
    outGlow.addAssign(sac.mul(isThroat).mul(edge.mul(-0.75).add(1)).mul(night.mul(0.22).add(voice.mul(0.75)).add(0.02)));
    outGlow.addAssign(fan.mul(isCrest).mul(night.mul(0.12).add(song.mul(0.55))).add(amber.mul(spots).mul(isCrest).mul(night.mul(0.5).add(song.mul(1.3)))));
    outGlow.addAssign(glow.mul(isPlume).mul(pale.oneMinus()).mul(smoothstep(0.86, 1, along)).mul(night.mul(0.3).add(song.mul(0.25))));
    outGlow.addAssign(amber.mul(isEye).mul(lid.oneMinus()).mul(smoothstep(0.5, 0.6, ring)).mul(night.mul(0.12)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(vNormal.y.mul(0.5).add(0.5)).mul(CONFIG.waves.ground));

    outRough.assign(mix(mix(float(0.62), float(0.36), bill.mul(isBody).max(isLeg)), float(0.05), isEye.mul(lid.oneMinus())).mul(mix(float(1), float(0.6), wetness)));
    const bump = vec3(fine.r, wide.a, fine.g).sub(0.5).mul(isBody.mul(0.5).add(isLeg.mul(0.25)));
    outNormal.assign(vNormal.normalize().add(bump).add(cross(vNormal, vec3(0, 0.6, 0.8)).mul(rib.sub(0.5).mul(0.6)).mul(isCrest)));
    return vec4(base.mul(shade.mul(0.85).add(0.15)).mul(wetness.mul(0.25).oneMinus()), 1);
  })();
  m.normalNode = towardsEye(outNormal, step(3.5, vPart.x));
  m.roughnessNode = outRough;
  m.aoNode = vPart.w;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = lightThrough(outFilm, 0.8, 0.9, 0.08);
  m.outputNode = vec4(output.rgb, 0); // see standsClear in plantMaterials.ts
  return m;
};
