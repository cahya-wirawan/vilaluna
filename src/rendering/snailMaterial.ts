import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { DoubleSide } from 'three/webgpu';
import { cameraPosition, dot, float, Fn, fwidth, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { MOUTH, SNAIL } from '../wildlife/snailShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, rotate, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const S = CONFIG.wildlife.snails;

/** Shell of glass with a lamp inside, and a moist soft body that can draw in. */
export const createSnailMaterial = ({ atmosphere, waves, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'snail';
  const vNormal = passed('vec3', 'vSnailNormal'), vPart = passed('vec4', 'vSnailPart'), vRest = passed('vec3', 'vSnailRest'), vLook = passed('vec4', 'vSnailLook'), vTurns = passed('float', 'vSnailTurns');
  m.positionNode = Fn(() => {
    // iPose: how far drawn in, distance crept, and where the eyes point. iLook: chance, brightness, hue.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), kind = part.x;
    const isShell = only(kind, SNAIL.shell).toVar(), onStalk = step(1.5, kind).toVar(), isEye = only(kind, SNAIL.eye).toVar(), first = smoothstep(0, 0.4, pose.x).toVar(), then = smoothstep(0.22, 1, pose.x).toVar();
    const p = positionGeometry.toVar(), id = look.x.mul(40).toVar();
    // The foot moves in small waves from tail to head. Stalks sway, each in its own time.
    const wave = sin(p.z.mul(17).add(pose.y.mul(95))).toVar();
    p.y.addAssign(wave.mul(0.5).add(0.5).mul(part.z).mul(only(kind, SNAIL.body)).mul(0.016));
    p.z.addAssign(sin(pose.y.mul(38).add(id)).mul(0.03).mul(p.z.negate().sub(0.1).max(0)).mul(isShell.oneMinus()).mul(2));
    const up = part.y.mul(onStalk).mul(isEye.oneMinus()).add(isEye).toVar(), bend = up.mul(up).mul(onStalk).toVar();
    p.addAssign(vec3(sin(time.mul(0.9).add(id).add(more.w)).mul(0.028).add(pose.z.mul(0.1)), sin(time.mul(0.6).add(id.mul(2)).add(more.w.mul(2))).mul(0.012), sin(time.mul(0.7).add(id).add(more.w.mul(1.4))).mul(0.025).add(pose.w.mul(0.07))).mul(bend));
    // Drawing in: stalks first, then everything slips into the mouth of the shell, which settles on the ground.
    p.assign(mix(p, more.xyz, first.mul(onStalk).mul(0.96)));
    p.assign(mix(p, vec3(...MOUTH), then.mul(isShell.oneMinus()).mul(0.97)));
    p.y.addAssign(isShell.mul(then).mul(-0.055));
    const n = rotate(attr('normal', 'vec3'), turn).normalize().toVar();
    vNormal.assign(n); vPart.assign(part); vRest.assign(positionGeometry); vLook.assign(look); vTurns.assign(more.x);
    normalLocal.assign(n);
    return place.xyz.add(rotate(p, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'snailFilm'), outGlow = property('vec3', 'snailGlow'), outRough = property('float', 'snailRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, round = vPart.z, shade = vPart.w, p = vRest, hue = vLook.z, isShell = only(kind, SNAIL.shell).toVar(), isEye = only(kind, SNAIL.eye).toVar(), softPart = isShell.oneMinus().toVar();
    const amber = colour(S.amber), coral = colour(S.coral), teal = colour(S.teal), pearl = colour(S.pearl);
    const warm = smoothstep(0.42, 0.5, hue).toVar(), one = mix(teal, amber, warm).toVar(), two = mix(mix(pearl, teal, smoothstep(0.1, 0.3, hue)), mix(coral, pearl, smoothstep(0.75, 0.9, hue)), warm).toVar();
    const seen = positionWorld.sub(cameraPosition).normalize().toVar(), n = vNormal.normalize(), edge = dot(n, seen).abs().oneMinus().toVar();
    // Glass: colour deepens toward the mouth, with a pale thread along the coil and fine lines of growth across it.
    const lines = sin(vTurns.mul(118)).mul(0.5).add(0.5).toVar(), sharp = smoothstep(1.4, 0.4, fwidth(vTurns.mul(118))).toVar(), growth = mix(float(0.5), lines, sharp).toVar();
    const thread = (at: number, wide: number): Float => { const d = round.sub(at).abs(); return smoothstep(float(wide).add(fwidth(round)), float(wide * 0.4), d) as unknown as Float; };
    const threads = thread(0.12, 0.022).add(thread(0.88, 0.022)).add(thread(0.0, 0.03)).add(thread(1.0, 0.03)).min(1).toVar(), cloud = texture(noise, vec2(vTurns.mul(0.35).add(vLook.x), round.mul(0.5))).toVar();
    const glass = mix(mix(two, one, smoothstep(2.2, 0.2, vTurns.add(cloud.r.sub(0.5).mul(1.6)))), pearl, threads.mul(0.75)).mul(growth.mul(0.22).add(0.86)).toVar();
    // The lamp sits deep in the coil: brightest where the glass is looked straight through.
    const deep = edge.oneMinus().max(0).pow(2.4).mul(smoothstep(0.1, 1.5, vTurns).mul(0.55).add(0.45)).mul(cloud.g.mul(0.6).add(0.7)).toVar(), breath = sin(time.mul(0.75).add(vLook.x.mul(43))).mul(0.22).add(0.78);

    const moist = texture(noise, p.xz.mul(2.3).add(p.y)).toVar(), skirt = mix(colour(S.skin), one, 0.35), hide = mix(mix(colour(S.skinDark), colour(S.skin), smoothstep(0.35, 0.65, moist.g.add(p.y.mul(0.5)))), skirt.mul(1.25), round.mul(0.8)).toVar();
    hide.mulAssign(smoothstep(0.55, 0.75, moist.b).mul(0.35).oneMinus());
    if (wildlifeDetail) {
      // Alternating shell lamellae and soft skin pores, preserving transparency and glow.
      glass.mulAssign(fibres(vTurns.mul(260), round.mul(14)).mul(0.08).add(1));
      hide.mulAssign(fibres(p.x.mul(170).add(p.z.mul(130)), p.y.mul(145)).mul(0.10).add(1));
    }
    const tip = isEye.mul(smoothstep(-0.1, 0.3, along)).toVar(), flesh = mix(hide, mix(pearl, vec3(0.015), smoothstep(0.35, 0.6, along)), isEye).toVar();

    const night = atmosphere.stars.toVar(), lit = vLook.y;
    const through: Vec3 = atmosphere.radiance(vec3(seen.x, seen.y.abs().mul(0.6).add(0.12), seen.z).normalize()) as unknown as Vec3;
    outFilm.assign(glass.mul(isShell).add(skirt.mul(round).mul(0.6).mul(softPart)));
    // Deep colour at the rims, warm light in the middle.
    const core = mix(glass.mul(glass).mul(0.5), glass.add(pearl.mul(0.35)), deep).toVar();
    outGlow.assign(core.mul(isShell).mul(through.mul(deep.mul(0.75).add(0.06)).mul(shade).add(deep.mul(1.25).add(0.1).mul(shade.mul(0.5).add(0.5)).add(threads.mul(0.22)).mul(breath).mul(night.mul(S.nightGlow).add(0.06)).mul(lit))));
    outGlow.addAssign(one.mul(softPart).mul(round.mul(0.3).add(tip.mul(0.5)).add(0.02)).mul(night).mul(lit.min(1)));
    outGlow.addAssign(mix(flesh, glass, isShell).mul(waves.around(positionWorld.xz)).mul(CONFIG.waves.ground * 0.6));
    outRough.assign(mix(mix(float(0.38), float(0.2), wetness), mix(float(0.06), float(0.14), growth), isShell));
    return vec4(mix(flesh.mul(shade.mul(0.7).add(0.3)), glass.mul(glass).mul(0.4).mul(shade.mul(0.8).add(0.2)), isShell), 1);
  })();
  m.normalNode = towardsEye(vNormal, float(1));
  m.roughnessNode = outRough;
  m.aoNode = vPart.w;
  m.emissiveNode = outGlow;
  m.transmission = lightThrough(outFilm, 1, 0.8, 0.2);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
