// The parasol leaf above the head of somebody who sails through the air. It is a plant like those on the landing, and is drawn with them.
// A hue above 1 says that it is their own, and wears the colours of their journal.
import { CONFIG } from '../config.ts';
import type { Bed } from './crown.ts';
import type { PlantRow } from './plantField.ts';

const L = CONFIG.glide.leaf, STALK = 2.5;
type Place = { x: number; y: number; z: number };
/** `open`: 0..1. `yaw`: where it flies to, in radians. `lean`: how far it leans in a bend, -1..1. */
export interface Hang { eye: Place; open: number; yaw: number; lean: number; speed: number; /** How far the view reaches to the side, in metres at a distance of one. */ wide: number }

export class FlyingLeaf {
  private readonly bed: Bed & { remove(row: PlantRow): void };
  private readonly row: PlantRow = { x: 0, y: -999, z: 0, yaw: 0, scale: 0.01, stretch: 1, hue: 1.35, sky: 1, lean: 0 };
  private there = false;
  private time = 0;

  constructor(bed: Bed & { remove(row: PlantRow): void }) { this.bed = bed; }

  update(dt: number, h: Hang): void {
    const { row, bed } = this;
    if (h.open <= 0) { if (this.there) { this.there = false; bed.remove(row); } return; }
    this.time += dt;
    const k = 1 - (1 - h.open) ** 3, size = L.size * (0.12 + 0.88 * k), sin = Math.sin(h.yaw), cos = Math.cos(h.yaw), bob = L.bob * Math.sin(this.time * 1.7) * k;
    // It comes up from the hand, and goes back there.
    // On a wide screen its stalk moves out of the way.
    const right = L.right * Math.max(1, h.wide / 1.07), ahead = L.ahead, foot = h.eye.y + L.up - STALK * L.size * k - 0.55 * (1 - k) + bob;
    Object.assign(row, { x: h.eye.x + right * cos - ahead * sin, y: foot, z: h.eye.z - right * sin - ahead * cos, yaw: h.yaw, scale: size, lean: -L.lean * h.lean });
    if (this.there) return bed.grow(row);
    this.there = true;
    bed.add(row, 0.37);
  }
}
