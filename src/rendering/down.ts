import { BufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, exp, float, Fn, hash, instanceIndex, mix, positionGeometry, sin, smoothstep, step, texture, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from './atmosphere.ts';
import type { GardenMap } from './gardenMap.ts';
import { mapUv } from './mapUv.ts';
import type { Wind } from './wind.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const D = CONFIG.weather.wind.down, [WIDE, HIGH] = D.box;

/**
 * Tiny down that the warm wind carries past, too small to catch. It fills a box around the camera that wraps around as you
 * walk, like the rain. One draw call, and none at all on a usual day.
 */
export class Down {
  readonly mesh: Mesh;
  private readonly amount = uniform(0);

  constructor(atmosphere: Atmosphere, wind: Wind, field: DataTexture, garden: GardenMap) {
    const g = new InstancedBufferGeometry(), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    m.name = 'down';
    m.fog = false;
    const vAt = varyingProperty('vec4', 'vDownAt') as unknown as Vec4 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const seed = uint(instanceIndex).mul(uint(13)), r = [0, 1, 2, 3, 4].map((i) => hash(seed.add(uint(i * 60013 + 9)))) as unknown as Float[], t = worldTime, turn = r[3].mul(6.283);
      const wrap = (v: Float, eye: Float) => v.sub(eye).div(WIDE).fract().sub(0.5).mul(WIDE).add(eye);
      const way = wind.direction.mul(wind.travelled.mul(r[4].mul(0.5).add(0.75)).mul(D.pace));
      const x = wrap(r[0].mul(WIDE).add(way.x).add(sin(t.mul(0.7).add(turn)).mul(0.5)), cameraPosition.x), z = wrap(r[1].mul(WIDE).add(way.y).add(sin(t.mul(0.6).add(turn.mul(1.7))).mul(0.5)), cameraPosition.z);
      const land = garden.lawn((texture(field, mapUv(vec2(x, z))) as unknown as { level(n: number): Vec4 }).level(0) as unknown as Vec4, vec2(x, z)).toVar() as unknown as Vec4;
      // It dances up and down on its way, and stays above the ground and the water.
      const p = vec3(x, land.r.max(CONFIG.world.fen.water).add(r[2].pow(1.4).mul(HIGH)).add(0.3).add(sin(t.mul(1.1).add(turn.mul(2.3))).mul(0.26)), z).toVar();
      const range = p.sub(cameraPosition).length().toVar(), seen = smoothstep(WIDE * 0.5, WIDE * 0.32, range).mul(smoothstep(0.6, 1.6, range)).mul(step(r[4], this.amount));
      const least = range.mul(0.0012), size = float(D.size).mul(r[3].mul(0.8).add(0.6)).toVar(), wide = size.max(least).toVar(), a = turn.add(t.mul(r[4].sub(0.5).mul(3))).toVar();
      // Smaller than a pixel it would only flicker, so it grows fainter instead.
      vAt.assign(vec4(positionGeometry.xy, seen.mul(size.div(wide).pow(1.3)), r[3]));
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;
      const u = positionGeometry.x.mul(a.cos()).sub(positionGeometry.y.mul(a.sin())), v = positionGeometry.x.mul(a.sin()).add(positionGeometry.y.mul(a.cos()));
      return p.add(right.mul(u.mul(wide))).add(up.mul(v.mul(wide)));
    })();
    m.fragmentNode = Fn(() => {
      const p = vAt.xy, r = p.length().toVar(), hairs = sin(p.y.atan(p.x).mul(7)).mul(0.5).add(0.5).mul(smoothstep(0.1, 0.4, r)).mul(smoothstep(1, 0.5, r));
      const light = mix(atmosphere.middle, vec3(1, 0.98, 0.92), 0.7).mul(atmosphere.brightness).mul(1.35).add((atmosphere.lampColour as unknown as Vec3).mul(0.05));
      return vec4(light, exp(r.mul(r).mul(-14)).add(hairs.mul(0.5)).min(1).mul(vAt.z));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'down';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 52;
    this.mesh.visible = false;
  }

  update(amount: number): void {
    this.amount.value = amount;
    this.mesh.visible = amount > 0.02;
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = D.count;
  }
}
