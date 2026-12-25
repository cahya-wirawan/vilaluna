// The ground that one kind of animal lives on: a small map of where it can stand, and straight ways between such places.
import type { Spot } from './paths.ts';

export interface Home { x: number; z: number; radius: number }
/** The ground of one level: the land, or the garden on the floating rock. */
export interface Ground { height(x: number, z: number): number; fertility(x: number, z: number): number }
/** Height of the water at a place, -Infinity where there is none. */
export type WaterLevel = (x: number, z: number) => number;
export interface Needs {
  /** Room it needs around its middle, in metres, and the steepest ground it takes. */
  girth: number;
  slope: number;
  /** Deepest water it walks into. */
  depth: number;
}

const CELL = 0.7;
/** Metres between two places that are looked at along a straight way. */
const PROBE = CELL * 0.6;
/** Ground this far above or below most of a home belongs to another place, in metres. */
const STOREY = 4.5;

export class Range {
  readonly home: Home;
  readonly land: Ground;
  readonly level: WaterLevel;
  private readonly n: number;
  private readonly open: Uint8Array;
  private readonly wet: Float32Array;
  /** How many trunks and stones stand in the way at each place. */
  private readonly taken: Uint8Array;
  private readonly trunks: { x: number; z: number; r: number }[] = [];
  private readonly girth: number;

  constructor(land: Ground, level: WaterLevel, home: Home, obstacles: readonly { x: number; z: number; r: number }[], needs: Needs) {
    this.land = land; this.level = level; this.home = home;
    const n = this.n = Math.ceil((home.radius * 2) / CELL) + 1, near = obstacles.filter((o) => Math.hypot(o.x - home.x, o.z - home.z) < home.radius + o.r + needs.girth);
    const heights = new Float32Array(n * n);
    this.open = new Uint8Array(n * n);
    this.wet = new Float32Array(n * n);
    this.taken = new Uint8Array(n * n);
    this.girth = needs.girth;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = land.height(this.x(i), this.z(j));
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i, x = this.x(i), z = this.z(j);
      if (Math.hypot(x - home.x, z - home.z) > home.radius) continue;
      const steep = Math.hypot(heights[k + 1] - heights[k - 1], heights[k + n] - heights[k - n]) / (2 * CELL);
      this.wet[k] = Math.max(0, level(x, z) - heights[k]);
      if (steep < needs.slope) this.open[k] = 1;
    }
    // The tops of rock pillars are flat too, but nobody who walks can get up there.
    const usual = Array.from(heights).filter((_, k) => this.open[k]).sort((a, b) => a - b), middle = usual[usual.length >> 1] ?? 0;
    for (let k = 0; k < n * n; k++) if (Math.abs(heights[k] - middle) > STOREY) this.open[k] = 0;
    // The next step must not be too deep either.
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (Math.max(this.wet[k], this.wet[k - 1], this.wet[k + 1], this.wet[k - n], this.wet[k + n]) > needs.depth) this.open[k] = 0; }
    for (const o of near) this.block(o);
  }

  private around(o: { x: number; z: number; r: number }, each: (k: number) => void): void {
    const { home, n } = this, r = o.r + this.girth, reach = Math.ceil(r / CELL), ci = Math.round((o.x - home.x + home.radius) / CELL), cj = Math.round((o.z - home.z + home.radius) / CELL);
    for (let j = Math.max(0, cj - reach); j <= Math.min(n - 1, cj + reach); j++) for (let i = Math.max(0, ci - reach); i <= Math.min(n - 1, ci + reach); i++) if (Math.hypot(this.x(i) - o.x, this.z(j) - o.z) < r) each(j * n + i);
  }

  /** A trunk or a stone stands here, or is `gone` again. */
  block(o: { x: number; z: number; r: number }, gone = false): void {
    if (gone) { const i = this.trunks.indexOf(o); if (i < 0) return; this.trunks.splice(i, 1); } else this.trunks.push(o);
    this.around(o, (k) => { this.taken[k] += gone ? -1 : 1; });
  }

  private x(i: number): number { return this.home.x - this.home.radius + i * CELL; }
  private z(j: number): number { return this.home.z - this.home.radius + j * CELL; }
  private cell(x: number, z: number): number {
    const i = Math.round((x - this.home.x + this.home.radius) / CELL), j = Math.round((z - this.home.z + this.home.radius) / CELL);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i;
  }

  /** Room to stand here? */
  free(x: number, z: number): boolean {
    const k = this.cell(x, z);
    return k >= 0 && this.open[k] === 1 && this.taken[k] === 0;
  }

  /** Metres to the nearest trunk or stone. */
  room(x: number, z: number): number {
    let least = Infinity;
    for (const o of this.trunks) least = Math.min(least, Math.hypot(x - o.x, z - o.z) - o.r);
    return least;
  }

  /** Depth of the water, roughly. */
  depth(x: number, z: number): number {
    const k = this.cell(x, z);
    return k < 0 ? 0 : this.wet[k];
  }

  /** Somebody who stands too close to a trunk or a stone may still leave, only not through it. */
  leaves(from: Spot, x: number, z: number): boolean {
    const here = this.cell(from.x, from.z), there = this.cell(x, z);
    if (here < 0 || there < 0 || !this.taken[here] || !this.open[there]) return false;
    return this.trunks.every((o) => { const d = Math.hypot(x - o.x, z - o.z); return d > o.r + this.girth * 0.5 || d > Math.hypot(from.x - o.x, from.z - o.z); });
  }

  /** Can it walk straight from one place to the other? */
  clear(from: Spot, to: Spot): boolean {
    const d = Math.hypot(to.x - from.x, to.z - from.z), steps = Math.ceil(d / PROBE);
    let out = this.free(from.x, from.z);
    for (let i = 1; i <= steps; i++) {
      const x = from.x + ((to.x - from.x) * i) / steps, z = from.z + ((to.z - from.z) * i) / steps;
      if (this.free(x, z)) out = true;
      else if (out || !this.leaves(from, x, z)) return false;
    }
    return true;
  }

  /** The same for one place on the way, seen by someone who faces `yaw`: a straight way that is clear stays open all along, also where it cuts a corner. */
  passes(at: Spot, yaw: number): boolean {
    const x = Math.sin(yaw) * PROBE / 2, z = Math.cos(yaw) * PROBE / 2;
    return this.free(at.x, at.z) || this.free(at.x - x, at.z - z) || this.free(at.x + x, at.z + z);
  }

  /** The free place closest to a point. */
  nearest(at: Spot, within = 12): Spot | null {
    if (this.free(at.x, at.z)) return { x: at.x, z: at.z };
    let best: Spot | null = null, least = within;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      if (!this.open[j * this.n + i] || this.taken[j * this.n + i]) continue;
      const d = Math.hypot(this.x(i) - at.x, this.z(j) - at.z);
      if (d < least) { least = d; best = { x: this.x(i), z: this.z(j) }; }
    }
    return best;
  }

  /** Tries a number of places around `from` that can be reached in a straight line, and keeps the one that scores best. */
  pick(rnd: () => number, from: Spot, near: number, far: number, score: (p: Spot) => number, tries = 14): Spot | null {
    let best: Spot | null = null, most = -Infinity;
    for (let i = 0; i < tries; i++) {
      const a = rnd() * Math.PI * 2, r = near + rnd() * (far - near), p = { x: from.x + Math.sin(a) * r, z: from.z + Math.cos(a) * r };
      if (!this.free(p.x, p.z)) continue;
      const s = score(p);
      if (s > most && this.clear(from, p)) { most = s; best = p; }
    }
    return best;
  }

  /** A free place anywhere at home. */
  anywhere(rnd: () => number, score: (p: Spot) => number = () => 0, tries = 24): Spot {
    let best: Spot = { x: this.home.x, z: this.home.z }, most = -Infinity;
    for (let i = 0; i < tries; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * this.home.radius, p = { x: this.home.x + Math.sin(a) * r, z: this.home.z + Math.cos(a) * r };
      if (!this.free(p.x, p.z)) continue;
      const s = score(p);
      if (s > most) { most = s; best = p; }
    }
    return best;
  }
}
