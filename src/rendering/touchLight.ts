import { Color, Vector4, type Node } from 'three/webgpu';
import { exp, float, Fn, If, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import type { LightWaves } from './lightWaves.ts';
import { worldTime } from './worldTime.ts';
import { each, sharedArray, sharedCount, upTo } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Vec4 = Node<'vec4'>;
type Float = Node<'float'>;
const T = CONFIG.touch, SLOTS = 10;

/**
 * Light that answers a hand. In a tree it gathers under the palm, then runs up the sap into the
 * crown. A flower opens and glows. Up to ten plants remember a touch at the same time; the shaders
 * find out from the root of a plant whether it is one of them.
 */
class TouchLight {
  private readonly hands = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, -1e4)); // where the hand lay, and since when
  private readonly plants = Array.from({ length: SLOTS }, () => new Vector4(1e6, 1e6, 0, 0)); // root x and z, way from the root to the hand, strength
  private readonly handNodes = sharedArray(this.hands, 'vec4');
  private readonly plantNodes = sharedArray(this.plants, 'vec4');
  private readonly count = sharedCount();
  private next = 0;

  begin(root: { x: number; y: number; z: number }, hand: { x: number; y: number; z: number }, strength = 1): void {
    this.hands[this.next].set(hand.x, hand.y, hand.z, worldTime.value);
    this.plants[this.next].set(root.x, root.z, Math.hypot(hand.x - root.x, hand.y - root.y, hand.z - root.z), strength);
    this.next = (this.next + 1) % SLOTS;
    this.update();
  }

  update(): void {
    this.count.value = upTo(this.hands, (h) => worldTime.value - h.w < T.lastsSeconds);
  }

  /** Sums `light` over the touches that belong to the plant at `root`. */
  private over(root: Vec2, light: (hand: Vec4, plant: Vec4, t: Float) => Float): Float {
    return Fn(() => {
      const sum = float(0).toVar();
      each(this.count, (i) => {
        const plant = this.plantNodes.element(i) as unknown as Vec4;
        If(root.sub(plant.xy).length().lessThan(0.02), () => {
          const hand = this.handNodes.element(i) as unknown as Vec4, t = worldTime.sub(hand.w).toVar();
          sum.addAssign(light(hand, plant, t).mul(step(0, t)).mul(plant.w));
        });
      });
      return sum;
    })() as unknown as Float;
  }

  /** Light in a tree. `along`: the way from its root in metres, `at`: the place itself. Stronger by day, to hold its own against the sun. */
  tree(root: Vec2, along: Float, at: Vec3, waves: LightWaves, tint: Vec3 = uniform(new Color(T.sap)) as unknown as Vec3): Vec3 {
    const glow = this.over(root, (hand, plant, t) => {
      const palm = exp(at.sub(hand.xyz).length().div(T.palm).pow(2).negate()).mul(smoothstep(0, 0.45, t)).mul(smoothstep(4.5, 1.2, t)).mul(1.1);
      const front = plant.z.add(t.sub(0.35).max(0).mul(T.climb)).toVar(), off = along.sub(front).toVar();
      const rise = off.greaterThan(0).select(exp(off.div(0.8).pow(2).negate()), exp(off.div(T.trail)).mul(0.42).add(exp(off.div(0.9).pow(2).negate()).mul(0.6)));
      return palm.add(rise.mul(smoothstep(0.2, 0.7, t))).mul(smoothstep(T.lastsSeconds, T.lastsSeconds * 0.45, t));
    });
    return tint.mul(glow).mul(float(T.dayBoost).sub(waves.amount.mul(T.dayBoost - 1)));
  }

  /** A touched lantern-cap swings to and fro, less and less: -1..1. */
  swing(root: Vec2): Float {
    return this.over(root, (_hand, _plant, t) => t.mul(2.7).sin().mul(exp(t.mul(-0.42))).mul(smoothstep(0, 0.5, t)));
  }

  /** A lantern-cap stays awake for a while once the light has climbed into it, 0..1. */
  awake(root: Vec2): Float {
    return this.over(root, (_hand, _plant, t) => smoothstep(0.7, 2.2, t).mul(smoothstep(T.lastsSeconds, T.lastsSeconds * 0.5, t))).min(1) as unknown as Float;
  }

  /** How far a touched flower has opened, 0..1. */
  open(root: Vec2): Float {
    return this.over(root, (_hand, _plant, t) => smoothstep(0, 0.9, t).mul(exp(t.mul(-1.8)).mul(t.mul(6).sin()).mul(0.3).add(1)).mul(smoothstep(T.lastsSeconds, T.lastsSeconds * 0.6, t)));
  }

  /** The light of an open flower. */
  flower(root: Vec2): Vec3 {
    return vec3(uniform(new Color(T.seed)) as unknown as Vec3).mul(this.open(root)).mul(T.bloom);
  }
}

export const touchLight = new TouchLight();
