import { Vector4, type Node } from 'three/webgpu';
import { attribute, cos, Fn, int, normalLocal, positionGeometry, sin, varying, varyingProperty, vec2, vec3 } from 'three/tsl';
import { worldTime } from './worldTime.ts';
import { sharedArray } from './shared.ts';

type Vec3 = Node<'vec3'>;

/** A stone that hovers: its middle, how far it rises, its place in the rhythm, and how long it takes to rise and to turn. */
export interface Hover { x: number; y: number; z: number; bob: number; phase: number; riseSeconds: number; turnSeconds: number }

/**
 * Slow movement of hovering stones. Many of them share one mesh; `aItem` tells which stone a vertex belongs to, and 0
 * stands for everything that keeps still. The surface is painted where the stone rests, so its pattern moves with it.
 */
export class Drift {
  private readonly data: Vector4[] = [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 1, 1)];
  private readonly turned = varyingProperty('vec2', 'vDriftTurn') as unknown as Node<'vec2'> & { assign(v: unknown): void };

  constructor(stones: Hover[]) {
    for (const s of stones) this.data.push(new Vector4(s.x, s.y, s.z, s.bob), new Vector4(s.phase, 0, s.riseSeconds, s.turnSeconds));
  }

  /** For the vertex stage. */
  position(): Vec3 {
    return Fn(() => {
      const list = sharedArray(this.data, 'vec4'), item = int(attribute('aItem', 'float') as unknown as Node<'float'>).mul(2).toVar();
      const at = (list.element(item) as unknown as Node<'vec4'>).toVar(), pace = (list.element(item.add(1)) as unknown as Node<'vec4'>).toVar();
      const beat = worldTime.div(pace.z).add(pace.x).mul(6.283).toVar(), angle = sin(worldTime.div(pace.w).mul(6.283).add(pace.x.mul(20))).mul(1.6).mul(at.w.greaterThan(0).select(1, 0)).toVar();
      const c = cos(angle).toVar(), s = sin(angle).toVar(), turn = (v: Vec3) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
      this.turned.assign(vec2(c, s));
      normalLocal.assign(turn(attribute('normal', 'vec3') as unknown as Vec3));
      const rise = sin(beat).add(sin(beat.mul(0.37)).mul(0.5)).mul(at.w);
      return turn(positionGeometry.sub(at.xyz)).add(at.xyz).add(vec3(sin(beat.mul(0.61)).mul(at.w).mul(0.3), rise, 0));
    })() as unknown as Vec3;
  }

  /** Where a point rests, and which way the surface faces there. */
  readonly rest = varying(attribute('position', 'vec3')) as unknown as Vec3;
  readonly restNormal = varying(attribute('normal', 'vec3')) as unknown as Vec3;

  /** Turns a direction along with its stone. For the fragment stage. */
  turn(v: Vec3): Vec3 {
    const { x: c, y: s } = this.turned as unknown as { x: Node<'float'>; y: Node<'float'> };
    return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) as unknown as Vec3;
  }
}
