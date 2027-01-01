// The light that goes around while the player's garden plays. It draws a tail behind it, and at each plant that sounds a soft ring
// opens and fades, as the notes of the song of the forest do.
import { Color, type Mesh } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Atmosphere } from './atmosphere.ts';
import { Glows } from './glows.ts';
import { worldTime } from './worldTime.ts';

type Place = { x: number; y: number; z: number };
const L = CONFIG.gardenSong.light, N = CONFIG.gardenSong.notesSeen, MOST = 56;

export class GardenLights {
  readonly mesh: Mesh;
  private readonly glows: Glows;
  private readonly notes: { readonly at: Place; readonly colour: Color; readonly size: number; since: number }[] = [];
  private readonly colour = new Color();
  private readonly goal = new Color();
  /** How much of the light is there, 0..1, and where it was last. */
  private seen = 0;
  private trail: readonly Place[] = [];

  constructor(atmosphere: Atmosphere) {
    this.glows = new Glows('gardenlight', MOST, false, atmosphere);
    this.mesh = this.glows.mesh;
  }

  /** It takes on the colour of the plant that it has come to. `now`: at once. */
  tint(colour: Color, now = false): void { this.goal.copy(colour); if (now) this.colour.copy(colour); }

  /** A plant sounds, `late` seconds from now. `size`: 1 for a usual one. */
  note(at: Place, colour: Color, late = 0, size = 1): void {
    this.notes.push({ at, colour, size, since: -late });
    if (this.notes.length > MOST - L.parts - 1) this.notes.shift();
  }

  /** `way`: where the light is, or was so many seconds ago. Null while there is none. */
  update(dt: number, way: (back: number) => Place | null): void {
    const { glows, notes, colour } = this, now = way(0), t = worldTime.value;
    if (now) {
      // Back along its way. Where it was fast, its parts follow each other sooner, or they would be a row of dots.
      const trail = [now];
      for (let back = 0, last = 0; trail.length < L.parts && back < L.parts * L.apart; ) {
        const p = way(back += 0.005), q = trail[trail.length - 1];
        if (!p) break;
        if (back - last >= L.apart || Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) >= L.gap) { trail.push(p); last = back; }
      }
      this.trail = trail;
    }
    this.seen += ((now ? 1 : 0) - this.seen) * (1 - Math.exp(-dt / (now ? 0.35 : 0.5)));
    if (this.seen < 0.01 && !notes.length) { if (this.mesh.visible) { glows.begin(); glows.end(); } return; }
    colour.lerp(this.goal, 1 - Math.exp(-dt / 0.22));
    glows.begin();
    // From the end to the front, so that the head lies on top.
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i], k = i / Math.max(1, L.parts - 1), a = t * 1.5 + i * 1.9, off = 0.05 * k;
      glows.add({ x: p.x + Math.sin(a) * off, y: p.y + Math.sin(a * 1.3) * off, z: p.z + Math.cos(a) * off }, this.seen * (i ? 0.55 * (1 - k) ** 1.3 : 1), L.size[0] + (L.size[1] - L.size[0]) * (i ? 0.35 + 0.65 * k : 0), 1, i ? 1.1 : 1.9 + 0.2 * Math.sin(t * 2.1), colour);
    }
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i], s = (n.since += dt) / N.seconds;
      if (s >= 1) { notes.splice(i, 1); continue; }
      if (s < 0) continue;
      const open = 1 - (1 - s) ** 3;
      glows.add(n.at, N.seen * Math.min(1, s * 9) * (1 - s) ** 1.4, n.size * (N.size[0] + (N.size[1] - N.size[0]) * open), 0.25 * (1 - s), 1.25, n.colour);
    }
    glows.end();
  }
}
