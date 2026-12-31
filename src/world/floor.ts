// The living floor: grass that bends under feet, plants that fold as someone brushes past, and prints that glow at night.
import type { DataTexture } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { Footprints } from '../rendering/footprints.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Presence } from '../wildlife/wildlife.ts';
import type { Foot } from '../wildlife/grazerPose.ts';
import type { Garden } from './garden.ts';

const F = CONFIG.floor, P = F.print;
/** An animal that leaves tracks. */
export interface Walking { /** False for somebody who isn't there yet. */ readonly here?: boolean; readonly x: number; readonly z: number; readonly size: number; readonly walker: { readonly feet: Foot[]; stands(i: number): boolean } }

export class LivingFloor {
  readonly prints: Footprints;
  private readonly ground: Garden;
  private readonly animals: readonly Walking[];
  private readonly stood: boolean[];
  private readonly was = { x: 0, z: 0 };
  private stride = 0;
  private side: -1 | 1 = 1;

  constructor(ground: Garden, noise: DataTexture, animals: readonly Walking[]) {
    this.ground = ground;
    this.animals = animals;
    this.stood = animals.flatMap((a) => a.walker.feet.map(() => true));
    this.prints = new Footprints(noise);
  }

  /** `depth`: how deep the player stands in water. */
  update(feet: Presence, depth: number, night: number, dt: number): void {
    if (dt > 0) {
      const mx = feet.x - this.was.x, mz = feet.z - this.was.z, moved = Math.hypot(mx, mz), jumped = moved > 1.5;
      this.was.x = feet.x; this.was.z = feet.z;
      if (!jumped && depth < 0.25) touchField.press(feet.x, feet.z, mx / dt, mz / dt, dt);
      // Someone who stands still is part of the garden: plants open again around them.
      if (!jumped && feet.speed > 0.25 && depth < 2) touchField.fold(feet.x, feet.z, dt);
      if (!jumped) this.stride += moved;
      if (this.stride > P.stride && moved > 1e-4) {
        this.stride = 0;
        this.side = this.side === 1 ? -1 : 1;
        const fx = mx / moved, fz = mz / moved;
        if (depth < 0.02) this.print(feet.x - fz * P.apart * this.side, feet.y, feet.z + fx * P.apart * this.side, Math.atan2(-fx, -fz), 1, 1, false, night);
      }
      this.animals.forEach((a, n) => a.walker.feet.forEach((f, i) => {
        if (a.here === false) return;
        const stands = a.walker.stands(i), k = n * 4 + i, came = stands && !this.stood[k];
        this.stood[k] = stands;
        if (stands && Math.hypot(f.x - feet.x, f.z - feet.z) < F.wide / 2) touchField.press(f.x, f.z, 0, 0, dt, F.press * 0.75 * a.size);
        if (came) this.print(f.x, f.y, f.z, f.yaw, 1.05 * a.size, 0.55, true, night);
      }));
    }
    touchField.update(feet.x, feet.z, dt);
    this.prints.update(night);
  }

  /** A hand on the ground: the moss lights up around it. */
  touch({ x, y, z }: { x: number; y: number; z: number }, night: number): void {
    touchField.press(x, z, 0, 0, 0.12, 0.34);
    this.print(x, this.ground.ground({ x, y, z }), z, 0, 1.5, 1.2, true, night);
  }

  private print(x: number, y: number, z: number, yaw: number, size: number, strength: number, pad: boolean, night: number): void {
    const height = (x: number, z: number) => this.ground.ground({ x, y: y + 0.1, z }), e = 0.16, slope = (dx: number, dz: number) => Math.max(-0.9, Math.min(0.9, (height(x + dx * e, z + dz * e) - height(x - dx * e, z - dz * e)) / (2 * e)));
    // On a boulder there is no moss that could glow.
    if (night < 0.05 || Math.abs(height(x, z) - y) > 0.14) return;
    this.prints.add({ x, y, z, yaw, ahead: slope(-Math.sin(yaw), -Math.cos(yaw)), aside: slope(Math.cos(yaw), -Math.sin(yaw)), size, strength, side: this.side, pad });
    touchField.light(x, z, pad ? 0.7 * size : 0.75, strength * F.printLight);
  }
}
