// The light in the seed of a parasol leaf, and in the young leaf that grows from it. From the landing of the great fan tree the seed is a
// small star over the heath.
import { Color, type Mesh, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { LeafSeed } from '../world/leafSeed.ts';
import type { Atmosphere } from './atmosphere.ts';
import { Glows } from './glows.ts';
import { worldTime } from './worldTime.ts';

const L = CONFIG.ownLeaf.light;

export class SeedLight {
  readonly mesh: Mesh;
  private readonly glows: Glows;
  private readonly colour = new Color(L.colour);

  constructor(atmosphere: Atmosphere) {
    this.glows = new Glows('seedlight', 1, false, atmosphere);
    this.mesh = this.glows.mesh;
  }

  /** `night`: 0 by day, 1 at night. */
  update(camera: PerspectiveCamera, seed: LeafSeed, night: number): void {
    const at = seed.light(), { glows } = this;
    glows.begin();
    if (at) {
      const { x, y, z } = camera.position, d = Math.hypot(at.x - x, at.y - y, at.z - z), t = worldTime.value, calm = 0.88 + 0.12 * Math.sin(t * 0.9), flare = seed.flare * seed.flare;
      glows.add(at, at.bright, (L.size + L.grows * d) * (1 + 0.55 * flare) * calm, 1, (L.day + (L.night - L.day) * night) * (1 + L.flare * flare) * calm, this.colour);
    }
    glows.end();
  }
}
