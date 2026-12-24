// Smooth ways through the air. A way is a cubic B-spline: its bends change gradually everywhere, and two ways that share
// three points in a row flow into each other without a jolt.

export type Point = readonly [number, number, number];
/** What feels gentle: metres per second, metres per second² ahead and sideways, and radians per second of turning. */
export interface Gentle { speed: number; push: number; side: number; turn: number }
export interface Bearing { x: number; y: number; z: number; /** Direction, one metre long. */ dx: number; dy: number; dz: number; /** Turn to the left per metre, seen from above. */ curve: number }

const FINE = 120;

export class Skyway {
  readonly length: number;
  readonly closed: boolean;
  private readonly points: readonly Point[];
  private readonly segments: number;
  /** Metres from the start to every fine step. */
  private readonly far: Float64Array;
  /** How fast to fly, every `step` metres. */
  private readonly pace: Float64Array;
  private readonly step: number;

  /** `stops`: whether it starts and ends at rest. */
  constructor(points: readonly Point[], gentle: Gentle, { closed = false, starts = false, stops = false }: { closed?: boolean; starts?: boolean; stops?: boolean } = {}) {
    this.closed = closed;
    this.points = closed ? [...points, ...points.slice(0, 3)] : points;
    const n = this.segments = this.points.length - 3, far = this.far = new Float64Array(n * FINE + 1), a = { x: 0, y: 0, z: 0 }, b = { ...a };
    this.place(0, 0, a);
    for (let i = 1; i <= n * FINE; i++) {
      const k = Math.min(n - 1, Math.floor(i / FINE));
      this.place(k, i / FINE - k, b);
      far[i] = far[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      Object.assign(a, b);
    }
    this.length = far[n * FINE];
    // As fast as the bends allow, then slower before each bend and at the ends.
    const m = Math.ceil(this.length * 2) + 1, step = this.step = this.length / (m - 1), v = this.pace = new Float64Array(m), at = {} as Bearing;
    for (let i = 0; i < m; i++) {
      this.at(i * step, at);
      const bend = Math.abs(at.curve);
      v[i] = Math.min(gentle.speed, Math.sqrt(gentle.side / Math.max(1e-5, bend)), gentle.turn / Math.max(1e-5, bend));
    }
    if (starts) v[0] = 0;
    if (stops) v[m - 1] = 0;
    for (let round = 0; round < (closed ? 2 : 1); round++) {
      if (closed) v[0] = v[m - 1] = Math.min(v[0], v[m - 1]);
      for (let i = 1; i < m; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * gentle.push * step));
      for (let i = m - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * gentle.push * step));
    }
  }

  private place(k: number, u: number, out: { x: number; y: number; z: number }): void {
    const [a, b, c, d] = [this.points[k], this.points[k + 1], this.points[k + 2], this.points[k + 3]], w = 1 - u, A = (w * w * w) / 6, B = (3 * u * u * u - 6 * u * u + 4) / 6, C = (-3 * u * u * u + 3 * u * u + 3 * u + 1) / 6, D = (u * u * u) / 6;
    out.x = a[0] * A + b[0] * B + c[0] * C + d[0] * D;
    out.y = a[1] * A + b[1] * B + c[1] * C + d[1] * D;
    out.z = a[2] * A + b[2] * B + c[2] * C + d[2] * D;
  }

  /** Metres to where the points `k`, `k` + 1 and `k` + 2 meet. Ways that share these three can branch off there. */
  knot(k: number): number {
    return this.far[k * FINE];
  }

  /** Metres along the way, brought into its range. */
  wrap(s: number): number {
    return this.closed ? ((s % this.length) + this.length) % this.length : Math.min(this.length, Math.max(0, s));
  }

  /** Where the way is after `s` metres, and where it leads. */
  at(s: number, out: Bearing): Bearing {
    const { far, points } = this, d = this.wrap(s);
    let low = 0, high = far.length - 1;
    while (high - low > 1) { const mid = (low + high) >> 1; if (far[mid] <= d) low = mid; else high = mid; }
    const t = (low + (d - far[low]) / Math.max(1e-9, far[high] - far[low])) / FINE, k = Math.min(this.segments - 1, Math.floor(t)), u = t - k, w = 1 - u;
    this.place(k, u, out);
    // First and second derivative.
    const p = points[k], q = points[k + 1], r = points[k + 2], e = points[k + 3], first = (i: number) => (-w * w * p[i] + (3 * u * u - 4 * u) * q[i] + (-3 * u * u + 2 * u + 1) * r[i] + u * u * e[i]) / 2, second = (i: number) => w * p[i] + (3 * u - 2) * q[i] + (1 - 3 * u) * r[i] + u * e[i];
    const x = first(0), y = first(1), z = first(2), l = Math.hypot(x, y, z) || 1, flat = x * x + z * z || 1;
    out.dx = x / l; out.dy = y / l; out.dz = z / l;
    // Yaw is atan2(-x, -z), so its change is (z·x'' - x·z'') / (x² + z²) per step of u.
    out.curve = (z * second(0) - x * second(2)) / flat / l;
    return out;
  }

  /** How fast to fly after `s` metres. */
  speed(s: number): number {
    const v = this.pace, t = this.wrap(s) / this.step, i = Math.min(v.length - 2, Math.floor(t)), f = Math.min(1, t - i);
    // Squares change evenly while someone brakes evenly.
    return Math.sqrt(Math.max(0, v[i] ** 2 + (v[i + 1] ** 2 - v[i] ** 2) * f));
  }

  /** Metres along this way that are closest to a place. */
  nearest(x: number, y: number, z: number): number {
    const at = {} as Bearing;
    let best = 0, least = Infinity;
    for (let s = 0; s < this.length; s += 1) { this.at(s, at); const d = (at.x - x) ** 2 + (at.y - y) ** 2 + (at.z - z) ** 2; if (d < least) { least = d; best = s; } }
    return best;
  }
}
