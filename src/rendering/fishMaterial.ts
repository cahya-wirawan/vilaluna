import { fibres, wildlifeDetail } from './surfaceGrain.ts';
import { Color, DoubleSide, type Node, type TextureNode } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, cross, dot, exp, float, Fn, fwidth, instanceIndex, int, ivec2, mix, normalLocal, normalView, output, positionGeometry, positionViewDirection,
  positionWorld, property, select, sin, smoothstep, step, uniform, varyingProperty, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { AnimalShading } from './animalMaterials.ts';
import { TranslucentMaterial } from './translucent.ts';
import { worldTime as time } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const F = CONFIG.wildlife.fish, PI_INVERSE = 1 / Math.PI;
const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };

/**
 * Long silk ribbons with a slim body. `spine` holds one row per fish: points along the body, then a
 * last texel with water level, hue and size.
 */
export const createFishMaterial = ({ atmosphere, waves }: AnimalShading, spine: TextureNode, points: number): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'fish';
  const vNormal = passed('vec3', 'vFishNormal'), vBody = passed('vec4', 'vFishBody'), vLook = passed('vec4', 'vFishLook');
  const read = (i: Node<'int'>) => (spine as unknown as { load(uv: unknown): Vec4 }).load(ivec2(i, int(instanceIndex)));

  m.positionNode = Fn(() => {
    const kind = attribute('aFish', 'vec4') as unknown as Vec4, info = read(int(points)).toVar(); // along 0..1, how far out on a fin, kind (0 body, 1 crest, 2 side fin), side
    const at = kind.x.mul(points - 1).toVar(), i = int(at.floor().min(points - 2)).toVar(), f = at.sub(float(i)).toVar();
    const a = read(int(at.floor().sub(1).max(0))).toVar(), b = read(i).toVar(), c = read(i.add(int(1))).toVar(), d = read(int(at.floor().add(2).min(points - 1))).toVar();
    // Catmull-Rom through the points, and its slope.
    const half = c.xyz.sub(a.xyz).mul(0.5).toVar(), other = d.xyz.sub(b.xyz).mul(0.5).toVar(), rest = b.xyz.sub(c.xyz).toVar();
    const k2 = rest.mul(-3).sub(half.mul(2)).sub(other).toVar(), k3 = rest.mul(2).add(half).add(other).toVar();
    const centre = b.xyz.add(half.mul(f)).add(k2.mul(f.mul(f))).add(k3.mul(f.mul(f).mul(f))).toVar(), back = half.add(k2.mul(f.mul(2))).add(k3.mul(f.mul(f).mul(3))).add(vec3(0, 0, 1e-5)).normalize().toVar();
    const side = cross(vec3(0, 1, 0), back).add(vec3(1e-5, 0, 0)).normalize().toVar(), up = cross(back, side).toVar(), phase = mix(b.w, c.w, f).toVar(), size = info.z;

    // The body sways a little at the head and more toward the tail. Fins follow late, in small quick ripples.
    const sway = sin(phase).mul(kind.x.mul(0.07).add(0.012)).toVar(), crest = step(0.5, kind.z).mul(step(kind.z, 1.5)).toVar(), wing = step(1.5, kind.z).toVar();
    const flutter = sin(phase.mul(2).sub(kind.x.mul(14)).sub(kind.y)).mul(kind.y).mul(crest).mul(0.022).toVar(), row = sin(phase.mul(0.6).add(1)).mul(0.5).mul(kind.y).mul(wing).toVar();
    const p = positionGeometry.mul(size).toVar();
    const n0 = (attribute('normal', 'vec3') as unknown as Vec3).toVar(), n = side.mul(n0.x).add(up.mul(n0.y)).add(back.mul(n0.z)).normalize().toVar();
    vNormal.assign(n);
    vBody.assign(vec4(kind.x, kind.y, kind.z, positionGeometry.y));
    vLook.assign(vec4(info.x, info.y, phase, 0));
    normalLocal.assign(n.mul(step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1)));
    return centre.add(side.mul(p.x.add(sway).add(flutter))).add(up.mul(p.y.add(row.mul(0.07)))).add(back.mul(p.z));
  })();

  const outFilm = property('vec3', 'fishFilm'), outGlow = property('vec3', 'fishGlow'), outRough = property('float', 'fishRough');
  m.colorNode = Fn(() => {
    const along = vBody.x, out = vBody.y, fin = smoothstep(0.2, 0.6, vBody.z).toVar(), hue = vLook.y;
    const warm = smoothstep(0.62, 0.4, hue).toVar(), back = mix(colour(F.teal), colour(F.coral), warm).toVar(), silk = mix(colour(F.violet), colour(F.amber), warm).toVar(), pearl = colour(F.pearl);
    const toEye = cameraPosition.sub(positionWorld).normalize(), edge = dot(vNormal.normalize(), toEye).abs().oneMinus().toVar();
    // Scales: two crossing sets of waves. Too far away to see, they turn into an even shimmer.
    const u = along.mul(150), v = vBody.w.mul(420), fine = smoothstep(1.6, 0.5, fwidth(u).max(fwidth(v))), scales = sin(u.add(v)).mul(sin(u.sub(v))).mul(0.5).mul(fine).add(0.5).toVar();
    const height = smoothstep(-0.025, 0.03, vBody.w), sheen = sin(vec3(0, 2.1, 4.2).add(along.mul(9)).add(edge.mul(5)).add(hue.mul(6))).mul(0.5).add(0.5).toVar();
    const skin = mix(pearl, back, height.mul(0.75).add(0.1)).mul(scales.mul(0.45).add(0.75)).toVar();
    skin.assign(mix(skin, sheen, 0.22));
    if (wildlifeDetail) {
      const ridge = fibres(u.mul(2).add(v.mul(0.35)), v);
      skin.mulAssign(ridge.mul(scales).mul(0.14).add(1));
    }
    skin.mulAssign(smoothstep(0.62, 0.7, sin(along.mul(26).add(hue.mul(9))).mul(0.5).add(0.5)).mul(0.45).oneMinus()); // soft bars
    const rays = sin(along.mul(230)).mul(0.5).add(0.5).toVar(), film = mix(silk, pearl, smoothstep(0.55, 1, out).mul(0.8)).mul(mix(float(0.8), rays, smoothstep(1.5, 0.4, fwidth(along.mul(230)))).mul(0.5).add(0.6)).toVar();
    // Eye: gold ring, dark middle.
    const eye = vec3(along.sub(0.034).mul(1.15), vBody.w.sub(0.006), 0).length().toVar(), body = fin.oneMinus().toVar();
    skin.assign(mix(skin, vec3(0.95, 0.62, 0.2), smoothstep(0.0115, 0.0095, eye)));
    skin.assign(mix(skin, vec3(0.01), smoothstep(0.0075, 0.006, eye)));

    // Water swallows red light on the way down and back up. A little is given back, so they stay jewels.
    const below = vLook.x.sub(positionWorld.y).max(0).toVar(), lift = exp(vec3(...CONFIG.water.absorption).mul(below.min(0.8)).mul(F.lift));
    const line = smoothstep(0.012, 0.002, vBody.w.sub(0.002).abs()).mul(body), beads = smoothstep(0.35, 0.9, sin(along.mul(120).sub(time.mul(2.2))).mul(0.5).add(0.5)).mul(line);
    const night = atmosphere.stars.add(waves.around(positionWorld.xz).mul(1.5));
    outFilm.assign(film.mul(fin).mul(lift));
    outRough.assign(mix(float(0.24), float(0.42), fin));
    if (wildlifeDetail) outRough.assign(outRough.add(scales.sub(0.5).mul(0.12).mul(body).mul(smoothstep(0.008, 0.012, eye))).clamp(0.08, 1));
    outGlow.assign(mix(pearl, silk, 0.4).mul(beads.mul(1.7).add(line.mul(0.25))).add(film.mul(fin).mul(smoothstep(0.3, 1, out)).mul(0.22)).add(skin.mul(body).mul(0.05)).mul(night).mul(lift).mul(F.nightGlow));
    return vec4(mix(skin, film.mul(0.55), fin).mul(lift).min(1.5), 1);
  })();
  const toEye = cameraPosition.sub(positionWorld), face = vNormal.normalize();
  m.normalNode = cameraViewMatrix.mul(vec4(face.mul(step(0, dot(face, toEye)).mul(2).sub(1)), 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.06));
  m.transmission = ({ lightDirection, lightColor }) => {
    const behind = dot(normalView, lightDirection).negate().max(0) as Float, glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(5) as Float;
    return lightColor.mul(outFilm).mul(behind.add(glare).add(0.15)).mul(PI_INVERSE);
  };
  // Water bends the picture of whatever has alpha 1 behind it. Fish in the air must stay out of that.
  m.outputNode = vec4(output.rgb, select(positionWorld.y.lessThan(vLook.x), float(1), float(0)));
  return m;
};
