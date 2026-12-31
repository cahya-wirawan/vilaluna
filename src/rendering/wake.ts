import { Color, Vector4, type Node } from 'three/webgpu';
import { exp, float, Fn, sin, smoothstep, uniform, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { qualityName } from '../core/quality.ts';
import { hull } from './hull.ts';
import { each, hill, sharedArray, sharedCount } from './shared.ts';
import { worldTime } from './worldTime.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
const K = CONFIG.boat.wake, SLOTS = qualityName === 'light' ? Math.round(K.points / 2) : K.points, EVERY = K.every * (K.points / SLOTS);

/** What the wandering leaf leaves behind on the water: small waves that spread to both sides, and at night a ribbon of light that fades slowly. */
class Wake {
  private readonly places = Array.from({ length: SLOTS }, () => new Vector4(0, 0, -1e4, 0)); // x, z, since when, how strong
  private readonly nodes = sharedArray(this.places, 'vec4');
  /** Above 0 while there is any of it. The water asks this first. */
  readonly count = sharedCount();
  readonly colour = uniform(new Color('#7dffd0'));
  private next = 0;
  private way = 0;
  private readonly last = { x: 1e6, z: 1e6 };

  /** `at`: a place below the tip of the leaf. `loud`: 1, and more while somebody on it hums. */
  update(at: { x: number; z: number }, boat: { x: number; z: number; yaw: number; pace: number }, loud: number): void {
    hull.update(boat);
    const step = Math.hypot(at.x - this.last.x, at.z - this.last.z);
    this.last.x = at.x; this.last.z = at.z;
    if (step < 1 && Math.abs(boat.pace) > 0.12) {
      this.way += step;
      if (this.way > EVERY) {
        this.way = 0;
        this.places[this.next].set(at.x, at.z, worldTime.value, Math.min(1, Math.abs(boat.pace) / 0.7) * loud);
        this.next = (this.next + 1) % SLOTS;
      }
    }
    this.count.value = this.places.some((p) => worldTime.value - p.z < K.seconds) ? SLOTS : 0;
  }

  /** The slope of the waves at a place on the water, and how much light there is, 0..1. */
  at(p: Vec2): Vec3 {
    return Fn(() => {
      const slope = vec3(0).toVar(), light = float(0).toVar();
      each(this.count, (i) => {
        const place = this.nodes.element(i) as unknown as Vec4, age = worldTime.sub(place.z).max(0).toVar(), away = p.sub(place.xy).toVar(), d = away.length().max(0.02).toVar(), left = smoothstep(K.seconds, K.seconds * 0.25, age).mul(place.w).toVar();
        const front = d.sub(age.mul(0.27)).sub(0.45).toVar(), wave = sin(front.mul(10)).mul(hill(front.div(age.mul(0.05).add(0.22)))).mul(exp(age.mul(-0.34))).mul(place.w);
        slope.addAssign(vec3(away.div(d).mul(wave), 0));
        light.addAssign(hill(d.div(age.mul(K.spreads).add(K.wide))).mul(left).mul(EVERY * 0.9));
      });
      return vec3(slope.xy, exp(light.negate()).oneMinus());
    })() as unknown as Vec3;
  }
}

export const wake = new Wake();
