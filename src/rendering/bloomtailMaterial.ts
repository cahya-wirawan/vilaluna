import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { DoubleSide } from 'three/webgpu';
import { cos, cross, dot, float, Fn, mix, normalLocal, output, positionGeometry, positionWorld, property, sin, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { BLOOMTAIL, EYES, EYES_RADIUS, RUMP, TIP } from '../wildlife/bloomtailShape.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { attr, colour, lightThrough, only, passed, rotate, towardsEye, type Float, type Vec3 } from './creatureNodes.ts';
import { wetness } from './groundMaterial.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

const B = CONFIG.wildlife.bloomtail;
/** Half as long as the ring that it curls into is round, and how high the blossom stands over it. */
const RING = 0.165, OVER = 0.7;

/** A small animal with a flower for a tail. Curled up below it, it looks like any other plant. */
export const createBloomtailMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'bloomtail';
  const vNormal = passed('vec3', 'vBloomtailNormal'), vPart = passed('vec4', 'vBloomtailPart'), vRest = passed('vec3', 'vBloomtailRest'), vLook = passed('vec4', 'vBloomtailLook');
  m.positionNode = Fn(() => {
    // iPose: where in its step it is, how fast it goes, sitting up, curled up. iLook: head turned and nodding, lids, glow. iTail: open, swing to the side and back, chance.
    const place = attr('iPlace', 'vec4').toVar(), turn = attr('iTurn', 'vec4').toVar(), pose = attr('iPose', 'vec4').toVar(), look = attr('iLook', 'vec4').toVar(), bloom = attr('iTail', 'vec4').toVar(), part = attr('aPart', 'vec4').toVar(), more = attr('aMore', 'vec4').toVar(), rest = positionGeometry, kind = part.x, along = part.y;
    const isLeg = only(kind, BLOOMTAIL.leg).toVar(), isEar = only(kind, BLOOMTAIL.ear).toVar(), isStem = only(kind, BLOOMTAIL.stem).toVar(), isPetal = only(kind, BLOOMTAIL.petal).toVar(), isHeart = only(kind, BLOOMTAIL.heart).toVar(), onTail = step(3.5, kind).toVar(), onBody = onTail.oneMinus().toVar();
    const phase = pose.x, gait = pose.y, rear = pose.z, curl = pose.w, id = bloom.w.mul(31).toVar(), gust = wind.gust(place.xz).toVar();
    /** Turns around the x axis: with a positive angle, the front goes up. */
    const pitch = (v: Vec3, a: Float): Vec3 => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))) as unknown as Vec3; };
    const yawed = (v: Vec3, a: Float): Vec3 => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) as unknown as Vec3; };
    const p = rest.toVar(), n = attr('normal', 'vec3').toVar();

    // Legs swing from the hip, and are lifted on their way forward. While it sleeps they are drawn in.
    const beat = phase.add(more.w.mul(6.283)).toVar(), swing = sin(beat).mul(gait).mul(0.85).mul(isLeg).toVar(), hip = more.xyz;
    p.assign(mix(p, pitch(p.sub(hip) as unknown as Vec3, swing as unknown as Float).add(hip), isLeg));
    p.y.addAssign(cos(beat).max(0).mul(gait).mul(0.045).mul(isLeg).mul(along));
    p.assign(mix(p, mix(p, hip, 0.62), curl.mul(isLeg)));
    // Ears lie back as it runs, and turn by themselves now and then.
    p.z.addAssign(along.mul(along).mul(isEar).mul(gait.mul(0.1).add(sin(time.mul(1.1).add(id)).mul(0.012)).add(sin(time.mul(6).add(id)).mul(gust).mul(0.01))));
    p.x.addAssign(along.mul(isEar).mul(sin(time.mul(0.7).add(id).add(rest.x.sign())).mul(0.014)));
    // Curled up, they lie flat to the sides, like two more leaves.
    p.assign(p.add(vec3(rest.x.sign().mul(0.09), -0.2, 0.03).mul(along).mul(curl).mul(isEar)));
    // Breath.
    const flank = smoothstep(0.2, 0, rest.z.add(0.02).abs()).mul(only(kind, BLOOMTAIL.skin)).toVar();
    p.x.mulAssign(flank.mul(sin(time.mul(2.6).add(id)).mul(0.035)).add(1));

    // The head turns on the neck. When the body rises, it stays level.
    const holds = more.w.mul(isLeg.oneMinus()).mul(onBody).toVar(), neck = vec3(0, 0.36, -0.27), lifted = rear.mul(1.02).toVar();
    const level = lifted.mul(-0.86).add(look.y).add(curl.mul(-0.55)).mul(holds) as unknown as Float, aside = look.x.mul(curl.oneMinus()).mul(holds) as unknown as Float;
    p.assign(yawed(pitch(p.sub(neck) as unknown as Vec3, level), aside).add(neck));
    n.assign(yawed(pitch(n as unknown as Vec3, level), aside));

    // Curled up, the head rests on the tail end.
    p.y.subAssign(curl.mul(holds).mul(0.17));

    // Sitting up: the back bends upward from the hips.
    const low = vec3(0, 0.15, 0.24), share = smoothstep(0.26, -0.08, rest.z).mul(onBody).mul(isLeg.mul(part.z).oneMinus()).toVar(), up = lifted.mul(share) as unknown as Float;
    p.assign(pitch(p.sub(low) as unknown as Vec3, up).add(low));
    n.assign(pitch(n as unknown as Vec3, up));
    // In a leap the back rocks, and all of it leaves the ground.
    const rock = sin(phase.add(0.9)).mul(gait).mul(0.13).mul(onBody).mul(isLeg.oneMinus()) as unknown as Float;
    p.assign(pitch(p.sub(vec3(0, 0.2, 0.05)) as unknown as Vec3, rock).add(vec3(0, 0.2, 0.05)));
    const bounce = sin(phase.mul(1).sub(0.6)).mul(0.5).add(0.5).mul(gait).mul(0.075).toVar();
    p.y.addAssign(bounce);

    // Curled up, the whole body lies in a ring. Everything on the tail turns with the rump, and then rises over the middle.
    const rolled = curl.max(0.001).div(RING).toVar(), z = mix(p.z, float(RUMP[2]), onTail).toVar(), angle = z.mul(rolled).toVar(), ring = float(1).div(rolled).toVar(), c = cos(angle).toVar(), s = sin(angle).toVar();
    const bend = (q: Vec3, ahead: Float): Vec3 => vec3(q.x.add(ring).mul(c).sub(ring).sub(ahead.mul(s)).add(curl.mul(RING)), q.y, q.x.add(ring).mul(s).add(ahead.mul(c))) as unknown as Vec3;
    const facing = (v: Vec3): Vec3 => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))) as unknown as Vec3;

    // The middle of the stem at this point, or its end for everything on the blossom.
    const t = mix(float(1), along, isStem).toVar(), sway = t.mul(t).toVar(), middle = mix(vec3(...TIP), more.xyz, isStem).toVar();
    middle.addAssign(vec3(bloom.y.add(sin(time.mul(1.2).add(id)).mul(0.02)).add(sin(time.mul(4.5).add(id)).mul(gust).mul(0.015)), rear.mul(-0.05).sub(gait.mul(0.16)).add(bounce.mul(1.2)), bloom.z.add(gait.mul(0.12)).add(sin(time.mul(0.9).add(id.mul(1.6))).mul(0.018))).mul(sway));
    const root = bend(vec3(0, middle.y, 0) as unknown as Vec3, middle.z.sub(RUMP[2]) as unknown as Float).toVar(), over = vec3(0, OVER, 0), from = bend(vec3(0, RUMP[1], 0) as unknown as Vec3, float(0) as unknown as Float).toVar();
    const arch = mix(from, over, t).add(vec3(0, t.mul(t.oneMinus()).mul(0.5), 0)).toVar(), core = mix(root, arch, curl).toVar();
    // Where the blossom faces.
    const axis = mix(facing(vec3(0, 0.9, gait.mul(0.5).sub(0.42)) as unknown as Vec3), vec3(0, 1, 0), curl).normalize().toVar(), side = cross(axis, vec3(0.31, 0, 0.95)).normalize().toVar(), other = cross(axis, side).toVar();

    // Petals. Each one leans out from the axis, more at its end than where it grows.
    const inner = more.w.mul(isPetal).toVar(), open = bloom.x.sub(inner.mul(0.12)).clamp(0, 1).toVar(), first = mix(float(0.1), inner.mul(-0.26).add(0.72), open).toVar(), then = mix(float(-0.16), float(0.85), open).toVar(), lean = first.add(then.mul(along).mul(0.5)).toVar(), round = more.x;
    const out = side.mul(cos(round)).add(other.mul(sin(round))).toVar(), across = cross(axis, out).toVar(), long = more.y.mul(open.mul(0.25).add(0.75)).toVar();
    const wide = sin(along.mul(0.87).add(0.1).mul(3.1416)).max(0).pow(0.65).mul(more.z).mul(open.mul(0.5).add(0.5)).toVar(), flutter = sin(time.mul(3.1).add(round.mul(5)).add(id)).mul(gust.mul(0.05).add(0.012)).mul(along).toVar();
    const petal = core.add(out.mul(long.mul(along).mul(sin(lean.add(flutter))).add(0.012))).add(axis.mul(long.mul(along).mul(cos(lean.add(flutter))).add(part.z.mul(part.z).mul(wide).mul(0.4)))).add(across.mul(part.z.mul(wide)));
    const tilt = first.add(then.mul(along)).toVar(), leaf = axis.mul(sin(tilt)).sub(out.mul(cos(tilt))).add(across.mul(part.z.mul(-0.5)));
    // Threads in the middle of it, which come out as it opens.
    const thread = side.mul(cos(part.z)).add(other.mul(sin(part.z))), bead = core.add(axis.mul(open.mul(0.075).add(0.03))).add(thread.mul(open.mul(0.045).mul(along).add(0.004))).add(more.xyz.mul(open.mul(0.6).add(0.4)));

    const bodied = bend(vec3(p.x, p.y.sub(curl.mul(smoothstep(0.12, 0.3, p.y)).mul(0.03)).mul(curl.mul(-0.22).add(1)), 0) as unknown as Vec3, float(0) as unknown as Float), stem = core.add(facing(p.sub(more.xyz) as unknown as Vec3));
    p.assign(bodied.mul(onBody).add(stem.mul(isStem)).add(petal.mul(isPetal)).add(bead.mul(isHeart)));
    n.assign(mix(facing(n as unknown as Vec3), leaf, isPetal).normalize());
    const world = rotate(n as unknown as Vec3, turn).normalize().toVar();
    vNormal.assign(world); vPart.assign(vec4(part.xyz, part.w.sub(curl.mul(isEar)))); vRest.assign(mix(rest, vec3(round, more.y, inner), isPetal)); vLook.assign(vec4(look.z, look.w, bloom.x, bloom.w));
    normalLocal.assign(world);
    return place.xyz.add(rotate(p as unknown as Vec3, turn).mul(place.w));
  })();

  const outFilm = property('vec3', 'bloomtailFilm'), outGlow = property('vec3', 'bloomtailGlow'), outRough = property('float', 'bloomtailRough');
  m.colorNode = Fn(() => {
    const kind = vPart.x, along = vPart.y, across = vPart.z, shade = vPart.w, p = vRest, isEye = only(kind, BLOOMTAIL.eye).toVar(), isEar = only(kind, BLOOMTAIL.ear).toVar(), isPetal = only(kind, BLOOMTAIL.petal).toVar(), isHeart = only(kind, BLOOMTAIL.heart).toVar(), isStem = only(kind, BLOOMTAIL.stem).toVar(), isLeg = only(kind, BLOOMTAIL.leg).toVar(), isSkin = only(kind, BLOOMTAIL.skin).toVar();
    const leaf = colour(B.leaf), moss = colour(B.moss), cream = colour(B.cream), rose = colour(B.rose), pale = colour(B.pale), gold = colour(B.gold), glow = colour(B.glow);
    const fine = texture(noise, vec2(p.x.mul(3).add(p.z.mul(4)), p.y.mul(4).sub(p.z))).toVar(), blotch = texture(noise, vec2(p.z.mul(1.1).add(0.3), p.y.mul(0.9))).toVar();
    // Leaf green over the back, cream below, and a dark line from the nose to the tail.
    const over = smoothstep(0.215, 0.27, p.y.sub(smoothstep(-0.2, -0.36, p.z).mul(0.18)).add(blotch.r.sub(0.5).mul(0.05))).toVar(), ridge = smoothstep(0.03, 0.008, p.x.abs()).mul(over).mul(smoothstep(-0.5, -0.36, p.z));
    const coat = mix(cream, mix(leaf, moss, smoothstep(0.35, 0.7, blotch.g).mul(0.6)), over).toVar();
    coat.assign(mix(coat, moss.mul(0.55), ridge.mul(0.7)));
    // Two rows of pale spots along each flank, like those of a fawn. They are light by night.
    const row = p.z.add(0.14).mul(13).toVar(), upper = step(0.292, p.y).toVar(), dots = smoothstep(0.27, 0.15, vec2(row.add(upper.mul(0.5)).fract().sub(0.5), p.y.sub(upper.mul(0.046).add(0.27)).mul(13)).length()).mul(upper.mul(-0.25).add(1)).mul(smoothstep(-0.18, -0.12, p.z)).mul(smoothstep(0.36, 0.3, p.z)).mul(isSkin).toVar();
    coat.assign(mix(coat, pale, dots.mul(0.8)));
    const nose = smoothstep(0.022, 0.014, vec3(p.x, p.y.sub(0.442), p.z.add(0.514)).length()), blush = smoothstep(0.05, 0.015, vec3(p.x.abs().sub(0.08), p.y.sub(0.425), p.z.add(0.4)).length());
    coat.assign(mix(mix(coat, rose, blush.mul(0.35)), vec3(0.035, 0.02, 0.022), nose));
    coat.mulAssign(fine.b.mul(0.3).add(0.85));
    const leg = mix(leaf, cream, smoothstep(0.35, 0.8, along)).mul(fine.g.mul(0.3).add(0.8)), rib = smoothstep(0.2, 0.04, across.abs()), ear = mix(leaf, rose, smoothstep(0.1, 0.75, along).mul(0.55).mul(shade.mul(0.85).add(0.15))).mul(rib.mul(-0.25).add(1)), stem = mix(moss, leaf, along).mul(sin(across.mul(25)).mul(0.06).add(0.94));
    // Petals: gold in the throat, then rose, and pale at the edge, with fine veins.
    const veins = sin(across.mul(15).add(along.mul(2))).mul(0.5).add(0.5), petal = mix(mix(gold, rose, smoothstep(0.02, 0.34, along)), pale, smoothstep(0.5, 1, along.add(across.abs().mul(0.25)))).mul(veins.mul(0.12).add(0.9)).toVar();

    const o = vec3(p.x.sub(p.x.sign().mul(EYES[0])), p.y.sub(EYES[1]), p.z.sub(EYES[2])).div(EYES_RADIUS).toVar(), spark = smoothstep(0.3, 0.16, o.sub(vec3(p.x.sign().mul(0.6).sub(0.2), 0.45, -0.66)).length()).toVar(), close = vLook.x, lid = smoothstep(-0.08, 0.08, o.y.sub(close.mul(-1.4).add(1.02))).max(smoothstep(-0.08, 0.08, close.mul(0.62).sub(1.02).sub(o.y))).toVar();
    const eye = mix(mix(vec3(0.006, 0.007, 0.008), gold.mul(0.3), smoothstep(0.75, 1.1, o.sub(vec3(p.x.sign().mul(0.5), 0, -0.8)).length())), leaf.mul(0.6), lid);

    if (wildlifeDetail) {
      coat.mulAssign(fibres(p.x.mul(255).add(p.z.mul(70)), p.y.mul(115)).mul(nose.oneMinus()).mul(0.13).add(1));
      petal.mulAssign(fibres(across.mul(100), along.mul(40)).mul(0.09).add(1));
    }
    const base = coat.mul(isSkin).add(leg.mul(isLeg)).add(ear.mul(isEar)).add(stem.mul(isStem)).add(petal.mul(isPetal)).add(gold.mul(isHeart)).add(eye.mul(isEye)).toVar();
    outFilm.assign(petal.mul(isPetal).mul(1.15).add(ear.mul(isEar).mul(0.9)));
    // By night the blossom is a small lamp. It breathes slowly, and shines more when the animal is pleased.
    const night = atmosphere.stars.toVar(), happy = vLook.y, open = vLook.z, breath = sin(time.mul(0.8).add(vLook.w.mul(20))).mul(0.12).add(0.88), power = night.mul(B.nightGlow).mul(breath).add(happy.mul(night.mul(0.75).add(0.16))).toVar();
    outGlow.assign(mix(gold, petal, smoothstep(0, 0.4, along)).mul(isPetal).mul(smoothstep(1.15, 0, along).mul(0.75).add(0.25)).mul(open.mul(0.55).add(0.45)).mul(power));
    outGlow.addAssign(mix(gold, vec3(1, 0.95, 0.8), 0.4).mul(isHeart).mul(power.mul(2.4).add(0.05)));
    outGlow.addAssign(glow.mul(dots).mul(night.mul(0.55).mul(breath).add(happy.mul(0.4))));
    outGlow.addAssign(rose.mul(isEar).mul(along).mul(night.mul(0.12).add(happy.mul(0.1))));
    outGlow.addAssign(vec3(0.9, 1, 0.95).mul(spark).mul(lid.oneMinus()).mul(isEye).mul(atmosphere.brightness.mul(0.55).add(0.1)));
    outGlow.addAssign(base.mul(waves.around(positionWorld.xz)).mul(dot(vNormal, vec3(0, 0.5, 0)).add(0.5)).mul(CONFIG.waves.ground));
    outRough.assign(mix(mix(float(0.72), float(0.45), wetness), float(0.05), isEye.mul(lid.oneMinus())));
    return vec4(base.mul(mix(float(1), shade.mul(0.75).add(0.25), isSkin.add(isLeg))).mul(wetness.mul(0.15).oneMinus()), 1);
  })();
  const thin = only(vPart.x, BLOOMTAIL.ear).add(only(vPart.x, BLOOMTAIL.petal));
  m.normalNode = towardsEye(vNormal, thin as unknown as Float);
  m.roughnessNode = outRough;
  m.aoNode = mix(vPart.w, float(1), step(1.5, vPart.x));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.04));
  m.transmission = lightThrough(outFilm, 0.9, 0.7, 0.14);
  m.outputNode = vec4(output.rgb, 0);
  return m;
};
