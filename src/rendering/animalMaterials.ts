import { Color, DoubleSide, MeshStandardNodeMaterial, type CompressedTexture, type DataTexture, type Node, type UniformArrayNode } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, float, Fn, If, int, mix, normalLocal, normalView, output, positionGeometry, positionViewDirection, positionWorld,
  property, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { CONFIG } from '../config.ts';
import { EYE, JOINT_COUNT } from '../wildlife/grazerBody.ts';
import { ROWS } from '../wildlife/grazerPose.ts';
import { WORN } from '../wildlife/childhood.ts';
import type { Atmosphere } from './atmosphere.ts';
import { wetness } from './groundMaterial.ts';
import { LAYERS, type GroundTextures, type Layer } from './groundTextures.ts';
import type { LightWaves } from './lightWaves.ts';
import { TranslucentMaterial } from './translucent.ts';
import type { Wind } from './wind.ts';
import { worldTime as time } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;


const A = CONFIG.wildlife.look, G = CONFIG.ground, PI_INVERSE = 1 / Math.PI;
const colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
const attr = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(name: string, type: T) => attribute(name, type) as unknown as Node<T>;
const passed = <T extends 'float' | 'vec2' | 'vec3' | 'vec4'>(type: T, name: string) => varyingProperty(type, name) as unknown as Node<T> & { assign(v: unknown): void };
const luminance = (c: Vec3) => dot(c, vec3(0.2126, 0.7152, 0.0722));

export interface AnimalShading {
  atmosphere: Atmosphere;
  waves: LightWaves;
  wind: Wind;
  noise: DataTexture;
  maps: GroundTextures;
}

/** Bends a resting point with the joints that hold it. `rows` is written by GrazerPose. */
const skinned = (rows: UniformArrayNode<'vec4'>) => {
  const base = int(attr('iWho', 'float')).mul(int(ROWS)).toVar(), index = attribute('skinIndex', 'uvec4') as unknown as Record<'x' | 'y' | 'z' | 'w', Node<'uint'>>, weight = attr('skinWeight', 'vec4').toVar();
  const lines = [0, 1, 2].map(() => vec4(0).toVar());
  for (const c of ['x', 'y', 'z', 'w'] as const) {
    const first = base.add(int(index[c]).mul(int(3))).toVar();
    lines.forEach((l, i) => l.addAssign((rows.element(first.add(int(i))) as unknown as Vec4).mul(weight[c])));
  }
  return {
    lines,
    point: (p: Vec3) => vec3(dot(lines[0], vec4(p, 1)), dot(lines[1], vec4(p, 1)), dot(lines[2], vec4(p, 1))),
    vector: (v: Vec3) => vec3(dot(lines[0].xyz, v), dot(lines[1].xyz, v), dot(lines[2].xyz, v)),
    /** Glow of the voice, eyelids, shade of this animal, how much moss grows on it. */
    face: rows.element(base.add(int(JOINT_COUNT * 3))) as unknown as Vec4,
  };
};

/** Skin, painted moss and eyes. Scans are projected in the resting pose, so they stick to the body as it moves. */
export const createHideMaterial = ({ atmosphere, waves, noise, maps }: AnimalShading, rows: UniformArrayNode<'vec4'>): MeshStandardNodeMaterial => {
  const m = new MeshStandardNodeMaterial({ metalness: 0 });
  m.name = 'hide';
  const vRest = passed('vec3', 'vHideRest'), vUp = passed('vec3', 'vHideNormal'), vMasks = passed('vec4', 'vHideMasks'), vFace = passed('vec4', 'vHideFace'), vTurn = [0, 1, 2].map((i) => passed('vec3', `vHideTurn${i}`));
  m.positionNode = Fn(() => {
    const s = skinned(rows), facing = attr('aFacing', 'vec4').xyz, n = s.vector(facing).normalize().toVar();
    vRest.assign(positionGeometry);
    vUp.assign(facing);
    vMasks.assign(attr('aMasks', 'vec4'));
    vFace.assign(s.face);
    vTurn.forEach((v, i) => v.assign(s.lines[i].xyz));
    normalLocal.assign(n);
    return s.point(positionGeometry);
  })();

  const outNormal = property('vec3', 'hideNormal'), outRough = property('float', 'hideRough'), outAo = property('float', 'hideAo'), outGlow = property('vec3', 'hideGlow');
  m.colorNode = Fn(() => {
    const p = vRest, n = vUp.normalize().toVar(), share = n.abs().pow(vec3(5)).toVar();
    share.divAssign(share.x.add(share.y).add(share.z));
    /** Three projections of one scan, blended. `layer`: which one, if the map holds several. */
    const wrap = (map: CompressedTexture, size: number, layer?: Layer) => {
      const at = (uv: Vec2) => { const t = texture(map, uv.div(size)); return (layer ? t.depth(int(LAYERS.indexOf(layer))) : t) as unknown as Vec4; };
      return { x: at(vec2(p.z, p.y.negate())), y: at(vec2(p.x, p.z)), z: at(vec2(p.x, p.y.negate())) };
    };
    const blend = (s: { x: Vec4; y: Vec4; z: Vec4 }) => s.x.mul(share.x).add(s.y.mul(share.y)).add(s.z.mul(share.z));
    const bumpOf = (s: { x: Vec4; y: Vec4; z: Vec4 }) => {
      const b = (v: Vec4) => v.xy.mul(2).sub(1);
      return vec3(0, b(s.x).y, b(s.x).x).mul(share.x).add(vec3(b(s.y).x, 0, b(s.y).y.negate()).mul(share.y)).add(vec3(b(s.z).x, b(s.z).y, 0).mul(share.z));
    };

    const skinScan = wrap(maps.skin.albedoHeight, A.hideTile), skinBump = wrap(maps.skin.surface, A.hideTile);
    const grain = blend(skinScan).toVar(), rough = blend(skinBump).toVar();
    const blotch = texture(noise, vec2(p.z.mul(0.42).add(p.x.mul(0.2)), p.y.mul(0.5).add(p.x.mul(0.31)))).toVar(), fine = texture(noise, vec2(p.z.sub(p.x).mul(1.9), p.y.mul(1.9))).toVar();
    // Dusky above, pale below, with soft blotches and a scatter of light freckles.
    const under = smoothstep(0.35, -0.6, n.y.add(blotch.r.sub(0.5).mul(0.7))).toVar();
    const base = mix(mix(colour(A.hide), colour(A.hideDark), smoothstep(0.38, 0.72, blotch.g).mul(0.7)), colour(A.belly), under.mul(0.8)).toVar();
    base.assign(mix(base, colour(A.belly).mul(1.1), smoothstep(0.68, 0.78, fine.b).mul(0.35)));
    base.mulAssign(luminance(grain.rgb).mul(1.6).add(0.45));
    base.mulAssign(mix(vec3(1), vec3(0.62, 0.52, 0.5), smoothstep(0.3, 0.02, p.y))); // dusty feet

    const bend = bumpOf(skinBump).mul(0.8).toVar(), roughness = rough.z.mul(0.35).add(0.42).toVar(), occlusion = rough.w.toVar();
    // Painted moss lies under the real tufts and shows between them.
    const cover = smoothstep(0.32, 0.6, vMasks.y.sub(vFace.w.oneMinus().mul(0.62)).add(grain.a.sub(0.5).mul(-0.4)).add(fine.r.sub(0.5).mul(0.5))).toVar();
    If(cover.greaterThan(0.01), () => {
      const green = blend(wrap(maps.albedoHeight, A.mossTile, 'moss')).toVar(), relief = wrap(maps.surface, A.mossTile, 'moss');
      const hue = mix(colour(G.mossDeep), colour(G.mossFresh), smoothstep(0.36, 0.64, blotch.r.mul(0.6).add(fine.g.mul(0.2)).add(vFace.z.mul(0.2))));
      base.assign(mix(base, hue.mul(luminance(green.rgb)).mul(2.3).add(green.rgb.mul(0.12)), cover));
      bend.assign(mix(bend, bumpOf(relief).mul(1.3), cover));
      roughness.assign(mix(roughness, float(0.85), cover));
    });

    // Eyes: a dark, wet globe with an amber ring and a wide, level pupil.
    const glow = vec3(0).toVar(), c = vec3(...EYE.at), local = vec3(p.x.abs(), p.y, p.z).sub(c).toVar(), d = local.length().toVar();
    const isEye = step(d, EYE.radius * 1.03).mul(step(0.05, vMasks.x)).toVar();
    If(isEye.greaterThan(0.5), () => {
      const e = local.div(d).toVar(), side = e.x.mul(0.47).add(e.z.mul(0.88)).toVar(), out = e.x.mul(0.88).sub(e.z.mul(0.47)).toVar();
      const ring = vec2(side, e.y).length().toVar(), pupil = smoothstep(0.7, 1.1, vec2(side.div(0.6), e.y.div(0.46)).length()).toVar();
      const iris = mix(colour(A.iris), colour(A.iris).mul(vec3(0.3, 0.16, 0.1)), smoothstep(0.5, 0.76, ring)).mul(fine.a.mul(0.5).add(0.7));
      const ball = mix(vec3(0.006, 0.004, 0.005), iris, pupil.mul(smoothstep(0.84, 0.7, ring)).mul(step(0, out))).add(vec3(0.02, 0.012, 0.01));
      // Lids close from above, and a little from below.
      const lid = smoothstep(-0.05, 0.05, e.y.sub(mix(float(0.86), float(-0.62), vFace.y))).max(smoothstep(-0.05, 0.05, mix(float(-0.95), float(-0.6), vFace.y).sub(e.y))).toVar();
      // Skin like around it, and a dark line where they meet.
      const seam = smoothstep(0.18, 0.07, e.y.add(0.44).sub(side.mul(side).mul(0.42)).abs()).mul(smoothstep(0.75, 1, vFace.y));
      base.assign(mix(ball, base.mul(seam.mul(-0.86).add(1)), lid));
      roughness.assign(mix(float(0.05), float(0.6), lid));
      bend.mulAssign(lid.mul(0.3));
      occlusion.assign(1);
      glow.addAssign(colour(A.iris).mul(0.05).mul(pupil).mul(lid.oneMinus()).mul(smoothstep(0.84, 0.6, ring)).mul(vFace.x.mul(3).add(0.3)));
    });

    const local2 = n.add(bend.mul(A.relief)).toVar();
    const world = vec3(dot(vTurn[0], local2), dot(vTurn[1], local2), dot(vTurn[2], local2)).normalize().toVar();
    outNormal.assign(world);
    outRough.assign(mix(roughness, roughness.mul(0.5), wetness).clamp(0.04, 1));
    outAo.assign(occlusion.mul(vMasks.x.mul(0.92).add(0.08)));
    // Pores along the neck. Light runs up them in time with the voice.
    const along = p.z.negate().sub(0.9).div(1.5).clamp(0, 1), beat = sin(along.mul(7).sub(time.mul(2.4))).mul(0.5).add(0.5), pore = vMasks.z.mul(cover.mul(0.8).oneMinus()).toVar();
    base.assign(mix(base, colour(A.pore).mul(0.7), pore.mul(0.6)));
    glow.addAssign(colour(A.pore).mul(pore).mul(vFace.x.mul(beat.mul(0.85).add(0.15)).mul(A.poreGlow).add(atmosphere.stars.mul(0.12))));
    outGlow.assign(glow.add(base.mul(waves.around(positionWorld.xz)).mul(world.y.mul(0.5).add(0.5)).mul(CONFIG.waves.ground)));
    return vec4(base.mul(wetness.mul(0.3).oneMinus()), 1);
  })();
  m.normalNode = cameraViewMatrix.mul(vec4(outNormal, 0)).xyz.normalize();
  m.roughnessNode = outRough;
  m.aoNode = outAo;
  m.emissiveNode = outGlow;
  m.outputNode = vec4(output.rgb, 0); // see standsClear in plantMaterials.ts
  return m;
};

/**
 * Everything thin that grows on the animal: tufts of moss, small leaves, the ear fans, and the flowers that somebody has planted
 * there. `flowers`: colour of each, and how far it is open. Below zero it is no flower but a sprout with slim leaves.
 */
export const createCoatMaterial = ({ atmosphere, waves, wind, noise }: AnimalShading, rows: UniformArrayNode<'vec4'>, flowers: UniformArrayNode<'vec4'>): TranslucentMaterial => {
  const m = new TranslucentMaterial({ metalness: 0, side: DoubleSide });
  m.name = 'coat';
  const vNormal = passed('vec3', 'vCoatNormal'), vCoat = passed('vec4', 'vCoatKind'), vTint = passed('vec3', 'vCoatTint'), vGlow = passed('float', 'vCoatGlow'), vShade = passed('float', 'vCoatShade');
  m.positionNode = Fn(() => {
    const s = skinned(rows), kind = attr('aCoat', 'vec4').toVar(), n = s.vector(attr('normal', 'vec3')).normalize().toVar(), at = s.point(positionGeometry).toVar(), fan = step(0.5, kind.x).mul(step(kind.x, 1.5)).toVar();
    const push = wind.gust(at.xz).mul(0.5).add(sin(time.mul(2.1).add(kind.w.mul(31)).add(positionGeometry.z.mul(3))).mul(0.12).mul(wind.strength));
    at.xz.addAssign(wind.direction.mul(push.mul(kind.y.mul(kind.y)).mul(0.045).mul(fan.oneMinus())));
    // Thin fans tremble while the animal sings.
    at.addAssign(n.mul(sin(time.mul(19).add(kind.z.mul(3))).mul(kind.y.mul(kind.y)).mul(s.face.x).mul(fan).mul(0.006)));
    vNormal.assign(n);
    vGlow.assign(s.face.x);
    const wide = texture(noise, vec2(positionGeometry.z.mul(0.42).add(positionGeometry.x.mul(0.2)), positionGeometry.y.mul(0.5).add(positionGeometry.x.mul(0.31)))).level(int(0)).r;
    vTint.assign(mix(colour(G.mossDeep), colour(G.mossFresh), smoothstep(0.34, 0.66, wide.mul(0.6).add(kind.w.mul(0.25)).add(s.face.z.mul(0.16)))));
    // Where the moss has not come yet, its tufts are still below the skin.
    const moss = s.face.w, patch = wide.mul(0.7).add(kind.w.mul(0.3)), leaf = step(1.5, kind.x), up = mix(smoothstep(-0.1, 0.1, mix(float(0.24), float(1.02), moss).sub(patch)), smoothstep(0.6, 0.8, moss.add(kind.w.sub(0.5).mul(0.4))), leaf);
    If(kind.x.lessThan(2.5), () => { at.subAssign(mix(n, s.vector(vec3(0, 1, 0)).normalize(), leaf).mul(up.oneMinus().mul(0.26)).mul(fan.oneMinus())); }).Else(() => {
      const f = (flowers.element(int(attr('iWho', 'float')).mul(int(WORN)).add(int(kind.w.add(0.5)))) as unknown as Vec4).toVar(), open = f.w.abs().toVar(), slim = step(f.w, -0.001).toVar(), part = attr('aShade', 'float').toVar();
      const scale = s.vector(vec3(0, 1, 0)).length().mul(CONFIG.wildlife.grazers.young.flowers.wide).mul(smoothstep(0, 0.4, open)).toVar(), unfold = smoothstep(0.3, 1, open).toVar();
      const right = cross(n, s.vector(vec3(0, 0, 1))).normalize().toVar(), front = cross(right, n), out = right.mul(cos(kind.z)).add(front.mul(sin(kind.z))).toVar();
      // part: 0 green leaves, 1 the outer petals, 2 the inner ones, 3 the heart.
      const inner = smoothstep(1.5, 1.6, part).toVar(), heart = step(2.5, part).toVar(), green = step(part, 0.5).toVar();
      const lean = mix(mix(mix(float(0.12), float(1.22), unfold), mix(float(0.05), float(0.66), unfold), inner), float(1.38), green).mul(slim.mul(green.oneMinus()).mul(-0.45).add(1)).add(kind.y.mul(0.26).mul(unfold)).toVar();
      const long = mix(mix(mix(float(1), float(0.66), inner), float(0.24), heart), float(0.95), green).mul(kind.y).mul(slim.mul(0.35).add(1)).mul(scale).toVar();
      at.addAssign(out.mul(long.mul(sin(lean))).add(n.mul(long.mul(cos(lean)).add(scale.mul(green.oneMinus()).mul(0.42)).add(heart.mul(scale).mul(kind.y.oneMinus().mul(0.16))))));
      at.addAssign(wind.direction.x.mul(push).mul(right).mul(0.02).mul(kind.y));
      n.assign(n.mul(sin(lean)).sub(out.mul(cos(lean))).normalize());
      vNormal.assign(n);
      vTint.assign(mix(f.xyz, vTint.mul(1.5), green.max(slim.mul(kind.y.oneMinus().mul(0.9)))));
      kind.z.assign(part);
    });
    vCoat.assign(kind);
    vShade.assign(mix(attr('aShade', 'float'), float(1), step(2.5, kind.x)));
    normalLocal.assign(n.mul(step(0, dot(n, atmosphere.lampDirection)).mul(2).sub(1)));
    return at;
  })();

  const outThrough = property('vec3', 'coatThrough'), outGlow = property('vec3', 'coatGlow');
  m.colorNode = Fn(() => {
    const kind = vCoat.x, up = vCoat.y, across = vCoat.z, random = vCoat.w;
    const isFan = step(0.5, kind).mul(step(kind, 1.5)).toVar(), isFlower = step(2.5, kind).toVar(), isLeaf = step(1.5, kind).mul(isFlower.oneMinus()).toVar();
    const tuft = vTint.mul(up.mul(1.15).add(0.32)).mul(random.mul(0.5).add(0.78)).toVar();
    // Ear fans: pleated skin between fine ribs, coral at the rim.
    const rib = sin(across.mul(28)).toVar(), sheet = mix(colour(A.fanInner), colour(A.fanRim), smoothstep(0.25, 1, up)).mul(rib.mul(0.16).add(0.92)).toVar();
    const spots = smoothstep(0.62, 0.8, sin(across.mul(14)).mul(0.5).add(0.5)).mul(smoothstep(0.1, 0.02, up.sub(0.8).abs())).toVar();
    const leaf = mix(colour(CONFIG.forest.leaf.emerald), colour(CONFIG.forest.leaf.lime), random).mul(up.mul(0.6).add(0.6));
    const heart = step(2.5, across), petal = mix(vTint.mul(up.mul(0.55).add(0.5)), colour(A.pore), heart.mul(0.8)), blossom = step(0.5, across).mul(isFlower).toVar();
    const albedo = mix(mix(mix(tuft, sheet, isFan), leaf, isLeaf), petal, isFlower).toVar();
    outThrough.assign(mix(albedo.mul(vec3(1.5, 1.35, 0.6)).mul(up.mul(0.8).add(0.1)), sheet.mul(vec3(1.7, 0.95, 0.7)).mul(rib.mul(0.2).add(0.8)), isFan));
    const song = vGlow.mul(sin(up.mul(6).sub(time.mul(2.4)).sub(2)).mul(0.4).add(0.6)).toVar();
    outGlow.assign(sheet.mul(song).mul(0.5).add(colour(A.pore).mul(spots).mul(song.mul(A.poreGlow * 0.6).add(atmosphere.stars.mul(0.1)))).mul(isFan));
    outGlow.addAssign(petal.mul(blossom).mul(atmosphere.stars.mul(sin(time.mul(0.7).add(random.mul(9))).mul(0.12).add(0.62)).add(vGlow.mul(0.3))));
    outGlow.addAssign(albedo.mul(waves.around(positionWorld.xz)).mul(up.mul(0.8).add(0.4)).mul(CONFIG.waves.ground));
    return vec4(albedo, 1);
  })();
  const toEye = cameraPosition.sub(positionWorld), face = vNormal.normalize(), pleat = cos(vCoat.z.mul(28)).mul(0.25).mul(step(0.5, vCoat.x)).mul(step(vCoat.x, 1.5));
  const facing = face.add(cross(face, vec3(0, 0.3, 0.95)).mul(pleat));
  m.normalNode = cameraViewMatrix.mul(vec4(facing.mul(step(0, dot(facing, toEye)).mul(2).sub(1)), 0)).xyz.normalize();
  m.roughnessNode = mix(float(0.7), float(0.32), wetness);
  m.aoNode = vShade.mul(vCoat.y.mul(0.55).add(0.45).max(step(0.5, vCoat.x)));
  m.emissiveNode = outGlow;
  m.receivedShadowPositionNode = positionWorld.add(atmosphere.lampDirection.mul(0.05));
  m.transmission = ({ lightDirection, lightColor }) => {
    const behind = dot(normalView, lightDirection).negate().max(0), glare = dot(positionViewDirection, lightDirection).negate().max(0).pow(5);
    return lightColor.mul(outThrough).mul(behind.mul(0.75).add(glare.mul(0.9)).add(0.08)).mul(PI_INVERSE);
  };
  m.outputNode = vec4(output.rgb, 0);
  return m;
};

