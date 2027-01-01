// The light in the seed of a parasol leaf, and in the young leaf that grows from it. From the landing of the great fan tree the seed is a
// small star over the heath. And the light of the first day, which comes from there, with the thread that it leaves behind.
import { Color, type Mesh, type PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { FirstDay } from '../world/firstDay.ts';
import type { LeafSeed } from '../world/leafSeed.ts';
import type { Atmosphere } from './atmosphere.ts';
import { Glows } from './glows.ts';
import { worldTime } from './worldTime.ts';

const L = CONFIG.ownLeaf.light, F = CONFIG.firstDay.light;

export class SeedLight {
  readonly mesh: Mesh;
  private readonly glows: Glows;
  private readonly colour = new Color(L.colour);
  private readonly young = new Color(F.colour);

  constructor(atmosphere: Atmosphere) {
    this.glows = new Glows('seedlight', 2 + F.trail, false, atmosphere);
    this.mesh = this.glows.mesh;
  }

  /** `night`: 0 by day, 1 at night. */
  update(camera: PerspectiveCamera, seed: LeafSeed, first: FirstDay, night: number): void {
    const at = seed.light(), { glows } = this;
    glows.begin();
    if (at) {
      const { x, y, z } = camera.position, d = Math.hypot(at.x - x, at.y - y, at.z - z), t = worldTime.value, calm = 0.88 + 0.12 * Math.sin(t * 0.9), flare = seed.flare * seed.flare;
      glows.add(at, at.bright, (L.size + L.grows * d) * (1 + 0.55 * flare) * calm, 1, (L.day + (L.night - L.day) * night) * (1 + L.flare * flare) * calm, this.colour);
    }
    if (first.shown > 0.01) {
      const { x, y, z } = camera.position, away = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - x, p.y - y, p.z - z), t = worldTime.value, calm = 0.9 + 0.1 * Math.sin(t * 1.3), flare = first.flare * first.flare, bright = F.day + (F.night - F.day) * night, n = first.trail.length, d = away(first.at);
      // The thread gets thinner toward its end, and can't be seen where it would only thicken the light itself.
      first.trail.forEach((p, i) => { const k = 1 - (i + 1) / (n + 1), off = Math.min(1, Math.hypot(p.x - first.at.x, p.y - first.at.y, p.z - first.at.z) / 0.3); glows.add(p, first.shown * k * k * 0.6 * off, (F.size * 0.5 + F.grows * 0.6 * away(p)) * (0.4 + 0.6 * k), 1, bright * 0.8, this.young); });
      glows.add(first.at, first.shown, (F.size + F.grows * d) * (1 + 0.6 * flare + F.glow[0] * first.glow) * calm, 1, bright * (1 + F.flare * flare + F.glow[1] * first.glow) * calm, this.young);
    }
    glows.end();
  }
}
