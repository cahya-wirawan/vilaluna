// The garden on a floating rock, and the bridge of roots that leads up to it. Below them lies other ground, so
// everything that asks for "the ground at this place" has to say how high up it is.
import type { GardenMap } from '../rendering/gardenMap.ts';
import { inCave } from './caveShape.ts';
import { inDeep } from './deepShape.ts';
import type { TreeRow } from './islands.ts';
import type { Land } from './land.ts';
import type { Physics } from './physics.ts';
import { onRim } from './rimPlan.ts';

/** Written by tools/bake-islands.ts. */
export interface GardenPlan {
  x: number; z: number; radius: number; bottom: number; level: number;
  /** Two square maps around the middle, `half` wide to each side, one value every `cell` metres: height of the floor, and how much grows there. */
  cell: number; half: number; heights: number[]; green: number[];
  plants: TreeRow[];
  /** Steps along the bridge: middle of the path, and the direction to its right. */
  path: number[][]; width: number;
  /** Where people have to stop: two ends, height of the lower and upper edge, and on which side of the bridge it is (0: around the garden). */
  walls: number[][];
  pool: { x: number; z: number; radius: number; level: number };
  /** Direction from the middle toward the bridge, and how far out the bridge ends. */
  entrance: number; ends: number;
}

type Place = { x: number; y: number; z: number };

/** Knows all levels: the land, what floats above it, and the cave below it. */
export class Garden {
  readonly plan: GardenPlan;
  private readonly land: Land;
  private readonly physics: Physics;
  private readonly map: GardenMap;
  /** Whether somebody is on the ledge of the canyon wall, or on the way up to it. */
  rim: (at: Place) => boolean = onRim;

  constructor(plan: GardenPlan, land: Land, physics: Physics, map: GardenMap) {
    this.plan = plan; this.land = land; this.physics = physics; this.map = map;
  }

  /** Whether a place lies above the garden's floor, or just at it. */
  within({ x, y, z }: Place): boolean {
    const { plan } = this;
    return y > plan.level - 1.2 && Math.hypot(x - plan.x, z - plan.z) < plan.radius;
  }

  /** Whether someone stands on the bridge, in the garden or high on the canyon wall, and not on the land. */
  aloft({ x, y, z }: Place): boolean {
    return this.rim({ x, y, z }) || y > this.land.height(x, z) + 1 && y < this.plan.level + 4 && (this.within({ x, y, z }) || this.onBridge(x, y, z));
  }

  private onBridge(x: number, y: number, z: number): boolean {
    return this.plan.path.some(([px, py, pz]) => Math.abs(y - py) < 1.2 && Math.hypot(x - px, z - pz) < 1.6);
  }

  /** Whether someone is in the cave below the land, or in the water below the fen. */
  below({ x, y, z }: Place): boolean {
    return inCave(x, y + 0.4, z) || inDeep(x, y + 0.4, z);
  }

  /** Whether someone is anywhere but on the land itself. */
  apart(at: Place): boolean {
    return this.aloft(at) || this.below(at);
  }

  /** Height of the floor in the garden. */
  height(x: number, z: number): number {
    return this.read(this.plan.heights, x, z);
  }

  /** 0 bare, 1 lush. */
  green(x: number, z: number): number {
    return this.read(this.plan.green, x, z);
  }

  /** Height of the ground below a place, on whichever level that is. */
  ground(at: Place): number {
    if (this.below(at)) return this.physics.groundHeight(at.x, at.z, at.y + 0.6) ?? at.y;
    if (this.within(at)) return this.height(at.x, at.z);
    const land = this.land.height(at.x, at.z);
    return at.y > land + 1 && (this.onBridge(at.x, at.y, at.z) || this.rim(at)) ? this.physics.groundHeight(at.x, at.z, at.y + 0.6, true) ?? land : land;
  }

  /** Grass follows the camera, and there is only one lawn. It grows up here while someone looks at it. */
  update(eye: Place): void {
    const { plan } = this;
    this.map.aloft.value = eye.y > plan.level - 0.3 && Math.hypot(eye.x - plan.x, eye.z - plan.z) < 45 ? 1 : 0;
  }

  private read(from: number[], x: number, z: number): number {
    const { plan } = this, n = Math.sqrt(from.length), u = Math.min(n - 1.001, Math.max(0, (x - plan.x + plan.half) / plan.cell)), v = Math.min(n - 1.001, Math.max(0, (z - plan.z + plan.half) / plan.cell));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i;
    return (from[o] * (1 - a) + from[o + 1] * a) * (1 - b) + (from[o + n] * (1 - a) + from[o + n + 1] * a) * b;
  }
}
