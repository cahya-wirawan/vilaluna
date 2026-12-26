// Small helpers for things that move without jumping.
import { Vector3 } from 'three/webgpu';
import type { Spot } from './paths.ts';
import { wrapAngle } from './walker.ts';

/** Animals face -Z when their yaw is 0. */
export const headingTo = (from: Spot, to: Spot): number => Math.atan2(from.x - to.x, from.z - to.z);
/** Share of the way to a goal covered in `dt`, for something that needs `tau` seconds for most of it. */
export const soon = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
export const apart = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
export { wrapAngle };

/** A value that eases toward its goal without jumping or swinging past it. */
export class Eased {
  readonly value = new Vector3();
  private readonly pace = new Vector3();

  constructor(v: Vector3) { this.value.copy(v); }

  follow(goal: Vector3, seconds: number, dt: number): void {
    const w = 2 / seconds, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), { value: v, pace: p } = this;
    const cx = v.x - goal.x, cy = v.y - goal.y, cz = v.z - goal.z, tx = (p.x + w * cx) * dt, ty = (p.y + w * cy) * dt, tz = (p.z + w * cz) * dt;
    p.set((p.x - w * tx) * e, (p.y - w * ty) * e, (p.z - w * tz) * e);
    v.set(goal.x + (cx + tx) * e, goal.y + (cy + ty) * e, goal.z + (cz + tz) * e);
  }
}

/** The same for a single number. */
export class Glide {
  value: number;
  private pace = 0;

  constructor(v: number) { this.value = v; }

  /** Is there at once, and stands still. */
  set(v: number): void { this.value = v; this.pace = 0; }

  follow(goal: number, seconds: number, dt: number): number {
    const w = 2 / seconds, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = this.value - goal, t = (this.pace + w * c) * dt;
    this.pace = (this.pace - w * t) * e;
    return (this.value = goal + (c + t) * e);
  }
}
