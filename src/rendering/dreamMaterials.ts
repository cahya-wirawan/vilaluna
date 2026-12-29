import { Color, DoubleSide, MeshStandardNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { attribute, cameraPosition, dot, float, Fn, If, mix, normalWorld, positionWorld, sin, smoothstep, step, texture, uniform, varying, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { STUFF } from '../world/dreamShapes.ts';
import type { Atmosphere } from './atmosphere.ts';
import { hill } from './shared.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const C = CONFIG.dreams.keepsakes.colours, tint = (hex: string) => uniform(new Color(hex)) as unknown as Vec3;

/** How much light each of the things gives. */
export const createDreamState = () => ({ glow: uniform(0) });

/** Everything that comes out of the dreams: a small planet, a shell, a cup with dew in it, and the petal. `aPart`: see `Shape`. */
export const createDreamMaterial = (atmosphere: Atmosphere, noise: DataTexture, { glow }: ReturnType<typeof createDreamState>): MeshStandardNodeMaterial => {
  const m = new MeshStandardNodeMaterial({ metalness: 0, side: DoubleSide }), part = varying(attribute('aPart', 'vec4')) as unknown as Vec4;
  m.name = 'dreams';
  const is = (kind: number) => part.x.sub(kind).abs().lessThan(0.5), u = part.y, v = part.z;
  const cloud = (x: Float, y: Float) => texture(noise, vec2(x, y)) as unknown as Vec4;
  m.colorNode = Fn(() => {
    const colour = vec3(0.5).toVar();
    If(is(STUFF.globe), () => {
      // The same bands as the one in the sky.
      const swirl = cloud(v.mul(1.5) as unknown as Float, u.mul(1.2) as unknown as Float).r.sub(0.5), band = u.mul(1).add(swirl.mul(0.05)), lines = sin(band.mul(41)).mul(0.5).add(sin(band.mul(23).add(1.3)).mul(0.5));
      colour.assign(mix(tint(C.planet[0]), tint(C.planet[1]), smoothstep(-0.7, 0.8, lines)));
      colour.assign(mix(colour, tint(C.planet[2]), smoothstep(0.45, 0.95, sin(band.mul(17).add(4))).mul(0.7)));
    });
    If(is(STUFF.ring), () => { colour.assign(mix(tint(C.planet[1]), tint(C.planet[0]), sin(u.mul(26)).mul(0.5).add(0.5)).mul(smoothstep(0.42, 0.5, u.sub(0.05)).sub(smoothstep(0.5, 0.58, u.sub(0.05))).mul(0.6).oneMinus())); });
    If(is(STUFF.shell), () => {
      const flames = sin(u.mul(92).add(sin(v.mul(6.283)).mul(1.8)).add(cloud(u.mul(3) as unknown as Float, v as unknown as Float).g.mul(3))), back = smoothstep(0.1, 0.7, sin(v.mul(6.283).add(1.57)).mul(0.5).add(0.5));
      colour.assign(mix(tint(C.shell[0]), tint(C.shell[1]), smoothstep(0.1, 0.75, flames).mul(back).mul(0.85)));
      // It is mother-of-pearl where one looks along it.
      const facing = dot(normalWorld, cameraPosition.sub(positionWorld).normalize()).abs(), hue = facing.mul(7).add(u.mul(9));
      colour.assign(mix(colour, vec3(sin(hue), sin(hue.add(2.1)), sin(hue.add(4.2))).mul(0.18).add(vec3(0.72, 0.78, 0.8)), facing.oneMinus().pow(2).mul(0.75)));
    });
    If(is(STUFF.cup), () => {
      const veins = hill(sin(v.mul(6.283 * 9)).div(0.34)).mul(0.35), inner = step(0.5, part.w).mul(step(part.w, 1.5));
      colour.assign(mix(tint(C.cup[0]), tint(C.cup[1]), u.add(cloud(v.mul(2) as unknown as Float, u as unknown as Float).g.sub(0.5).mul(0.4)).clamp(0, 1)).mul(veins.oneMinus()));
      colour.assign(mix(colour, tint(C.cup[2]), inner.mul(0.75)));
    });
    If(is(STUFF.dew), () => { colour.assign(tint(C.dew).mul(0.5)); });
    If(is(STUFF.petal), () => {
      // The veins fan out from its foot, behind whoever sits on it.
      const drift = cloud(v.mul(0.6).add(0.3) as unknown as Float, u.mul(0.6) as unknown as Float).g.sub(0.5), way = v.sub(0.5).div(float(1.22).sub(u)).add(drift.mul(0.05)).toVar(), across = v.sub(0.5).abs().mul(2);
      const veins = hill(sin(way.mul(105)).div(0.42)).mul(0.13).add(hill(sin(way.mul(37).add(0.8)).div(0.12)).mul(0.14)).mul(drift.mul(1.6).add(0.9)), grain = cloud(way.mul(9) as unknown as Float, u.mul(1.3) as unknown as Float).r.sub(0.5).mul(0.22), soft = cloud(v.mul(0.9) as unknown as Float, u.mul(0.9) as unknown as Float).b.sub(0.5).mul(0.25);
      colour.assign(mix(tint(C.petal[0]), tint(C.petal[1]), smoothstep(0.15, 1, u.add(soft)).mul(0.9)));
      // Paler towards its rim, as if it had grown thinner there.
      const rim = vec2(u.sub(0.5), v.sub(0.5)).length().mul(2);
      colour.assign(mix(colour, tint(C.petal[2]), smoothstep(0.5, 0.97, rim).mul(0.62).max(smoothstep(0.62, 0, u).mul(smoothstep(0.3, 0.9, across)).mul(0.4))));
      colour.assign(mix(colour, tint(C.petal[1]).mul(vec3(0.8, 0.45, 0.75)), veins.mul(2.1).clamp(0, 0.6)).mul(grain.mul(1.4).add(1)));
      colour.assign(mix(colour, tint(C.petal[1]), smoothstep(0.93, 1, rim).mul(0.35)));
    });
    return colour;
  })();
  m.roughnessNode = mix(float(0.55), 0.16, step(1.5, part.x).mul(step(part.x, 2.5)).max(step(3.5, part.x).mul(step(part.x, 4.5))));
  m.emissiveNode = Fn(() => {
    const light = vec3(0).toVar(), breath = sin(worldTime.mul(1.1)).mul(0.2).add(0.8), facing = dot(normalWorld, cameraPosition.sub(positionWorld).normalize()).abs(), rim = facing.oneMinus().pow(2.2);
    // A petal lets the light of the sky through.
    If(is(STUFF.petal), () => { light.assign(mix(tint(C.petal[0]), tint(C.petal[1]), u).mul(atmosphere.brightness.mul(0.16).add(0.02))); }).Else(() => {
      const own = tint(C.dew).toVar();
      If(part.x.lessThan(1.5), () => { own.assign(tint(C.planet[0])); });
      If(is(STUFF.shell), () => { own.assign(tint(C.glow)); });
      light.assign(own.mul(rim.mul(0.9).add(0.1).add(is(STUFF.dew).select(float(1.5), float(0)))).mul(breath).mul(glow));
    });
    return light;
  })();
  return m;
};
