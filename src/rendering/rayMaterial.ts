import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { DoubleSide } from 'three/webgpu';
import { cameraPosition, cos, dot, float, Fn, fwidth, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { RAY, RAY_EYE } from '../wildlife/rayShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, rotate, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const R = CONFIG.wildlife.rays;

/** Thin green wings with the sun behind them, a pale belly, and ribbons that follow the way the ray has flown. */
export const createRayMaterial = ({ atmosphere, waves, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'ray';
  const vNormal = passed('vec3', 'vRayNormal'), vPart = passed('vec4', 'vRayPart'), vRest = passed('vec3', 'vRayRest'), vLook = passed('vec4', 'vRayLook');
  m.positionNode = Fn(() => {
    // iPose: beat of the wings, effort, curve of the way (1/m), climb. iLook: chance, voice, 1 for the great one.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), p = positionGeometry.toVar(), isRibbon = only(part.x, RAY.ribbon).toVar(), id = look.x.mul(37).toVar();
    // The beat runs outward and backward through the wing. Between beats the wings are held in a shallow bow.
    const lift = (x: Float, z: Float): Float => {
      const a = x.abs().mul(2).min(1).toVar(), high = a.pow(1.6).toVar();
      const beat = sin(pose.x.sub(a.mul(1.7)).sub(z.mul(2.6))).mul(pose.y.mul(0.15).add(0.022));
      const rim = sin(time.mul(2.7).add(id).add(z.mul(15)).sub(a.mul(6))).mul(smoothstep(-0.05, 0.2, z)).mul(a).mul(0.0075);
      return high.mul(beat.add(0.05).add(pose.z.abs().mul(0.12).min(0.05))).sub(a.mul(a).mul(a).mul(a).mul(0.05)).add(rim).add(sin(pose.x.add(2.3)).mul(pose.y).mul(-0.018)) as unknown as Float;
    };
    const e = 0.02, y = lift(p.x, p.z).toVar(), dx = lift(p.x.add(e), p.z).sub(y).div(e), dz = lift(p.x, p.z.add(e)).sub(y).div(e), flat = attr('normal', 'vec3');
    const n = rotate(flat.add(vec3(dx.negate(), 0, dz.negate()).mul(flat.y)), turn).normalize().toVar(), at = place.xyz.add(rotate(vec3(p.x.mul(y.mul(y).mul(-1.2).add(1)), p.y.add(y), p.z), turn).mul(place.w)).toVar();

    // Ribbons lie along the circle that the ray has just flown, and wave more toward their ends.
    const s = part.y, d = s.mul(more.x).mul(place.w).toVar(), ahead = rotate(vec3(0, 0, -1), turn).toVar(), flatAhead = vec3(ahead.x, 0, ahead.z).normalize().toVar(), right = vec3(flatAhead.z.negate(), 0, flatAhead.x).toVar();
    const angle = pose.z.mul(d).clamp(-1.6, 1.6).toVar(), wide = angle.div(2), straight = wide.mul(wide).div(-6).add(1).mul(d).toVar();
    const back = flatAhead.mul(cos(wide).negate()).add(right.mul(sin(wide).negate())).mul(straight), t = time.mul(1.9).add(id).add(more.z.mul(3)).toVar(), wavy = d.mul(2.9).div(place.w).toVar(); // as many waves on a long ribbon as on a short one
    const swing = right.mul(sin(wavy.mul(1.9).sub(t))).mul(0.075).add(vec3(0, 1, 0).mul(sin(wavy.mul(2.3).sub(t.mul(1.13)).add(1)).mul(0.09))).mul(s.mul(place.w).mul(0.62));
    const twist = sin(wavy.mul(1.3).sub(t.mul(0.8))).mul(1.1).mul(s).toVar(), edge = right.mul(cos(twist)).add(vec3(0, sin(twist), 0)).mul(part.z.mul(more.y).mul(place.w).mul(s.oneMinus().max(0).pow(0.6)).mul(s.mul(5).add(0.2).min(1.1)));
    const trail = at.add(back).add(swing).add(edge).sub(vec3(0, pose.w.mul(d).add(s.mul(s).mul(0.16).mul(place.w)), 0));
    const face = vec3(0, cos(twist), 0).sub(right.mul(sin(twist))).toVar(), normal = mix(n, face, isRibbon).normalize().toVar();
    vNormal.assign(normal); vPart.assign(part); vRest.assign(positionGeometry); vLook.assign(look);
    normalLocal.assign(normal);
    return mix(at, trail, isRibbon);
  })();

  const outFilm = property('vec3', 'rayFilm'), outGlow = property('vec3', 'rayGlow'), outRough = property('float', 'rayRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, v = vPart.y, a = vPart.z, p = vRest, voice = vLook.y, isFeeler = only(kind, RAY.feeler).toVar(), isRibbon = only(kind, RAY.ribbon).toVar(), isWing = isRibbon.add(isFeeler).oneMinus().toVar(), trunk = smoothstep(0.12, 0.55, vPart.w).mul(isRibbon.oneMinus()).toVar();
    const top = colour(R.top), leaf = colour(R.leaf), belly = colour(R.belly), amber = colour(R.amber), coral = colour(R.coral), glow = colour(R.glow);
    const n = vNormal.normalize(), seen = positionWorld.sub(cameraPosition).normalize().toVar(), above = mix(step(0, dot(n, seen.negate())).mul(only(kind, RAY.wing)), smoothstep(0.35, 0.65, v), isFeeler).toVar();
    const wide = texture(noise, vec2(p.x.abs().mul(1.7).add(vLook.x), p.z.mul(1.7))).toVar(), fine = texture(noise, vec2(p.x.abs().mul(5), p.z.mul(5).add(vLook.x))).toVar();
    // Veins fan out from the shoulder to the back edge, with smaller ones between them, like in a leaf.
    const fan = p.x.abs().add(0.05).atan(p.z.add(0.33)).toVar(), thread = (count: number, width: number): Float => { const w = fan.mul(count).add(wide.r.mul(0.35)).toVar(), d = w.fract().sub(0.5).abs(); return smoothstep(float(width).add(fwidth(w).min(0.5)), float(width * 0.3), d).mul(smoothstep(0.9, 0.3, fwidth(w))) as unknown as Float; };
    const veins = thread(17, 0.07).mul(0.9).max(thread(51, 0.1).mul(0.4)).mul(smoothstep(0.02, 0.12, p.x.abs())).toVar();
    const rim = smoothstep(0.8, 1, v).max(smoothstep(0.82, 1, a)).mul(isWing).toVar(), root = smoothstep(0.42, 0.02, a).toVar();
    // A row of eye spots along the back edge.
    const column = a.mul(9).toVar(), spot = vec2(column.fract().sub(0.5).mul(0.052), v.sub(0.8).mul(0.27)).length().toVar(), rowed = smoothstep(0.08, 0.2, a).mul(smoothstep(0.95, 0.85, a)).mul(isWing), ring = smoothstep(0.0195, 0.0165, spot).mul(rowed).toVar(), pupil = smoothstep(0.0095, 0.007, spot).mul(rowed).toVar();

    const back = mix(mix(leaf, top, smoothstep(0.35, 0.65, wide.g.add(root.mul(0.4)).sub(rim.mul(0.2)))), mix(amber, coral, smoothstep(0.86, 1, v.max(a))), rim.mul(0.85)).toVar();
    back.assign(mix(back, mix(leaf, belly, 0.4), veins.mul(0.4)));
    back.mulAssign(fine.b.mul(0.5).add(0.75));
    const under = mix(mix(belly, leaf, smoothstep(0.1, 0.9, a).mul(0.5)), mix(amber, coral, 0.3), rim.mul(0.7)).mul(fine.b.mul(0.24).add(0.86));
    const wing = mix(mix(under, leaf.mul(0.55), veins.mul(0.45)), back, above).toVar();
    wing.assign(mix(wing, amber.mul(1.1), ring));
    wing.assign(mix(wing, top.mul(0.35), pupil));
    // Body: the same green above, pearl below, a dark eye with a bright rim on each side of the head.
    const eye = vec3(p.x.abs().sub(RAY_EYE[0]), p.y.sub(RAY_EYE[1]).mul(0.4), p.z.sub(RAY_EYE[2])).length().add(above.oneMinus()).toVar(), skin = mix(belly, mix(top, leaf, wide.g.mul(0.5)), above).mul(fine.b.mul(0.4).add(0.8)).toVar();
    // The great one is seen from close by: soft down on its back, and freckles beside the spine that glow at night.
    const huge = vLook.z.mul(trunk).toVar(), down = texture(noise, vec2(p.x.mul(13), p.z.mul(5.5))).toVar(), hair = texture(noise, vec2(p.x.mul(58).add(down.r.mul(0.6)), p.z.mul(17))).toVar(), velvet = dot(n, seen).abs().oneMinus().max(0).pow(2.5).toVar();
    skin.assign(mix(skin, mix(top.mul(0.75), leaf, down.g.mul(0.75).add(hair.b.mul(0.35)).clamp(0, 1)).mul(hair.r.mul(0.95).add(0.42)).add(leaf.mul(velvet).mul(0.35)), huge.mul(above).mul(0.92)));
    const along = p.z.mul(31).toVar(), row = p.x.abs().sub(smoothstep(-0.2, -0.05, p.z).mul(0.009).add(0.0165).sub(smoothstep(0, 0.2, p.z).mul(0.014))).toVar(), freckle = smoothstep(0.0062, 0.0038, vec2(row, along.fract().sub(0.5).div(31)).length()).mul(smoothstep(-0.19, -0.165, p.z)).mul(smoothstep(0.17, 0.12, p.z)).mul(huge).mul(above).toVar();
    skin.assign(mix(skin, mix(amber, belly, 0.45), freckle.mul(0.85)));
    skin.assign(mix(skin, amber, smoothstep(0.0155, 0.0135, eye)));
    skin.assign(mix(skin, vec3(0.006), smoothstep(0.0115, 0.0095, eye)));
    if (wildlifeDetail) {
      wing.mulAssign(fibres(fan.mul(170), p.z.mul(100)).mul(pupil.oneMinus()).mul(0.09).add(1));
      skin.mulAssign(fibres(p.x.mul(230), p.z.mul(110)).mul(smoothstep(0.012, 0.018, eye)).mul(0.10).add(1));
    }
    skin.assign(mix(wing, skin, trunk));
    const silk = mix(mix(amber, leaf, 0.25), belly, smoothstep(0.25, 1, v)).toVar();

    const film = mix(mix(leaf.mul(vec3(1.15, 1.45, 0.75)), amber.mul(1.5), rim), leaf.mul(vec3(0.75, 0.7, 0.35)), veins.mul(0.75)).mul(root.mul(-0.75).add(1)).mul(wide.g.mul(0.7).add(0.65)).mul(pupil.mul(0.8).oneMinus()).mul(isWing).mul(trunk.mul(0.9).oneMinus()).add(silk.mul(1.1).mul(isRibbon)).toVar();
    outFilm.assign(film);
    // Sky seen through the wings. At night lines of light run outward, faster in song.
    const through = atmosphere.radiance(vec3(seen.x, seen.y.abs().mul(0.8).add(0.08), seen.z).normalize()) as unknown as Vec3;
    const night = atmosphere.stars.mul(R.nightGlow).toVar(), run = sin(a.mul(9).add(p.z.mul(5)).sub(time.mul(1.4)).sub(voice.mul(2))).mul(0.5).add(0.5).toVar();
    outGlow.assign(film.mul(through).mul(0.2));
    outGlow.addAssign(glow.mul(veins).mul(isRibbon.oneMinus()).mul(smoothstep(0.03, 0.12, p.x.abs())).mul(night.mul(run.mul(0.35).add(0.1)).add(voice.mul(run).mul(0.9))));
    outGlow.addAssign(amber.mul(ring.sub(pupil).max(0)).mul(night.mul(0.75).add(voice.mul(0.8))));
    outGlow.addAssign(mix(glow, amber, 0.2).mul(isRibbon).mul(v.mul(v)).mul(night.mul(0.24).add(voice.mul(0.5))));
    outGlow.addAssign(skin.mul(waves.around(positionWorld.xz)).mul(CONFIG.waves.ground * 0.4));
    const beat = sin(p.z.mul(24).add(time.mul(1.3))).mul(0.5).add(0.5).toVar();
    outGlow.addAssign(mix(glow, amber, beat.mul(0.6)).mul(freckle).mul(night.mul(beat.mul(1.5).add(0.5)).add(voice.mul(1.6)).add(0.06)));
    outRough.assign(mix(mix(float(0.5), float(0.32), trunk), float(0.86), huge));
    return vec4(mix(skin.mul(trunk.mul(0.2).add(0.8)), silk.mul(0.7), isRibbon), 1);
  })();
  m.normalNode = towardsEye(vNormal, float(1));
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.25));
  m.transmission = lightThrough(outFilm, 1.2, 1.5, 0.12);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
