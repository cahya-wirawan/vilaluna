// Where large animals can walk, and how to get there. No browser code, so tools/test-animals.ts can run it.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { rimDistance, roaming, wallDistance, watercourse } from '../world/terrainShape.ts';

export interface Obstacle { x: number; z: number; r: number; /** Height of its top. Without it nobody reaches over it. */ top?: number }
export interface Spot { x: number; z: number }

const G = CONFIG.wildlife.grazers;

/** Which ground a grid covers, and who walks there. */
export interface Extent {
  /** Middle, half the width, and size of a cell, in metres. */
  x: number; z: number; half: number; cell: number;
  /** Half the width of the body with some room to spare. */
  girth: number;
  /** For a grid over the whole land: looks at a place only when somebody wants to go there. */
  lazy?: boolean;
}
const TERRACES: Extent = { x: 0, z: 0, half: 70, cell: 0.8, girth: G.girth };

/** The whole land, for the young grazer. */
export const EVERYWHERE: Extent = { x: CONFIG.world.map.x, z: CONFIG.world.map.z, half: CONFIG.world.map.half, cell: 0.8, girth: G.young.girth, lazy: true };
/** The same for people, who are slimmer. */
export const ON_FOOT: Extent = { ...EVERYWHERE, girth: CONFIG.player.radius + 0.18 };

/** A grid over the land. Every free cell knows how much room there is around it. */
export class Paths {
  /** Cost of crossing a cell: 1 in the open, more beside trunks and on slopes, 0 where no grazer fits. */
  private readonly costs: Float32Array;
  /** Whether the cost of a cell has been worked out already. */
  private readonly known: Uint8Array;
  private readonly part: Int32Array;
  private readonly from: Int32Array;
  private readonly spent: Float32Array;
  private readonly closed: Uint8Array;
  private readonly near: Float32Array;
  private readonly planted: Obstacle[] = [];
  private readonly obstacles: Obstacle[];
  private readonly land: Land;
  private readonly extent: Extent;
  private readonly n: number;

  constructor(land: Land, obstacles: Obstacle[], extent = TERRACES) {
    const N = this.n = Math.round((extent.half * 2) / extent.cell);
    this.land = land;
    this.extent = extent;
    this.obstacles = obstacles;
    this.costs = new Float32Array(N * N);
    this.known = new Uint8Array(N * N);
    this.part = new Int32Array(N * N).fill(-1);
    this.from = new Int32Array(N * N);
    this.spent = new Float32Array(N * N);
    this.closed = new Uint8Array(N * N);
    this.near = new Float32Array(N * N).fill(9);
    for (const o of obstacles) this.mark(o);
    if (extent.lazy) return;
    for (let c = 0; c < N * N; c++) this.cost(c);
    // Label connected regions, so a goal can be checked before searching.
    let label = 0;
    const stack: number[] = [], { part, costs } = this;
    for (let s = 0; s < N * N; s++) {
      if (!costs[s] || part[s] >= 0) continue;
      stack.push(s);
      part[s] = label;
      while (stack.length) {
        const c = stack.pop()!;
        for (const d of [1, -1, N, -N]) if (costs[c + d] && part[c + d] < 0) { part[c + d] = label; stack.push(c + d); }
      }
      label++;
    }
  }

  private mark(o: Obstacle): void {
    const N = this.n, reach = o.r + 4, i0 = this.column(o.x - reach), i1 = this.column(o.x + reach), k0 = this.row(o.z - reach), k1 = this.row(o.z + reach);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) this.near[k * N + i] = Math.min(this.near[k * N + i], Math.hypot(this.across(i) - o.x, this.along(k) - o.z) - o.r);
  }

  /** Something new stands in the way: a tree that the player has planted. */
  block(o: Obstacle): void {
    this.planted.push(o);
    this.look(o);
  }

  /** It is gone again. */
  unblock(o: Obstacle): void {
    const i = this.planted.indexOf(o);
    if (i < 0) return;
    this.planted.splice(i, 1);
    this.look(o);
  }

  /** The ground around a place has changed: work it out anew. */
  private look(o: Obstacle): void {
    const N = this.n, reach = o.r + 4;
    for (let k = this.row(o.z - reach); k <= this.row(o.z + reach); k++) for (let i = this.column(o.x - reach); i <= this.column(o.x + reach); i++) {
      this.known[k * N + i] = 0;
      if (!this.extent.lazy) this.cost(k * N + i);
    }
  }

  /** Cost of crossing a cell: 1 in the open, more beside trunks and on slopes, 0 where nobody of this size fits. */
  private cost(c: number): number {
    if (this.known[c]) return this.costs[c];
    this.known[c] = 1;
    const x = this.across(c % this.n), z = this.along(Math.floor(c / this.n));
    let near = this.near[c];
    for (const o of this.planted) near = Math.min(near, Math.hypot(x - o.x, z - o.z) - o.r);
    return (this.costs[c] = this.effort(x, z, near));
  }

  private effort(x: number, z: number, near: number): number {
    const { land, extent: { girth: R, lazy } } = this;
    if (near < R) return 0;
    if (lazy ? roaming(x, z) < R + 0.6 : wallDistance(x, z) > -R - 1.6 || rimDistance(x, z) > -R - 2.4) return 0;
    const water = watercourse(), y = land.height(x, z);
    // The ground under the whole body, not just at its middle, must be fairly even.
    let steepest = 0;
    // Short legs mind small ledges too.
    if (lazy) for (let a = 0; a < 8; a++) steepest = Math.max(steepest, (Math.abs(land.height(x + Math.cos(a * 0.785) * 0.36, z + Math.sin(a * 0.785) * 0.36) - y) / 0.36) * 0.9);
    for (let a = 0; a < 8; a++) for (const d of [0.7, R + 0.35]) steepest = Math.max(steepest, Math.abs(land.height(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) - y) / d);
    if (steepest > G.maxSlope) return 0;
    const pool = water.nearestPool(x, z), stream = water.near(x, z);
    if (pool && !pool.pool.open && pool.r * Math.min(pool.pool.rx, pool.pool.rz) < Math.min(pool.pool.rx, pool.pool.rz) + 0.5) return 0;
    // In the Lowfen water stands nearly everywhere. A hand's breadth is fine.
    if (lazy && y < CONFIG.world.fen.water - 0.22) return 0;
    // Shallow streams may be crossed, falls may not.
    if (stream && stream.d < stream.half + 0.9 && stream.steep > 0.45) return 0;
    const wading = stream && stream.d < stream.half + 0.4 ? 2.5 : 0;
    return 1 + steepest * (lazy ? 4 : 3) + wading + Math.max(0, 2.4 - near) * 1.6;
  }

  private column(x: number): number { return this.at(x - this.extent.x); }
  private row(z: number): number { return this.at(z - this.extent.z); }
  private at(v: number): number { return Math.min(this.n - 2, Math.max(1, Math.floor((v + this.extent.half) / this.extent.cell))); }
  private across(i: number): number { return (i + 0.5) * this.extent.cell - this.extent.half + this.extent.x; }
  private along(k: number): number { return (k + 0.5) * this.extent.cell - this.extent.half + this.extent.z; }
  private cell(p: Spot): number { return this.row(p.z) * this.n + this.column(p.x); }

  free(x: number, z: number): boolean {
    return this.cost(this.cell({ x, z })) > 0;
  }

  /** Every trunk and boulder that is this close to a place. */
  around(p: Spot, reach: number): Obstacle[] {
    return [this.obstacles, this.planted].flatMap((list) => list.filter((o) => Math.abs(o.x - p.x) < reach + o.r && Math.abs(o.z - p.z) < reach + o.r));
  }

  /** How far a place has to move, along x and z, to be `room` metres away from every trunk and boulder. */
  aside(p: Spot, room: number, out: Spot): boolean {
    out.x = out.z = 0;
    for (const list of [this.obstacles, this.planted]) for (const o of list) {
      const dx = p.x - o.x, dz = p.z - o.z, deep = o.r + room;
      if (Math.abs(dx) > deep || Math.abs(dz) > deep) continue;
      const d = Math.hypot(dx, dz) || 1e-3;
      if (d < deep) { out.x += (dx / d) * (deep - d); out.z += (dz / d) * (deep - d); }
    }
    return out.x !== 0 || out.z !== 0;
  }

  /** The nearest free spot that can be reached from `home`. A grid over the whole land can't tell what can be reached, only `route` can. */
  nearest(p: Spot, home: Spot = p, reach = 6): Spot | null {
    const N = this.n, wanted = this.part[this.settle(home)];
    let best: Spot | null = null, close = 1e9;
    const n = Math.ceil(reach / this.extent.cell), ci = this.column(p.x), ck = this.row(p.z);
    for (let k = Math.max(1, ck - n); k <= Math.min(N - 2, ck + n); k++) for (let i = Math.max(1, ci - n); i <= Math.min(N - 2, ci + n); i++) {
      const d = Math.hypot(this.across(i) - p.x, this.along(k) - p.z);
      if (d >= close || d > reach || !this.cost(k * N + i) || (wanted >= 0 && this.part[k * N + i] !== wanted)) continue;
      close = d;
      best = { x: this.across(i), z: this.along(k) };
    }
    return best;
  }

  /** The cell a body stands in, or the closest free one if it has drifted a little too near to something. */
  private settle(p: Spot): number {
    const c = this.cell(p), N = this.n;
    if (this.cost(c)) return c;
    let best = c, close = 1e9;
    for (let k = -4; k <= 4; k++) for (let i = -4; i <= 4; i++) {
      const q = c + k * N + i;
      if (q > 0 && q < N * N && this.cost(q) && i * i + k * k < close) { close = i * i + k * k; best = q; }
    }
    return best;
  }

  /** True when a straight walk between two spots stays on free ground. */
  clear(a: Spot, b: Spot): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.extent.cell * 0.5));
    for (let i = 1; i <= n; i++) if (!this.free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  }

  /** A walk from one spot to another, as a few corner points. Null when there is no way, or it would be longer than `limit`. */
  route(a: Spot, b: Spot, limit = 90, taken?: (p: Spot) => boolean): Spot[] | null {
    const search = this.search(a, b, limit, Infinity, taken);
    for (;;) { const step = search.next(); if (step.done) return step.value; }
  }

  /** The same, a few hundred cells at a time, for long ways that would hold up a frame. One search at a time. `taken`: where somebody stands just now. */
  *search(a: Spot, b: Spot, limit: number, slice = 100, taken: (p: Spot) => boolean = () => false): Generator<void, Spot[] | null> {
    const N = this.n, { cell } = this.extent, start = this.settle(a), goal = this.cell(b), { spent, from, closed } = this;
    if (!this.cost(goal) || !this.cost(start) || this.part[start] !== this.part[goal]) return null;
    spent.fill(Infinity);
    closed.fill(0);
    const heap: [number, number][] = [[0, start]], gi = goal % N, gk = Math.floor(goal / N), hope = this.extent.lazy ? 1.5 : 1; // above 1: a good way soon, not the very best one late
    spent[start] = 0;
    from[start] = -1;
    for (let count = 1; heap.length; count++) {
      const [, c] = pop(heap);
      if (closed[c]) continue;
      closed[c] = 1;
      if (c === goal) break;
      if (count % slice === 0) yield;
      for (let k = -1; k <= 1; k++) for (let i = -1; i <= 1; i++) {
        const n = c + k * N + i;
        if ((!i && !k) || closed[n] || !this.cost(n) || (i && k && (!this.cost(c + i) || !this.cost(c + k * N)))) continue;
        if (n !== goal && taken({ x: this.across(n % N), z: this.along(Math.floor(n / N)) })) continue;
        const s = spent[c] + Math.hypot(i, k) * (this.costs[c] + this.costs[n]) * 0.5;
        if (s >= spent[n] || s * cell > limit * 3) continue;
        spent[n] = s;
        from[n] = c;
        push(heap, [s + Math.hypot((n % N) - gi, Math.floor(n / N) - gk) * hope, n]);
      }
    }
    if (!Number.isFinite(spent[goal])) return null;
    const cells: Spot[] = [];
    for (let c = goal; c >= 0; c = from[c]) cells.push({ x: this.across(c % N), z: this.along(Math.floor(c / N)) });
    cells.reverse();
    // Pull the string tight: keep a corner only where the straight way is blocked.
    const path: Spot[] = [];
    let at: Spot = cells[0], length = 0;
    const passes = (p: Spot, q: Spot) => { const d = Math.hypot(q.x - p.x, q.z - p.z); for (let t = 0.6; t < d; t += 0.4) if (taken({ x: p.x + ((q.x - p.x) * t) / d, z: p.z + ((q.z - p.z) * t) / d })) return false; return this.clear(p, q); };
    for (let i = 1; i < cells.length; i++) if (!passes(at, cells[i])) { length += Math.hypot(cells[i - 1].x - at.x, cells[i - 1].z - at.z); path.push(cells[i - 1]); at = cells[i - 1]; }
    path.push({ x: b.x, z: b.z });
    if (!this.cost(this.cell(a))) path.unshift(cells[0]); // out of the way first, where a tree has been planted right beside it
    return length + Math.hypot(b.x - at.x, b.z - at.z) > limit ? null : path;
  }
}

const push = (h: [number, number][], v: [number, number]): void => {
  let i = h.push(v) - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
};
const pop = (h: [number, number][]): [number, number] => {
  const top = h[0], last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[i][0] <= h[c][0]) break; [h[i], h[c]] = [h[c], h[i]]; i = c; }
  }
  return top;
};
