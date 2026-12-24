import type { DataTexture, Node } from 'three/webgpu';
import { Vector2, Vector4 } from 'three/webgpu';
import { exp, float, Fn, int, max, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { CONFIG } from '../config.ts';
import { worldTime as time } from './worldTime.ts';
import { each, sharedArray, sharedCount, upTo } from './shared.ts';

type Vec2 = Node<'vec2'>;
type Vec3 = Node<'vec3'>;
type Float = Node<'float'>;
const W = CONFIG.forest.wind, C = CONFIG.answers.wind, CALLS = 2;

/**
 * One wind for the whole world. Gusts are soft patches of noise that travel across the canyon, so
 * you can watch a breeze arrive: grass first, then the trunks lean, limbs follow, leaves flutter.
 */
export class Wind {
  readonly strength = uniform(W.strength);
  readonly direction: ReturnType<typeof uniform<'vec2', Vector2>>;
  private readonly noise: DataTexture;
  /** Gusts that someone has called: where from, since when, and how strong. */
  private readonly calls = Array.from({ length: CALLS }, () => new Vector4(0, 0, -1e4, 0));
  private readonly callNodes = sharedArray(this.calls, 'vec4');
  private readonly called = sharedCount();
  private next = 0;

  constructor(noise: DataTexture) {
    const a = (W.towardsDeg * Math.PI) / 180;
    this.noise = noise;
    this.direction = uniform(new Vector2(Math.sin(a), -Math.cos(a)));
  }

  /** A gust sets out from here, and sweeps over the land in a widening ring. */
  call(x: number, z: number): void {
    this.calls[this.next].set(x, z, time.value, C.strength);
    this.next = (this.next + 1) % CALLS;
    this.update();
  }

  update(): void {
    this.called.value = upTo(this.calls, (c) => time.value - c.z < C.reach / C.speed + C.seconds * 2);
  }

  /** 0 in still air, 1 in the heart of a gust. For use in vertex shaders. */
  gust(xz: Vec2): Float {
    const drift = this.direction.mul(time.mul(W.gustSpeed / W.gustMetres));
    const wide = texture(this.noise, xz.div(W.gustMetres).sub(drift)).level(int(0)).r;
    const fine = texture(this.noise, xz.div(W.gustMetres * 0.31).sub(drift.mul(2.2))).level(int(0)).g;
    const own = smoothstep(0.34, 0.74, wide.mul(0.68).add(fine.mul(0.32)));
    return Fn(() => {
      const sum = own.toVar();
      each(this.called, (i) => {
        const c = this.callNodes.element(i) as unknown as Node<'vec4'>, d = xz.sub(c.xy).length().toVar(), late = time.sub(c.z).sub(d.div(C.speed)).toVar();
        sum.addAssign(late.lessThan(0).select(exp(late.div(0.5).pow(2).negate()), exp(late.div(C.seconds * 0.6).pow(2).negate())).mul(smoothstep(C.reach, C.reach * 0.4, d)).mul(c.w));
      });
      return sum.min(1.15);
    })().mul(this.strength) as unknown as Float;
  }

  /** The same gust, worked out on the CPU, so that you hear the breeze you see. */
  gustAt(x: number, z: number): number {
    const d = this.direction.value, t = time.value * (W.gustSpeed / W.gustMetres), { data, width } = this.noise.image as unknown as { data: Uint8Array; width: number };
    const read = (u: number, v: number, channel: number) => { const wrap = (q: number) => Math.floor((q - Math.floor(q)) * width) % width; return data[(wrap(v) * width + wrap(u)) * 4 + channel] / 255; };
    const wide = read(x / W.gustMetres - d.x * t, z / W.gustMetres - d.y * t, 0), k = W.gustMetres * 0.31, fine = read(x / k - d.x * t * 2.2, z / k - d.y * t * 2.2, 1);
    const s = Math.min(1, Math.max(0, (wide * 0.68 + fine * 0.32 - 0.34) / 0.4));
    let sum = s * s * (3 - 2 * s);
    if (this.called.value) for (const c of this.calls) {
      const d = Math.hypot(x - c.x, z - c.y), late = time.value - c.z - d / C.speed, far = Math.min(1, Math.max(0, (C.reach - d) / (C.reach * 0.6)));
      sum += Math.exp(-((late / (late < 0 ? 0.5 : C.seconds * 0.6)) ** 2)) * far * far * (3 - 2 * far) * c.w;
    }
    return Math.min(1.15, sum) * this.strength.value;
  }

  /**
   * Moves a resting point of a plant. Wood and leaves call this with the same inputs at the same
   * place, so leaves stay attached. Layers: slow trunk sway, then limb motion by `flex`.
   */
  sway(o: { rest: Vec3; root: Vec3; height: Float; flex: Float; phase: Float; individual: Float; gust: Float }): Vec3 {
    const dir = this.direction, side = vec2(dir.y.negate(), dir.x), id = o.individual.mul(6.283);
    const slow = time.mul(0.62).add(id);
    const lift = max(o.rest.y.sub(o.root.y).div(o.height), 0).toVar();
    const bend = lift.pow(1.7).mul(o.height).mul(W.trunkSway).mul(this.strength).toVar();
    const along = bend.mul(o.gust.mul(1.3).add(sin(slow).mul(0.45)).add(0.15));
    const across = bend.mul(sin(slow.mul(0.73).add(1.9)).mul(0.4));

    const reach = o.flex.mul(o.height.sqrt()).mul(W.branchSway).mul(this.strength).toVar();
    const turn = o.phase.mul(6.283).add(id).toVar(), power = o.gust.mul(0.95).add(0.3).toVar();
    const swing = sin(time.mul(1.25).add(turn).add(o.flex.mul(1.6))).add(o.gust.mul(0.8));
    const bob = sin(time.mul(1.72).add(turn.mul(1.7)).add(o.flex.mul(2.1)));
    const roll = sin(time.mul(1.03).add(turn.mul(2.3)));

    const flat = dir.mul(along.add(reach.mul(power).mul(swing))).add(side.mul(across.add(reach.mul(power).mul(roll).mul(0.55))));
    const drop = bend.mul(bend).div(o.height).negate().add(reach.mul(power).mul(bob).mul(0.7));
    return o.rest.add(vec3(flat.x, drop, flat.y));
  }

  /** Quick trembling of a single leaf, in radians. */
  flutter(random: Float, gust: Float): Float {
    const t = time.mul(random.mul(2.4).add(3.1)).add(random.mul(43));
    return sin(t).add(sin(t.mul(1.83).add(1)).mul(0.5)).mul(gust.mul(0.95).add(float(0.1).mul(this.strength))).mul(W.flutter);
  }
}
