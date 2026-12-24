import { AdditiveBlending, BufferAttribute, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type DataTexture, type Node } from 'three/webgpu';
import { attribute, cos, exp, float, Fn, mix, positionGeometry, sin, smoothstep, step, texture, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { worldTime } from './worldTime.ts';

type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const P = CONFIG.floor.print, MOST = 72;

/** `ahead` and `aside`: slope of the ground along the foot and across it. `pad`: the round foot of an animal, or the mark of a hand. */
export interface Print { x: number; y: number; z: number; yaw: number; ahead: number; aside: number; size: number; strength: number; side: -1 | 1; pad: boolean }

/** Soft light in the moss where someone has stepped. One draw for all prints, and none by day. */
export class Footprints {
  readonly mesh: Mesh;
  private readonly place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private readonly lie = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private readonly mark = new InstancedBufferAttribute(new Float32Array(MOST * 4).fill(-1e4), 4).setUsage(DynamicDrawUsage);
  private next = 0;
  private last = -1e4;

  /** How dark it is around the player: 0 by day, 1 at night and in the cave. */
  private readonly dark = uniform(0);

  constructor(noise: DataTexture) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute('iPlace', this.place);
    g.setAttribute('iLie', this.lie);
    g.setAttribute('iMark', this.mark);
    g.instanceCount = MOST;

    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.name = 'print';
    m.fog = false;
    const vAt = varyingProperty('vec4', 'vPrintAt') as unknown as Vec4 & { assign(v: unknown): void }, vWhere = varyingProperty('vec2', 'vPrintWhere') as unknown as Node<'vec2'> & { assign(v: unknown): void };
    m.positionNode = Fn(() => {
      const at = attribute('iPlace', 'vec4') as unknown as Vec4, lie = attribute('iLie', 'vec4') as unknown as Vec4, mark = attribute('iMark', 'vec4') as unknown as Vec4;
      const age = worldTime.sub(mark.x).toVar(), alive = step(0, age).mul(step(age, P.seconds)).toVar();
      const w = float(P.length).mul(lie.z).mul(mark.w).mul(alive).mul(mix(0.62, 1, lie.w)).toVar(), l = float(P.length).mul(lie.z).mul(alive).toVar();
      const x = positionGeometry.x.mul(w).toVar(), y = positionGeometry.z.negate().mul(l).toVar(), c = cos(at.w), s = sin(at.w); // y runs toward the toes
      // It wells up under the foot, stays a while, and sinks back into the moss.
      const shine = smoothstep(0, 0.35, age).mul(exp(age.mul(-2.4 / P.seconds))).mul(smoothstep(P.seconds, P.seconds * 0.6, age)).mul(mark.y).mul(this.dark);
      vAt.assign(vec4(positionGeometry.x.mul(mark.z), positionGeometry.z.negate(), shine, lie.w));
      const p = vec3(at.x.add(x.mul(c)).sub(y.mul(s)), at.y.add(x.mul(lie.y)).add(y.mul(lie.x)).add(0.022), at.z.sub(x.mul(s)).sub(y.mul(c))).toVar();
      vWhere.assign(p.xz);
      return p;
    })();
    m.fragmentNode = Fn(() => {
      const p = vAt.xy.toVar(), pad = vAt.w;
      const oval = (x: number, y: number, rx: number, ry: number): Float => vec2(p.x.sub(x).div(rx), p.y.sub(y).div(ry)).length();
      // Ball, heel and a narrow outer edge between them; or one round pad with a brighter rim.
      const ball = smoothstep(1, 0.45, oval(-0.06, 0.4, 0.66, 0.46)), heel = smoothstep(1, 0.4, oval(0.04, -0.58, 0.48, 0.34)), edge = smoothstep(1, 0.3, oval(0.22, -0.1, 0.3, 0.5)).mul(0.6);
      const r = p.length(), round = smoothstep(0.95, 0.55, r).mul(smoothstep(0, 0.7, r).mul(0.65).add(0.35));
      const halo = exp(r.mul(r).mul(-3.2)).mul(smoothstep(1, 0.7, r)).mul(0.13);
      const grain = texture(noise, vWhere.mul(1.9)).a.mul(0.6).add(texture(noise, vWhere.mul(5.3)).g.mul(0.4)), speck = smoothstep(0.52, 0.72, grain);
      const shape = mix(ball.max(heel).max(edge), round, pad).mul(speck.mul(1.9).add(0.2)).add(halo);
      const tint = uniform(new Color(P.colour)) as unknown as Node<'vec3'>;
      return vec4(mix(tint, vec3(1), speck.mul(0.35)).mul(shape).mul(vAt.z).mul(P.glow), 1);
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'prints';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  add(p: Print): void {
    const i = this.next;
    this.next = (this.next + 1) % MOST;
    this.place.setXYZW(i, p.x, p.y, p.z, p.yaw);
    this.lie.setXYZW(i, p.ahead, p.aside, p.size, p.pad ? 1 : 0);
    this.mark.setXYZW(i, worldTime.value, p.strength, p.side, 1);
    this.place.needsUpdate = this.lie.needsUpdate = this.mark.needsUpdate = true;
    this.last = worldTime.value;
  }

  update(night: number): void {
    this.dark.value = night;
    this.mesh.visible = night > 0.01 && worldTime.value - this.last < P.seconds;
  }
}
