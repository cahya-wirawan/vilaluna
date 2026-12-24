import { BufferAttribute, InstancedBufferGeometry, Mesh, NodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { cameraPosition, cross, exp, float, Fn, hash, instanceIndex, mix, positionGeometry, smoothstep, step, texture, uint, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { quality } from '../core/quality.ts';
import type { Atmosphere } from './atmosphere.ts';
import { mapUv } from './mapUv.ts';
import { worldTime } from './worldTime.ts';
import type { Wind } from './wind.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const R = CONFIG.rain, [WIDE, HIGH] = R.box;

/** How hard it rains, 0..1. Also read by the water, which draws a ring for every drop. */
export const rainfall = uniform(0);

/**
 * Soft rain around the camera. Every drop belongs to a fixed place in the world: the box of drops
 * wraps around as you walk. Crowns keep the ground below them drier. One draw call.
 */
export class Rain {
  readonly mesh: Mesh;

  constructor(atmosphere: Atmosphere, wind: Wind, field: DataTexture) {
    const g = new InstancedBufferGeometry(), m = new NodeMaterial();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    m.name = 'rain';
    m.transparent = true;
    m.depthWrite = false;
    m.fog = false;
    const vRain = varyingProperty('vec3', 'vRain') as unknown as Vec3 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const seed = uint(instanceIndex).mul(uint(7)), r = [0, 1, 2, 3].map((i) => hash(seed.add(uint(i * 90001 + 3)))) as unknown as Float[];
      const speed = r[3].mul(1.6).add(R.speed).toVar(), slant = wind.direction.mul(R.slant);
      const fall = vec3(slant.x, -1, slant.y).normalize().toVar(), gone = worldTime.mul(speed).toVar();
      const wrap = (v: Float, size: number, eye: Float) => v.sub(eye).div(size).fract().sub(0.5).mul(size).add(eye);
      const p = vec3(
        wrap(r[0].mul(WIDE).add(fall.x.mul(gone)), WIDE, cameraPosition.x), wrap(r[1].mul(HIGH).add(fall.y.mul(gone)), HIGH, cameraPosition.y), wrap(r[2].mul(WIDE).add(fall.z.mul(gone)), WIDE, cameraPosition.z),
      ).toVar();
      const toEye = cameraPosition.sub(p).toVar(), d = toEye.length().toVar(), side = cross(fall, toEye.div(d)).normalize();
      const land = (texture(field, mapUv(p.xz)) as unknown as { level(n: number): Vec4 }).level(0).toVar();
      const above = p.y.sub(land.r).toVar(), sheltered = land.a.mul(step(above, 9)).mul(step(r[3], 0.82));
      const seen = smoothstep(WIDE * 0.5, WIDE * 0.3, d).mul(smoothstep(0.5, 1.3, d)).mul(sheltered.mul(1.4).oneMinus().clamp(0, 1)).mul(step(0, above));
      vRain.assign(vec3(positionGeometry.x, positionGeometry.y, seen));
      // Never thinner than about a pixel; distant drops grow fainter instead.
      const width = float(R.width).max(d.mul(0.0007));
      return p.add(side.mul(positionGeometry.x.mul(width).mul(step(0.001, seen)))).add(fall.mul(positionGeometry.y.mul(R.length)));
    })();
    m.fragmentNode = Fn(() => {
      const shape = exp(vRain.x.mul(vRain.x).mul(-3)).mul(smoothstep(0, 0.35, vRain.y)).mul(smoothstep(1, 0.75, vRain.y));
      const light = mix(atmosphere.middle, atmosphere.horizon, 0.5).mul(atmosphere.brightness).mul(1.35).add(atmosphere.lampColour.mul(0.035));
      return vec4(light, shape.mul(vRain.z).mul(R.opacity).mul(smoothstep(0, 0.6, rainfall)));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'rain';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 60;
    this.mesh.visible = false;
  }

  update(amount: number): void {
    rainfall.value = amount;
    this.mesh.visible = amount > 0.02;
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = Math.ceil(quality.rainDrops * Math.min(1, amount * 1.3));
  }
}
