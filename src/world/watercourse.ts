// Where the water runs. Streams are fitted to the land so that they only ever flow downhill, and the
// ground is then shaped to hold them: level rims around pools, a bed with banks along each stream.
import { CONFIG } from '../config.ts';
import { noise2 } from './noise.ts';

const W = CONFIG.world, S = W.seed;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type Pool = (typeof W.pools)[number];
export interface PoolPoint { inside: number; rim: number }

/** One step along a stream. `y` is the water surface, `half` half the width, `speed` in m/s. */
export interface StreamPoint { x: number; z: number; y: number; half: number; speed: number; steep: number; dx: number; dz: number }
/** `lip` and `foot` index the stream's points. */
export interface Fall { stream: number; lip: number; foot: number }
export interface NearStream { d: number; stream: number; at: number; y: number; half: number; speed: number; steep: number; dx: number; dz: number }

const STEP = 0.3, CELL = 4, REACH = 9;

/** 0 at a pool's centre, 1 at its shore, with a natural wobble. */
export const poolRadius = (p: Pool, x: number, z: number): number =>
  Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) * (1 + 0.16 * noise2(x / 4.5, z / 4.5, S + 100));

export class Watercourse {
  readonly streams: StreamPoint[][];
  readonly falls: Fall[] = [];
  private readonly cells = new Map<number, [stream: number, at: number][]>();

  /** Tells where shallow water lies between the hummocks of the fen. */
  private readonly flooded: (x: number, z: number) => boolean;

  constructor(land: (x: number, z: number) => number, flooded: (x: number, z: number) => boolean) {
    this.flooded = flooded;
    this.streams = W.streams.map((s, n) => this.fit(s.path, s.width, n, land));
    this.streams.forEach((points, stream) => {
      for (let i = 1; i < points.length; i++) {
        if (points[i].steep < 1.1) continue;
        let foot = i;
        while (foot + 1 < points.length && points[foot + 1].steep > 0.7) foot++;
        if (points[i - 1].y - points[foot].y > 2) this.falls.push({ stream, lip: i - 1, foot });
        i = foot;
      }
      // A coarse grid of nearby segments keeps distance queries fast.
      points.forEach((p, at) => {
        const r = Math.ceil(REACH / CELL), cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
        for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) {
          const key = (cx + i + 512) * 1024 + cz + k + 512, list = this.cells.get(key);
          if (list) list.push([stream, at]); else this.cells.set(key, [[stream, at]]);
        }
      });
    });
  }

  private fit(path: [number, number][], width: number, seed: number, land: (x: number, z: number) => number): StreamPoint[] {
    const at = (i: number) => path[clamp(i, 0, path.length - 1)], points: StreamPoint[] = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STEP));
      for (let k = 0; k < n; k++) {
        const t = k / n, c = (q: 0 | 1) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t * t * t);
        points.push({ x: c(0), z: c(1), y: 0, half: width, speed: 0, steep: 0, dx: 0, dz: 0 });
      }
    }
    // A gentle meander, held still at both ends.
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.dx = (b.x - a.x) / l;
      p.dz = (b.z - a.z) / l;
      p.half = width * (1 + 0.24 * noise2(i * STEP / 3.1, seed * 5.3, S + 112));
    });
    const calm = (i: number) => smooth(0, 9, Math.min(i, points.length - 1 - i));
    const bend = points.map((_, i) => 0.62 * calm(i) * noise2(i * STEP / 4.2, seed * 7.7, S + 110));
    points.forEach((p, i) => { p.x -= p.dz * bend[i]; p.z += p.dx * bend[i]; });

    const poolOf = (p: StreamPoint) => W.pools.find((q) => poolRadius(q, p.x, p.z) < 1.0);
    const last = poolOf(points[points.length - 1]), lowest = last ? last.level : -1e9, ground = points.map((p) => land(p.x, p.z));
    let y = poolOf(points[0])?.level ?? ground[0] - 0.1;
    points.forEach((p, i) => {
      const pool = poolOf(p);
      if (pool) y = Math.min(y, pool.level);
      else y = Math.max(lowest, Math.min(y - 0.002, Math.min(ground[i], ground[Math.min(ground.length - 1, i + 1)]) - 0.1));
      p.y = y;
    });
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      p.steep = (a.y - b.y) / Math.max(0.05, Math.hypot(b.x - a.x, b.z - a.z));
      p.speed = clamp(0.38 + 1.9 * Math.sqrt(Math.max(0, p.steep)), 0.38, 2.4);
    });
    return points;
  }

  /** The nearest point on any stream, up to about 9 m away. */
  near(x: number, z: number): NearStream | null {
    const list = this.cells.get((Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512);
    if (!list) return null;
    let best = 1e9, found: NearStream | null = null;
    for (const [stream, at] of list) {
      const points = this.streams[stream], a = points[at], b = points[at + 1];
      if (!b) continue;
      const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      const d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t);
      if (d >= best) continue;
      best = d;
      found = { d, stream, at: at + t, y: lerp(a.y, b.y, t), half: lerp(a.half, b.half, t), speed: lerp(a.speed, b.speed, t), steep: lerp(a.steep, b.steep, t), dx: a.dx, dz: a.dz };
    }
    return found;
  }

  streamDistance(x: number, z: number): number {
    return this.near(x, z)?.d ?? 1e9;
  }

  /** `inside`: 1 at a pool centre, 0 at its shore. `rim`: mineral crust around it. */
  poolAt(x: number, z: number): PoolPoint {
    let inside = 0, rim = 0;
    for (const p of W.pools) {
      const r = poolRadius(p, x, z);
      if (r > 2.2) continue;
      inside = Math.max(inside, clamp(1 - r, 0, 1));
      if (!p.open) rim = Math.max(rim, 1 - smooth(1.02, 1.42, r));
    }
    return { inside, rim };
  }

  /** The pool this point belongs to, if any. */
  nearestPool(x: number, z: number): { pool: Pool; r: number } | null {
    let best: { pool: Pool; r: number } | null = null;
    for (const pool of W.pools) {
      const r = poolRadius(pool, x, z);
      if (r < 1.9 && (!best || r < best.r)) best = { pool, r };
    }
    return best;
  }

  /** Shapes the ground around the water. `h` is the height of the land without it. */
  carve(x: number, z: number, h: number): number {
    const near = this.nearestPool(x, z), land = h;
    if (near) {
      const { pool, r } = near;
      // Travertine-like: a low raised lip, then two shallow shelves down to the bed.
      const bowl = 0.3 * smooth(1, 0.87, r) + 0.3 * smooth(0.79, 0.69, r) + 0.4 * smooth(0.6, 0.1, r);
      const lip = (pool.open ? 0 : 0.12) * smooth(0.99, 1.1, r) * (1 - 0.55 * smooth(1.18, 1.4, r));
      // Cliffs next to a pool stay cliffs.
      const reach = (1 - smooth(1.22, 1.85, r)) * (1 - smooth(1.1, 3, h - pool.level)) * (1 - smooth(1, 2.5, pool.level - h));
      const bed = lerp(h, pool.level - pool.depth * bowl + lip, reach);
      h = pool.open ? Math.min(h, bed) : bed; // the lake goes on around it
    }
    const s = this.near(x, z);
    if (s) {
      const outside = near ? smooth(0.9, 1.04, near.r) : 1, fall = smooth(0.5, 1.2, s.steep), edge = s.half * 1.35;
      const profile = s.d < s.half ? -W.streamDepth * (1 - (s.d / s.half) ** 2) : 0.1 * smooth(s.half, edge, s.d);
      const share = outside * (1 - smooth(edge, edge + lerp(2.3, 0.5, fall), s.d)) * (1 - smooth(1.2, 3, Math.abs(land - s.y)));
      const bed = lerp(h, s.y + profile, share);
      h = s.y < W.fen.water + 0.02 ? Math.min(h, bed) : bed; // no banks where a stream has reached the lake
    }
    return h;
  }

  /** The water surface above a point, or null on dry land. Heights between pools and streams meet at the rim. */
  surface(x: number, z: number): { y: number; calm: number; speed: number; dx: number; dz: number; steep: number; edge: number } | null {
    const near = this.nearestPool(x, z), s = this.near(x, z);
    const inPool = near !== null && near.r < 1.07, inStream = s !== null && s.d < s.half * 1.22;
    // The fen is one sheet of water. The ground decides where it shows.
    if ((near?.pool.open || (!inPool && !inStream)) && this.flooded(x, z)) return { y: W.fen.water, calm: 1, speed: 0, dx: 0, dz: 0, steep: 0, edge: 0.5 };
    if (!inPool && !inStream) return null;
    const still = near ? smooth(1.06, 0.9, near.r) : 0;
    if (inStream && s) {
      const y = inPool ? Math.max(near!.pool.level, lerp(s.y, near!.pool.level, still)) : s.y;
      const run = (1 - still) * (1 - 0.45 * (s.d / s.half) ** 2);
      return { y, calm: still, speed: s.speed * Math.max(0, run), dx: s.dx, dz: s.dz, steep: s.steep * (1 - still), edge: inPool ? Math.min(s.d / s.half, near!.r) : s.d / s.half };
    }
    return { y: near!.pool.level, calm: 1, speed: 0, dx: 0, dz: 0, steep: 0, edge: near!.r };
  }
}
