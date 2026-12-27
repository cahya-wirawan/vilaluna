// Round lights that always face the camera: the notes of the song of the forest, and lamps that burn far away.
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Color, type Node } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, exp, Fn, mix, positionGeometry, smoothstep, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import type { Atmosphere } from './atmosphere.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Place = { x: number; y: number; z: number };

/** Round lights that always face the camera, all in one draw. `near`: they are never hidden behind anything. */
export class Glows {
  readonly mesh: Mesh;
  private readonly at: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly geometry = new InstancedBufferGeometry();
  private count = 0;
  /** How much brighter they are in full daylight. */
  private readonly sun = uniform(0.75);

  constructor(name: string, most: number, near: boolean, atmosphere: Atmosphere) {
    const g = this.geometry, list = (size: number) => new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.at = list(4); this.look = list(4); this.tint = list(3);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iAt', this.at); g.setAttribute('iLook', this.look); g.setAttribute('iTint', this.tint);
    g.instanceCount = 0;
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: !near });
    m.name = name;
    const vAt = varyingProperty('vec4', 'vGlowAt') as unknown as Vec4 & { assign(v: unknown): void }, vLook = varyingProperty('vec4', 'vGlowLook') as unknown as Vec4 & { assign(v: unknown): void }, vTint = varyingProperty('vec3', 'vGlowTint') as unknown as Vec3 & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const at = attribute('iAt', 'vec4') as unknown as Vec4, look = attribute('iLook', 'vec4') as unknown as Vec4; // xyz, visible 0..1 | size, filled 0..1, brightness, not used
      const size = look.x.max(at.xyz.sub(cameraPosition).length().mul(0.0024));
      const right = (vec4(1, 0, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz, up = (vec4(0, 1, 0, 0).mul(cameraViewMatrix) as unknown as Vec4).xyz;
      vAt.assign(vec4(positionGeometry.xy, at.w, 0));
      vLook.assign(look);
      vTint.assign(attribute('iTint', 'vec3'));
      return at.xyz.add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size)));
    })();
    m.fragmentNode = Fn(() => {
      const r = vAt.xy.length().toVar(), fill = vLook.y, day = atmosphere.brightness.clamp(0, 1);
      const core = exp(r.mul(r).mul(-30)), disc = smoothstep(0.36, 0.22, r), edge = r.sub(0.3).div(0.055), ring = exp(edge.mul(edge).negate()), halo = exp(r.mul(r).mul(-6)).mul(smoothstep(1, 0.55, r));
      const shape = mix(ring.mul(0.85).add(halo.mul(0.16)), disc.mul(0.75).add(core.mul(0.25)).add(halo.mul(0.5)), fill).min(1);
      // In the sun it needs more light of its own to be seen at all.
      const light = mix(vTint, vec3(1), core.mul(fill).mul(0.45)).mul(vLook.z).mul(day.mul(this.sun).mul(fill.oneMinus()).add(1));
      return vec4(light, shape.mul(vAt.z));
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = near ? 70 : 52;
    this.mesh.visible = false;
  }

  begin(): void { this.count = 0; }

  add(at: Place, seen: number, size: number, fill: number, bright: number, tint: Color): void {
    if (seen < 0.004 || this.count >= this.at.count) return;
    const i = this.count++;
    this.at.setXYZW(i, at.x, at.y, at.z, seen);
    this.look.setXYZW(i, size, fill, bright, 0);
    this.tint.setXYZ(i, tint.r, tint.g, tint.b);
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    this.geometry.instanceCount = this.count;
    if (this.count) this.at.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = true;
  }
}
