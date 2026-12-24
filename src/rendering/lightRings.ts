import { Color, Vector4, type Node } from 'three/webgpu';
import { exp, float, Fn, smoothstep, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { worldTime } from './worldTime.ts';
import { each, sharedArray, sharedCount, upTo } from './shared.ts';

type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
const R = CONFIG.rings, SLOTS = 6;

/**
 * Rings of coloured light that spread from one place through everything around: moss, grass, leaves and roots light up
 * as a ring reaches them, and fade behind it. Hums, singing stones, the bridge and falling light use them.
 */
class LightRings {
  private readonly places = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, -1e4)); // middle, and since when
  private readonly looks = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, 1)); // colour times strength, and how far it reaches
  private readonly placeNodes = sharedArray(this.places, 'vec4');
  private readonly lookNodes = sharedArray(this.looks, 'vec4');
  /** Above 0 while any ring is on its way. Costly shaders ask this first. */
  readonly count = sharedCount();
  private next = 0;

  begin(at: { x: number; y: number; z: number }, colour: Color, reach: number, strength = 1): void {
    this.places[this.next].set(at.x, at.y, at.z, worldTime.value);
    this.looks[this.next].set(colour.r * strength, colour.g * strength, colour.b * strength, reach);
    this.next = (this.next + 1) % SLOTS;
    this.update();
  }

  update(): void {
    this.count.value = upTo(this.places, (p, i) => worldTime.value - p.w < this.looks[i].w / R.speed + R.trail * 4);
  }

  /** Light of all rings at a place in the world. */
  at(p: Vec3): Vec3 {
    return Fn(() => {
      const sum = vec3(0).toVar();
      each(this.count, (i) => {
        const place = this.placeNodes.element(i) as unknown as Vec4, look = this.lookNodes.element(i) as unknown as Vec4;
        const d = p.sub(place.xyz).length().toVar(), late = worldTime.sub(place.w).sub(d.div(R.speed)).toVar(); // seconds since the ring came by
        const light = late.lessThan(0).select(exp(late.mul(R.speed / R.width).pow(2).negate()), exp(late.div(-R.trail)).mul(0.75).add(exp(late.mul(R.speed / R.width).pow(2).negate()).mul(0.25)));
        sum.addAssign(look.xyz.mul(light).mul(smoothstep(look.w, look.w.mul(0.3), d)).mul(smoothstep(0, 0.25, worldTime.sub(place.w).add(float(0.05)))));
      });
      return sum;
    })() as unknown as Vec3;
  }
}

export const lightRings = new LightRings();
