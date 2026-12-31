// The lake of the Lowfen, as a boat sees it: how much room there is around every place on the water, the way from one place to
// another, and where somebody can step ashore. Read once from the map of the land and the collision world. No browser code.
import { CONFIG } from '../config.ts';
import { alongArch, archAt } from './archPlan.ts';
import type { Physics } from './physics.ts';
import { inFen } from './terrainShape.ts';

const L = CONFIG.boat.lake, WATER = CONFIG.world.fen.water, { x: [X0, X1], z: [Z0, Z1], cell: CELL } = L;
const W = Math.round((X1 - X0) / CELL), H = Math.round((Z1 - Z0) / CELL), STEP = 0.05, BLOCK = 4, WIDE = W / 2, HIGH = H / 2;

type Spot = { x: number; z: number };
/** How far every place is from one of them, by water, in metres. */
export interface Course { to: Spot; far(x: number, z: number): number }
/** Somewhere to stand. `dry`: with dry feet. */
export interface Shore extends Spot { y: number; dry: boolean }

export class Lake {
  /** Room around each cell, in steps of 5 cm. */
  private readonly room = new Uint8Array(W * H);
  private readonly land: { height(x: number, z: number): number };
  private readonly physics: Physics;
  /** The whole lake, from where the boat lies. */
  readonly home: Course;

  constructor(land: { height(x: number, z: number): number }, physics: Physics) {
    this.land = land;
    this.physics = physics;
    const far = new Float32Array(W * H), half = { x: CELL / 2, y: (L.high + 0.08) / 2 }, y = WATER + (L.high - 0.08) / 2, at = (i: number, j: number) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : far[j * W + i]);
    for (let bj = 0; bj < H; bj += BLOCK) for (let bi = 0; bi < W; bi += BLOCK) {
      if (!inFen(X0 + (bi + BLOCK / 2) * CELL, Z0 + (bj + BLOCK / 2) * CELL)) continue;
      for (let j = bj; j < Math.min(H, bj + BLOCK); j++) for (let i = bi; i < Math.min(W, bi + BLOCK); i++) {
        const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
        if (WATER - land.height(x, z) < L.deep) continue;
        // A cell may lie right inside of one of the feet of the arch, and then nothing would be in its way.
        const a = archAt(alongArch(x, z));
        if (a.y - a.r < WATER + L.high && Math.hypot(x - a.x, z - a.z) < a.r) continue;
        if (!physics.blocked({ x, y, z }, half)) far[j * W + i] = 1e3;
      }
    }
    // How far it is to the nearest place that is not free: once down the map and once up again.
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) far[j * W + i] = Math.min(far[j * W + i], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414);
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) far[j * W + i] = Math.min(far[j * W + i], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414);
    for (let k = 0; k < far.length; k++) this.room[k] = Math.min(255, Math.max(0, Math.round((far[k] * CELL - CELL / 2) / STEP)));
    this.home = this.course(CONFIG.boat.home);
  }

  /** Metres from a place on the water to the nearest shore, rock or trunk. 0 where nothing can float. */
  clearance(x: number, z: number): number {
    const u = (x - X0) / CELL - 0.5, v = (z - Z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    if (i < 0 || j < 0 || i + 1 >= W || j + 1 >= H) return 0;
    const { room } = this, o = j * W + i;
    return ((room[o] * (1 - a) + room[o + 1] * a) * (1 - b) + (room[o + W] * (1 - a) + room[o + W + 1] * a) * b) * STEP;
  }

  /** Where there is more room, as a direction. */
  away(x: number, z: number): Spot {
    const d = CELL, dx = this.clearance(x + d, z) - this.clearance(x - d, z), dz = this.clearance(x, z + d) - this.clearance(x, z - d), l = Math.hypot(dx, dz);
    return l < 1e-4 ? { x: 0, z: 0 } : { x: dx / l, z: dz / l };
  }

  /** The boat can get there from where it lies. */
  reaches(x: number, z: number): boolean { return this.home.far(x, z) < Infinity; }

  /** The ways to one place from everywhere on the lake. */
  course(to: Spot): Course {
    const S = CELL * 2, far = new Float32Array(WIDE * HIGH).fill(Infinity), open = new Uint8Array(WIDE * HIGH), spot = (x: number, z: number) => { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i < 0 || j < 0 || i >= WIDE || j >= HIGH ? -1 : j * WIDE + i; };
    for (let j = 0; j < HIGH; j++) for (let i = 0; i < WIDE; i++) open[j * WIDE + i] = this.clearance(X0 + (i + 0.5) * S, Z0 + (j + 0.5) * S) >= L.room ? 1 : 0;
    const start = spot(to.x, to.z), queue: number[] = [];
    if (start >= 0) { far[start] = 0; queue.push(start); }
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q], i = k % WIDE, j = (k - i) / WIDE;
      for (const [a, b, l] of AROUND) {
        const u = i + a, v = j + b, m = v * WIDE + u;
        if (u < 0 || v < 0 || u >= WIDE || v >= HIGH || !open[m]) continue;
        // The middle of the water is the shorter way: nobody likes to scrape along a shore.
        const d = far[k] + l * S * (1 + 0.6 * Math.max(0, 1 - (this.room[v * 2 * W + u * 2] * STEP) / 3));
        if (d < far[m] - 1e-3) { far[m] = d; queue.push(m); }
      }
    }
    return { to: { x: to.x, z: to.z }, far: (x, z) => { const k = spot(x, z); return k < 0 ? Infinity : far[k]; } };
  }

  /** A point some metres further along the way, or null if there is none from here. */
  ahead(course: Course, x: number, z: number, metres = 4): Spot | null {
    const S = CELL * 2;
    let u = X0 + (Math.floor((x - X0) / S) + 0.5) * S, v = Z0 + (Math.floor((z - Z0) / S) + 0.5) * S, best = course.far(u, v);
    // Close to a shore the cell itself may be closed. Then one beside it will do.
    if (best === Infinity) for (let r = 1; r < 4 && best === Infinity; r++) for (const [a, b] of AROUND) { const d = course.far(u + a * r * S, v + b * r * S); if (d < best) { best = d; u += a * r * S; v += b * r * S; } }
    if (best === Infinity) return null;
    for (let i = 0; i < metres / S; i++) {
      let next: Spot | null = null;
      for (const [a, b] of AROUND) { const d = course.far(u + a * S, v + b * S); if (d < best) { best = d; next = { x: u + a * S, z: v + b * S }; } }
      if (!next) return course.to;
      u = next.x; v = next.z;
    }
    return { x: u, z: v };
  }

  /** The place on the lake closest to somebody, or null if it is further than `within`. */
  nearest(x: number, z: number, within: number, room = L.room as number): Spot | null {
    let best: Spot | null = null, least = within;
    for (let dz = -within; dz <= within; dz += 0.5) for (let dx = -within; dx <= within; dx += 0.5) {
      const d = Math.hypot(dx, dz);
      if (d < least && this.clearance(x + dx, z + dz) >= room && this.reaches(x + dx, z + dz)) { least = d; best = { x: x + dx, z: z + dz }; }
    }
    return best;
  }

  /** Where somebody on the water at a place could step ashore: dry ground if there is some, and rather where they look. `yaw`: which way that is. */
  shore(x: number, z: number, yaw: number): Shore | null {
    const { near, far, wet, turns } = L.shore;
    let best: Shore | null = null, least = Infinity;
    for (let r = near; r <= far; r += 0.35) for (let k = -turns; k <= turns; k++) {
      const a = yaw + (k / turns) * L.shore.aside, sx = x - Math.sin(a) * r, sz = z - Math.cos(a) * r, y = this.land.height(sx, sz), under = WATER - y;
      if (under > wet) continue;
      const cost = r + Math.abs(k / turns) * 1.2 + (under > 0.03 ? 1.5 + under * 4 : 0);
      if (cost < least && this.stands(sx, y, sz)) { least = cost; best = { x: sx, y, z: sz, dry: under <= 0.03 }; }
    }
    return best;
  }

  /** There is room for somebody to stand, on ground that is not too steep. */
  private stands(x: number, y: number, z: number): boolean {
    return [[0, 0], [0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]].every(([a, b]) => { const g = this.physics.groundHeight(x + a, z + b, y + 1.95, true, true); return g !== null && Math.abs(g - y) < 0.34; });
  }
}

const AROUND: readonly (readonly [number, number, number])[] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
