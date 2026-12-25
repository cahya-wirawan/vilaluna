// The night on which every flower opens: the plants around the visitor let their seeds go, and the closest flowers ring as they open.
import { CONFIG } from '../config.ts';
import { flowering } from '../rendering/flowering.ts';
import type { Seeds } from '../rendering/seeds.ts';
import type { Color } from 'three/webgpu';
import type { Flower, Plant } from './forestPlan.ts';
import { heir } from './growth.ts';

const B = CONFIG.wonders.bloom;
type Place = { x: number; y: number; z: number };

export interface Meadow {
  seeds: Seeds;
  flowersNear(at: Place, within: number): Flower[];
  plantsNear(at: Place, within: number): Plant[];
  hueAt(at: Place, individual?: number): Color;
  /** Height of the ground at a place if grass grows there, or null. */
  meadow(at: Place): number | null;
}

export class OpenNight {
  /** A flower close by has just opened. */
  onOpen: (flower: Flower) => void = () => {};
  private readonly meadow: Meadow;
  private wait = 0;
  private look = 0;
  /** Plants around the visitor that have seeds. */
  private near: Plant[] = [];
  private readonly opened = new Set<Flower>();
  private ring = 0;

  constructor(meadow: Meadow) {
    this.meadow = meadow;
  }

  /** `amount`: how far the night has got. `inside`: in the cave, where none of it is seen. */
  update(dt: number, amount: number, feet: Place & { yaw: number }, inside: boolean): void {
    const { meadow } = this;
    flowering.amount.value = amount;
    if (amount <= 0) { this.opened.clear(); this.near = []; return; }
    if (inside || dt <= 0) return;
    if ((this.look -= dt) < 0) {
      this.look = 0.5;
      this.near = meadow.plantsNear(feet, B.seeds.within).filter((p) => p.kind !== 'tree' && Math.abs(p.y - feet.y) < 14 && heir(p.species, p.individual) !== null);
    }
    this.ring -= dt;
    if (this.ring < 0) {
      this.ring = 0.45;
      const next = meadow.flowersNear(feet, 13).find((f) => !this.opened.has(f) && flowering.at(f) > 0.35);
      // One after the other, however many open at the same time.
      if (next) { this.opened.add(next); this.onOpen(next); }
    }
    if (!this.near.length || (this.wait -= dt * amount) > 0) return;
    this.wait = (0.5 + Math.random()) / B.seeds.rate;
    // Flowers have more seeds than ferns and reeds.
    let plant = this.near[Math.floor(Math.random() * this.near.length)];
    for (let i = 0; i < 2 && plant.kind !== 'bell'; i++) plant = this.near[Math.floor(Math.random() * this.near.length)];
    if (Math.random() > flowering.at(plant)) return;
    let from: Place = { x: plant.x, y: plant.y + plant.height * 0.85, z: plant.z };
    // Most come from small plants down in the grass, where one is looking, and many of those within reach.
    if (Math.random() < B.seeds.grass) {
      const way = feet.yaw + (Math.random() + Math.random() - 1) * 1.2, far = 1.1 + (B.seeds.within - 1.1) * Math.random() ** 2, at = { x: feet.x - Math.sin(way) * far, y: feet.y, z: feet.z - Math.cos(way) * far }, ground = meadow.meadow(at);
      if (ground !== null) from = { ...at, y: ground + 0.15 };
    }
    const own = (plant.individual + Math.random() * 0.4) % 1;
    meadow.seeds.release(from, 1, { kind: heir(plant.species, plant.individual), colour: meadow.hueAt(from, own), rising: Math.random() < B.seeds.rising });
  }
}
