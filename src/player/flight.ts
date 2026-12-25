// The way of a seed that the player throws: an arc to where they look, and down to whatever is there.
import { CONFIG } from '../config.ts';

const F = CONFIG.planting.flight;
type Place = { x: number; y: number; z: number };
/** What a seed can fall on. */
export interface Below {
  /** The first solid thing along a ray: how far away it is, and how level (1 is flat ground, 0 is a wall). */
  hit(from: Place, towards: Place, reach: number): { distance: number; normal: Place } | null;
  /** Height of the water at a place, or -Infinity. */
  water(at: Place): number;
}
export type Landing = 'solid' | 'water' | 'lost';

export class Flight {
  readonly at: Place;
  private readonly v: Place;
  private time = 0;
  private touches = 0;

  /** `solid`: distance to the first solid thing where one looks. */
  constructor(from: Place, eye: Place, ahead: Place, solid: number, below: Below) {
    this.at = { x: from.x, y: from.y, z: from.z };
    const far = Math.min(solid, F.reach), to = { x: eye.x + ahead.x * far, y: eye.y + ahead.y * far, z: eye.z + ahead.z * far };
    // Nothing there to hit: the ground below that place. It may be far down, then the seed is thrown level and falls.
    if (far < solid) to.y -= below.hit(to, { x: 0, y: -1, z: 0 }, 60)?.distance ?? 60;
    to.y = Math.max(to.y, from.y - 3);
    const dx = to.x - from.x, dz = to.z - from.z, seconds = F.seconds[0] + F.seconds[1] * Math.hypot(dx, dz) + F.seconds[2] * Math.max(0, ahead.y);
    this.v = { x: dx / seconds, y: (to.y - from.y) / seconds + (F.gravity * seconds) / 2, z: dz / seconds };
  }

  /** One step further. Returns where it has come to rest, once it has. */
  step(dt: number, below: Below): Landing | null {
    const { at, v } = this;
    this.time += dt;
    if (this.time > F.longest) return 'lost';
    v.y = Math.max(-F.fastest, v.y - F.gravity * dt);
    const speed = Math.hypot(v.x, v.y, v.z), on = speed * dt, way = { x: v.x / speed, y: v.y / speed, z: v.z / speed }, hit = on > 1e-6 ? below.hit(at, way, on + F.radius) : null, far = hit ? Math.max(0, hit.distance - F.radius) : on;
    const last = at.y;
    at.x += way.x * far; at.y += way.y * far; at.z += way.z * far;
    const level = below.water({ x: at.x, y: last, z: at.z });
    if (at.y <= level + F.radius && last > level - 0.3) { at.y = level + F.radius; return 'water'; }
    if (!hit) return null;
    const { normal: n } = hit, into = v.x * n.x + v.y * n.y + v.z * n.z;
    if (n.y > F.level && v.y <= 0) {
      // A little further than where it touched, so that it lies on an edge and not beside it.
      const left = hit.distance - far + 0.02;
      at.x += way.x * left; at.y += way.y * (left - 0.02) + F.radius; at.z += way.z * left;
      return 'solid';
    }
    // A trunk or a wall. It loses nearly all of its speed there, and slides down.
    if (++this.touches > F.touches) return 'solid';
    const hard = into < -0.6, off = into * (hard ? 1.5 : 1), keeps = hard ? F.keeps : 1;
    v.x = (v.x - n.x * off) * keeps; v.y = Math.min(0, (v.y - n.y * off) * keeps); v.z = (v.z - n.z * off) * keeps;
    at.x += n.x * 0.02; at.y += n.y * 0.02; at.z += n.z * 0.02;
    return null;
  }
}
