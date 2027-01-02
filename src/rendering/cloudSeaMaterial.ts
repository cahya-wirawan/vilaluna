import { Color, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { attribute, cameraPosition, float, Fn, If, instanceIndex, log2, mix, output, positionGeometry, positionWorld, smoothstep, texture, uniform, varying, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { qualityName } from '../core/quality.ts';
import type { Atmosphere } from './atmosphere.ts';
import { lightRings } from './lightRings.ts';
import type { Wind } from './wind.ts';
import { worldTime } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const S = CONFIG.cloudSea;

/**
 * The clouds in the valley beyond the Windmoor. The lowest sheet is closed. Above it lie `layers` more, one over the other, and each of them
 * only has what is higher than that: so the hills of cloud get soft, rounded tops, and wisps hang over the hollows between them.
 * Light falls on them from the sun or the planet, and at night some comes from below.
 */
export const createCloudSeaMaterial = (atmosphere: Atmosphere, noise: DataTexture, wind: Wind, layers = 0): MeshBasicNodeMaterial => {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: !layers }), fine = qualityName !== 'light';
  m.name = layers ? 'wisps' : 'sea of clouds';
  m.alphaTest = 0.012;
  const way = wind.direction.mul(worldTime.mul(S.drift)), colour = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;
  const read = (p: Vec2, size: number, pace: number, level: Float) => texture(noise, p.sub(way.mul(pace)).div(size)).level(level) as unknown as Node<'vec4'>;
  const puff = (v: Float) => v.sub(0.5).abs().mul(3.4).min(1).oneMinus().pow(2).oneMinus();
  // Round tops, and creases between them.
  const broad = (p: Vec2, blur: Float) => smoothstep(0.32, 0.68, read(p, S.wide[0], 1, blur.add(2) as unknown as Float).r).mul(0.5).add(puff(read(p, S.wide[1], 1.25, blur.add(2) as unknown as Float).g as unknown as Float).mul(0.32)) as unknown as Float;
  const high = (p: Vec2, blur: Float) => (fine ? broad(p, blur).add(puff(read(p, S.wide[2], 1.6, blur.add(1.4) as unknown as Float).b as unknown as Float).mul(0.18)) : broad(p, blur).add(0.09)) as unknown as Float;
  const depth = attribute('aDepth', 'float') as unknown as Float, vDepth = varying(depth) as unknown as Float, share = layers ? varying(float(instanceIndex).add(1).div(layers)) as unknown as Float : float(0);

  m.positionNode = Fn(() => {
    const p = positionGeometry.toVar();
    p.y.addAssign(broad(p.xz as unknown as Vec2, float(1.5) as unknown as Float).sub(0.4).mul(S.high).mul(smoothstep(-1, 12, depth)));
    if (layers) p.y.addAssign(float(instanceIndex).add(1).div(layers).mul(S.thick));
    return p;
  })();

  m.colorNode = Fn(() => {
    const p = positionWorld, toEye = cameraPosition.sub(p).toVar(), range = toEye.length().toVar(), fall = toEye.y.abs().div(range).max(0.02);
    const blur = log2(range.div(fall).div(300).max(1)).toVar() as unknown as Float, h = high(p.xz as unknown as Vec2, blur).toVar();
    const lamp = atmosphere.lampDirection, towards = lamp.xz.div(lamp.xz.length().max(0.05)), slope = h.sub(high(p.xz.add(towards.mul(S.wide[1] * 0.1)) as unknown as Vec2, blur)).toVar();
    // Thin where land comes up through it, with ragged shores, and right in front of someone who flies.
    const torn = layers && fine ? read(p.xz as unknown as Vec2, S.torn[0], 2.2, blur.add(0.6) as unknown as Float).b.sub(0.5).mul(S.torn[1]).mul(smoothstep(160, 50, range)) : float(0), least = share.mul(0.5).add(0.3).add(torn);
    const shore = smoothstep(0, S.soft, vDepth.sub(share.mul(3)).add(h.sub(0.55).mul(9)));
    const alpha = (layers ? shore.mul(smoothstep(least, least.add(S.wisps), h)).mul(S.veil).mul(smoothstep(2, 14, range)) : shore).toVar();
    const up = atmosphere.radiance(vec3(0, 1, 0)), side = atmosphere.radiance(vec3(towards.x, 0.22, towards.y).normalize()), open = h.mul(0.75).add(share.mul(0.35)).mul(S.deep).add(1 - S.deep * 0.62);
    const low = smoothstep(-0.02, 0.2, lamp.y), sun = (atmosphere.lampColour as unknown as Vec3).mul(slope.mul(S.lit).add(h.mul(0.42)).add(share.mul(0.3)).add(0.16).clamp(0, 1.25)).mul(low).mul(S.sun / Math.PI);
    const light = mix(up, side, 0.5).mul(S.sky).mul(open).add(sun).mul(colour(S.colour)).toVar();
    If(atmosphere.stars.greaterThan(0.01), () => {
      const hues = CONFIG.night.colours.moor, shade = read(p.xz as unknown as Vec2, S.wide[0] * 1.7, 0.6, float(2) as unknown as Float).b, hue = mix(mix(colour(hues[0]), colour(hues[1]), smoothstep(0.38, 0.52, shade)), colour(hues[2]), smoothstep(0.52, 0.66, shade));
      light.addAssign(hue.mul(h.oneMinus().max(0).pow(2)).mul(share.mul(0.8).oneMinus()).mul(S.through).mul(smoothstep(0.35, 0.6, read(p.xz as unknown as Vec2, S.wide[0], 0.4, float(3) as unknown as Float).a).mul(0.8).add(0.2)).mul(atmosphere.stars));
    });
    light.addAssign(lightRings.at(p as unknown as Vec3).mul(h.mul(0.8).add(0.3)).mul(atmosphere.stars.mul(0.75).add(0.25)).mul(S.rings));
    return vec4(light, alpha);
  })();
  m.outputNode = vec4(output.rgb, output.a);
  return m;
};
