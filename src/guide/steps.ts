// Sums for the guide's eyes and feet. No browser code, so that tools/test-guide.ts can run them.
import type { Spot } from '../wildlife/paths.ts';

/** Something to look at, or a direction in radians. */
export type Gaze = { x: number; y: number; z: number } | { yaw: number; pitch: number };
export const isPlace = (g: Gaze): g is { x: number; y: number; z: number } => 'x' in g;

export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const distanceTo = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

/** The direction in which something lies. */
export const lookOf = (g: Gaze, eye: { x: number; y: number; z: number }): { yaw: number; pitch: number } => {
  if (!isPlace(g)) return g;
  const dx = g.x - eye.x, dy = g.y - eye.y, dz = g.z - eye.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.max(-1.35, Math.min(1.35, Math.atan2(dy, Math.hypot(dx, dz)))) };
};

/** Turns a wish to walk to a place into what the walking keys would say, for someone who looks along `yaw`. */
export const rideOn = (out: { x: number; y: number }, from: Spot, to: Spot, yaw: number, speed: number): void => {
  const l = distanceTo(from, to) || 1, dx = (to.x - from.x) / l, dz = (to.z - from.z) / l, sin = Math.sin(yaw), cos = Math.cos(yaw);
  out.x = (dx * cos - dz * sin) * speed;
  out.y = (-dx * sin - dz * cos) * speed;
};

/**
 * The same for someone in the water, who swims where they look: a wish to get to a place, as right, ahead and straight up.
 * `look`: where they look now. `speed` and `rise`: metres per second of a stroke, and of the key that lets them rise.
 */
export const swimOn = (out: { x: number; y: number; lift: number }, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, look: { yaw: number; pitch: number }, pace: number, speed: number, rise: number): void => {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz) || 1, sin = Math.sin(look.yaw), cos = Math.cos(look.yaw), c = Math.max(0.35, Math.cos(look.pitch));
  out.x = ((dx * cos - dz * sin) / l) * pace;
  out.y = Math.max(-1, Math.min(1, ((-dx * sin - dz * cos) / l / c) * pace));
  out.lift = Math.max(-1, Math.min(1, (((dy / l) * pace - out.y * Math.sin(look.pitch)) * speed) / rise));
};

/** A line of points to walk along. */
export class Way {
  /** Metres walked so far, along the line. */
  gone = 0;
  readonly length: number;
  private readonly points: readonly Spot[];
  /** Metres from the start to each point. */
  private readonly at: number[] = [0];

  constructor(points: readonly Spot[]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) this.at.push(this.at[i - 1] + distanceTo(points[i - 1], points[i]));
    this.length = this.at[this.at.length - 1];
  }

  /** The place some metres further on. */
  ahead(metres: number): Spot {
    const s = Math.min(this.length, this.gone + metres), { at, points } = this, i = Math.max(1, at.findIndex((d) => d >= s)), k = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), a = points[i - 1], b = points[i];
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }

  /** Someone who walks along it stands here now. Returns how many metres are left. */
  follow(p: Spot): number {
    // The closest place on the line, not far from where they were.
    const from = this.gone;
    let best = from, least = Infinity;
    for (let s = from; s <= Math.min(this.length, from + 1.6) + 1e-6; s += 0.05) {
      this.gone = s;
      const d = distanceTo(p, this.ahead(0));
      if (d < least - 1e-9) { least = d; best = s; }
    }
    this.gone = best;
    return Math.max(this.length - best, best > this.length - 0.06 ? distanceTo(p, this.points[this.points.length - 1]) : 0);
  }
}
