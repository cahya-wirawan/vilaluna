// The canyon as a solid: sampled height grids, density volumes and the masks baked from them.
import { CONFIG } from '../src/config.ts';
import { noise2 } from '../src/world/noise.ts';
import {
  baseHeight, causewayDistance, clamp, CLIFFS, farRimDistance, heathDistance, inFen, lipCalm, onRamp, onTower, poolAt, rampAside, rampHalfLength, rampMask, rimDistance, smooth, strata, strataScale, streamDistance, terraceEdge, valeDistance, wallDistance,
} from '../src/world/terrainShape.ts';

const W = CONFIG.world;

// ---------------------------------------------------------------- height grids

/** Sampled base height with a blurred uphill direction, used to push cliff rock in and out. */
export class HeightGrid {
  nx: number; nz: number; h: Float32Array; gx: Float32Array; gz: Float32Array; slope: Float32Array;
  x0: number; z0: number; c: number;
  constructor(x0: number, z0: number, x1: number, z1: number, c: number, blur: number) {
    this.x0 = x0; this.z0 = z0; this.c = c;
    const nx = (this.nx = Math.round((x1 - x0) / c) + 1), nz = (this.nz = Math.round((z1 - z0) / c) + 1);
    this.h = new Float32Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) this.h[k * nx + i] = baseHeight(x0 + i * c, z0 + k * c);
    let b = this.h;
    const r = Math.max(1, Math.round(blur / c));
    for (let pass = 0; pass < 2; pass++) {
      const t = new Float32Array(nx * nz), u = new Float32Array(nx * nz);
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        let s = 0;
        for (let o = -r; o <= r; o++) s += b[k * nx + clamp(i + o, 0, nx - 1)];
        t[k * nx + i] = s / (2 * r + 1);
      }
      for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        let s = 0;
        for (let o = -r; o <= r; o++) s += t[clamp(k + o, 0, nz - 1) * nx + i];
        u[k * nx + i] = s / (2 * r + 1);
      }
      b = u;
    }
    this.gx = new Float32Array(nx * nz); this.gz = new Float32Array(nx * nz); this.slope = new Float32Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const a = k * nx + i;
      const dx = (b[k * nx + Math.min(nx - 1, i + 1)] - b[k * nx + Math.max(0, i - 1)]) / (2 * c);
      const dz = (b[Math.min(nz - 1, k + 1) * nx + i] - b[Math.max(0, k - 1) * nx + i]) / (2 * c);
      const l = Math.hypot(dx, dz);
      const steep = l > 0.7 ? smooth(0.7, 1.7, l) * (1 - onRamp(x0 + i * c, z0 + k * c)) : 0;
      this.gx[a] = l > 1e-5 ? (dx / l) * steep : 0;
      this.gz[a] = l > 1e-5 ? (dz / l) * steep : 0;
      this.slope[a] = l;
    }
  }
  sample(f: Float32Array, x: number, z: number): number {
    const u = clamp((x - this.x0) / this.c, 0, this.nx - 1.001), v = clamp((z - this.z0) / this.c, 0, this.nz - 1.001);
    const i = Math.floor(u), k = Math.floor(v), s = u - i, t = v - k, a = k * this.nx + i;
    return (f[a] * (1 - s) + f[a + 1] * s) * (1 - t) + (f[a + this.nx] * (1 - s) + f[a + this.nx + 1] * s) * t;
  }
}

// ---------------------------------------------------------------- density volumes

export class Volume {
  grid: HeightGrid; x0: number; y0: number; z0: number; c: number; nx: number; ny: number; nz: number; d: Float32Array;
  constructor(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number, detail: number) {
    this.x0 = x0; this.y0 = y0; this.z0 = z0; this.c = c;
    const nx = (this.nx = Math.round((x1 - x0) / c) + 1), ny = (this.ny = Math.round((y1 - y0) / c) + 1), nz = (this.nz = Math.round((z1 - z0) / c) + 1);
    const g = (this.grid = new HeightGrid(x0, z0, x1, z1, c, Math.max(1.3, c * 1.2)));
    this.d = new Float32Array(new SharedArrayBuffer(nx * ny * nz * 4)); // shared with the mask workers
    const reach = Math.ceil(4.5 / c);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * c, z = z0 + k * c, a = k * nx + i;
      const gx = g.gx[a], gz = g.gz[a], steep = Math.hypot(gx, gz);
      let lo = g.h[a], hi = g.h[a];
      if (steep > 0) for (let o = -reach; o <= reach; o++) {
        const h = g.sample(g.h, x + gx * o * c, z + gz * o * c);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      const scale = steep > 0 ? strataScale(x, z) : 1, tower = steep > 0 ? onTower(x, z) : 0;
      // Falling water has worn the rock behind it smooth.
      const worn = steep > 0 ? 0.3 + 0.7 * smooth(0.9, 2.6, streamDistance(x, z)) : 1;
      const soften = 1 / Math.sqrt(1 + g.slope[a] * g.slope[a]), edge = steep > 0 && valeDistance(x, z) > -5 && valeDistance(x, z) < 4;
      for (let j = 0; j < ny; j++) {
        const y = y0 + j * c, at = (k * ny + j) * nx + i;
        if (y > hi + 1.5) { this.d[at] = 1; continue; }
        if (y < lo - 1.5) { this.d[at] = -1; continue; }
        let h = g.h[a];
        if (steep > 0) {
          const push = strata(x, y, z, scale, tower) * detail * worn * (edge ? lipCalm(x, y, z) : 1);
          h = g.sample(g.h, x + gx * push, z + gz * push);
        }
        this.d[at] = clamp((y - h) * soften, -1, 1);
      }
    }
  }
  /** Hollows out the rock inside a box: x, y and z from, x, y and z to. `distance` is below 0 where there should be air. */
  carve([x0, y0, z0, x1, y1, z1]: readonly number[], distance: (x: number, y: number, z: number) => number): void {
    const range = (from: number, to: number, start: number, n: number) => [Math.max(0, Math.ceil((from - start) / this.c)), Math.min(n - 1, Math.floor((to - start) / this.c))];
    const [i0, i1] = range(x0, x1, this.x0, this.nx), [j0, j1] = range(y0, y1, this.y0, this.ny), [k0, k1] = range(z0, z1, this.z0, this.nz);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = (k * this.ny + j) * this.nx + i;
      this.d[at] = Math.max(this.d[at], clamp(-distance(this.x0 + i * this.c, this.y0 + j * this.c, this.z0 + k * this.c), -1, 1));
    }
  }
  solid(x: number, y: number, z: number): number {
    const i = Math.round((x - this.x0) / this.c), j = Math.round((y - this.y0) / this.c), k = Math.round((z - this.z0) / this.c);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return -1;
    return this.d[(k * this.ny + j) * this.nx + i] < 0 ? 1 : 0;
  }
  /** Topmost ground height at a point. */
  ground(x: number, z: number): number {
    const i = clamp(Math.round((x - this.x0) / this.c), 0, this.nx - 1), k = clamp(Math.round((z - this.z0) / this.c), 0, this.nz - 1);
    for (let j = this.ny - 2; j >= 0; j--) {
      const a = this.d[(k * this.ny + j) * this.nx + i];
      if (a < 0) {
        const b = this.d[(k * this.ny + j + 1) * this.nx + i];
        return this.y0 + (j + a / (a - b)) * this.c;
      }
    }
    return this.y0;
  }
}

// ---------------------------------------------------------------- baked masks

export type Occupied = (x: number, y: number, z: number) => boolean;

export const createOccupancy = (inner: Volume[], middle: Volume, farGrid: HeightGrid): Occupied => (x, y, z) => {
  for (const v of inner) {
    const a = v.solid(x, y, z);
    if (a >= 0) return a === 1;
  }
  const b = middle.solid(x, y, z);
  if (b >= 0) return b === 1;
  return y < farGrid.sample(farGrid.h, x, z);
};

const RAYS = 56;
const rays = Array.from({ length: RAYS }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / RAYS), a = i * 2.399963;
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
});

export const skyVisibility = (occupied: Occupied, x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
  const s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a;
  const tx = 1 + s * nx * nx * a, ty = s * b, tz = -s * nx, bx = b, by = s + ny * ny * a, bz = -ny;
  let open = 0, total = 0;
  for (const [u, v, w] of rays) {
    const dx = tx * u + bx * v + nx * w, dy = ty * u + by * v + ny * w, dz = tz * u + bz * v + nz * w;
    // Rays heading down reach lit ground rather than sky, so they count for less.
    const weight = dy > 0 ? 1 : 0.35;
    total += weight;
    let t = 0.75, step = 0.5, hit = 0;
    while (t < 70) {
      if (occupied(x + dx * t, y + dy * t, z + dz * t)) { hit = 1 - 0.55 * smooth(2, 60, t); break; }
      t += step; step *= 1.28;
    }
    open += weight * (1 - hit);
  }
  return open / total;
};

export const bakeMasks = (occupied: Occupied, position: Float32Array, normal: Float32Array): Uint8Array => {
  const out = new Uint8Array((position.length / 3) * 4);
  for (let i = 0, o = 0; i < position.length; i += 3, o += 4) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    out[o] = 255 * clamp(skyVisibility(occupied, x, y, z, normal[i], normal[i + 1], normal[i + 2]), 0, 1);
    if (x < -120 || x > 195 || z < -222 || z > 95) continue;
    const pool = poolAt(x, z), stream = streamDistance(x, z);
    const ground = baseHeight(x, z), nearGround = smooth(3.5, 1, Math.abs(y - ground));
    const wall = wallDistance(x, z), rim = rimDistance(x, z), heath = heathDistance(x, z), fen = inFen(x, z), moor = smooth(6, -2, heath);
    const streamBed = smooth(2.6, 0.7, stream);
    out[o + 1] = 255 * clamp(Math.max(pool.rim, 0.55 * streamBed) * nearGround, 0, 1);
    let foot = 0, ramp = 0;
    if (wall < 12 && moor < 1) for (let t = 0; t < CLIFFS.length; t++) {
      const e = z - terraceEdge(t, x, z), m = rampMask(t, x, z);
      if (e < 0.5) foot = Math.max(foot, (1 - m) * Math.exp(Math.min(0, e) / 3));
      // The ways down to the lake are green, with a footpath in their middle.
      const trodden = t === CLIFFS.length - 1 && m > 0 ? 0.62 * Math.exp(-(((rampAside(t, x, z) + 0.7 * noise2(x / 2.3, z / 2.3, W.seed + 301)) / 0.95) ** 2)) : m;
      ramp = Math.max(ramp, trodden * smooth(rampHalfLength(t) + 4, rampHalfLength(t) - 2, Math.abs(e)));
    }
    const damp = Math.max(pool.rim, smooth(7, 1, stream), smooth(-6, 0, wall) * 0.7 * (1 - 0.8 * moor), foot * 0.8, fen ? smooth(0.3, 0, y - W.fen.water) : 0);
    out[o + 2] = 255 * clamp(damp, 0, 1);
    const scree = foot * smooth(-0.1, 0.35, noise2(x / 6, z / 6, W.seed + 300));
    const edge = Math.max(smooth(-7, -1, rim) * smooth(6, 1, rim), smooth(-7, -1, farRimDistance(x, z)), moor * smooth(-5, -1, heath) * smooth(-10, -30, z)) * 0.6;
    // Feet have kept the ways through the fen and the pass clear.
    const way = fen ? 0.46 * Math.exp(-((causewayDistance(x, z) / 1.5) ** 2)) * smooth(0.1, 0.35, y - W.fen.water) : 0, pass = 0.16 * onRamp(x, z);
    out[o + 3] = 255 * clamp(Math.max(ramp * 0.9, streamBed, scree, edge, way, pass), 0, 1);
  }
  return out;
};
