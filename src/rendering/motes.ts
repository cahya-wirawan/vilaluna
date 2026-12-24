import { AdditiveBlending, BufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, exp, float, Fn, hash, instanceIndex, positionGeometry, sin, smoothstep, step, texture, uint, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from './atmosphere.ts';
import type { GardenMap } from './gardenMap.ts';
import { mapUv } from './mapUv.ts';
import { nightHue, shadeOf } from './night.ts';
import type { Wind } from './wind.ts';
import { worldTime } from './worldTime.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const M = CONFIG.night.motes;

/**
 * Small lights that drift through the air at night, in the colours of the region. Each belongs to a place in the world:
 * the field of lights wraps around as you walk. One draw call, and nothing by day.
 */
export class Motes {
  readonly mesh: Mesh;

  constructor(atmosphere: Atmosphere, wind: Wind, field: DataTexture, garden: GardenMap) {
    const g = new InstancedBufferGeometry(), m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = M.count;
    m.name = 'mote';
    m.fog = false;
    const vLight = varyingProperty('vec3', 'vMoteLight') as unknown as Vec3 & { assign(v: unknown): void }, vAt = varyingProperty('vec2', 'vMoteAt') as unknown as Node<'vec2'> & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const seed = uint(instanceIndex).mul(uint(11)), r = [0, 1, 2, 3, 4].map((i) => hash(seed.add(uint(i * 70001 + 5)))) as unknown as Float[], t = worldTime, turn = r[3].mul(6.283);
      const wrap = (v: Float, eye: Float) => v.sub(eye).div(M.wide).fract().sub(0.5).mul(M.wide).add(eye);
      const drift = wind.direction.mul(t.mul(r[4].mul(0.12).add(0.05))), x = wrap(r[0].mul(M.wide).add(drift.x).add(sin(t.mul(0.31).add(turn)).mul(0.9)), cameraPosition.x), z = wrap(r[1].mul(M.wide).add(drift.y).add(sin(t.mul(0.27).add(turn.mul(1.7))).mul(0.9)), cameraPosition.z);
      const land = garden.lawn((texture(field, mapUv(vec2(x, z))) as unknown as { level(n: number): Vec4 }).level(0) as unknown as Vec4, vec2(x, z)).toVar() as unknown as Vec4;
      // They stay near the ground, and above the ponds of the fen.
      const ground = land.r.max(CONFIG.world.fen.water).toVar(), p = vec3(x, ground.add(r[2].pow(1.7).mul(M.high)).add(0.18).add(sin(t.mul(0.53).add(turn.mul(2.3))).mul(0.14)), z).toVar();
      const range = p.sub(cameraPosition).length().toVar(), beat = sin(t.mul(r[4].mul(0.5).add(0.45)).add(turn.mul(3))).mul(0.5).add(0.5);
      const seen = smoothstep(M.wide * 0.5, M.wide * 0.34, range).mul(smoothstep(0.5, 1.5, range)).mul(step(-14, land.r));
      vLight.assign(nightHue(x, ground, shadeOf(vec2(x, z), r[4])).mul(beat.mul(beat).mul(0.9).add(0.1)).mul(seen).mul(atmosphere.stars).mul(M.glow));
      vAt.assign(positionGeometry.xy);
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, size = float(M.size).mul(r[3].mul(0.9).add(0.6)).max(range.mul(0.0011)).mul(3.6);
      return p.add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size)));
    })();
    m.fragmentNode = Fn(() => {
      const d = vAt.dot(vAt).toVar();
      return vec4(vLight.mul(exp(d.mul(-34)).add(exp(d.mul(-4.5)).mul(0.1)).mul(smoothstep(1, 0.6, d))).add(vLight.dot(vec3(0.33)).mul(exp(d.mul(-60)))), 1);
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'motes';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 55;
    this.mesh.visible = false;
  }

  update(stars: number): void {
    this.mesh.visible = stars > 0.02;
  }
}
