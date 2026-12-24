import { Vector4, type Node } from 'three/webgpu';
import { exp, float, Fn, smoothstep } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { worldTime } from './worldTime.ts';
import { each, sharedArray, sharedCount, upTo } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const H = CONFIG.hum, RINGS = 4;

/**
 * What a hum does to the plants around it. A ring travels outward from the singer; small plants open
 * as it reaches them, stay open for a while, and close again slowly. The shaders work it out from
 * four uniforms, `at` does the same sums for the sound.
 */
class HumField {
  private readonly rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, -1e4, 0)); // x, z, start, strength
  private readonly nodes = sharedArray(this.rings, 'vec4');
  private readonly count = sharedCount();
  private next = 0;

  begin(x: number, z: number, strength = 1): void {
    this.rings[this.next].set(x, z, worldTime.value, strength);
    this.next = (this.next + 1) % RINGS;
  }

  update(): void {
    const life = H.reach / H.speed + 1 + H.openSeconds + H.staySeconds + H.closeSeconds;
    this.count.value = upTo(this.rings, (r) => worldTime.value - r.z < life);
  }

  /** Seconds until the ring of a hum at `from` opens a plant. */
  delay(from: { x: number; z: number }, plant: { x: number; z: number; individual: number }): number {
    return Math.hypot(plant.x - from.x, plant.z - from.z) / H.speed + plant.individual * 0.6;
  }

  /** 0 closed, 1 open, for a plant that stands at `root`. */
  open(root: Vec2, individual: Float): Float {
    return Fn(() => {
      const most = float(0).toVar();
      each(this.count, (i) => {
        const r = this.nodes.element(i) as unknown as Vec4, d = root.sub(r.xy).length().toVar(), t = worldTime.sub(r.z).sub(d.div(H.speed)).sub(individual.mul(0.6)).toVar();
        const swing = smoothstep(0, H.openSeconds, t).mul(exp(t.max(0).mul(-1.6)).mul(t.mul(5).sin()).mul(0.22).add(1)); // a little too far, then back
        most.assign(most.max(swing.mul(smoothstep(H.staySeconds + H.closeSeconds, H.staySeconds, t)).mul(smoothstep(H.reach, H.reach * 0.6, d)).mul(r.w)));
      });
      return most;
    })() as unknown as Float;
  }

  /** The ring itself as it passes over the ground: 0..1. */
  passing(xz: Vec2): Float {
    return Fn(() => {
      const sum = float(0).toVar();
      each(this.count, (i) => {
        const r = this.nodes.element(i) as unknown as Vec4, d = xz.sub(r.xy).length().toVar(), t = worldTime.sub(r.z).toVar(), x = d.sub(t.mul(H.speed)).div(t.mul(0.35).add(0.7));
        sum.addAssign(exp(x.mul(x).negate()).mul(smoothstep(H.reach * 1.15, H.reach * 0.35, d)).mul(smoothstep(0, 0.4, t)).mul(r.w));
      });
      return sum;
    })() as unknown as Float;
  }
}

export const humField = new HumField();
