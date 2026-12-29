// The shoal of small fish below the fen. It wanders from the well to the hall and back. Has no browser or Three.js dependency.
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import { deepDistance, deepNormal } from '../world/deepShape.ts';

const G = CONFIG.deep.glints;
type Place = { x: number; y: number; z: number };
/** Someone in the water: where the eyes are, how fast they move, and how still they are, 0..1. */
export interface Swimmer extends Place { speed: number; still: number }

/** The round of the shoal, as points in open water. */
export const SHOAL_WAY: readonly (readonly [number, number, number])[] = [
  [-15.5, -22.4, -137], [-18.6, -23, -139], [-15.4, -21.8, -140.8], [-12.4, -23, -137.4], [-14.6, -23, -131.4], [-12.6, -23.2, -126], [-10.4, -23, -120.4], [-5.4, -22.6, -116], [0.2, -23.4, -112], [-2.4, -22, -107.8],
  [-9, -22.8, -107.4], [-12, -23.6, -112], [-10, -23.2, -118], [-10.5, -22.8, -121], [-12.6, -23, -126], [-14.7, -22.8, -131.4],
];

export class Glints {
  readonly count = G.count;
  /** Where each one is, where it is heading, how fast it swims, and how far its tail has beaten. */
  readonly at: Float32Array;
  readonly go: Float32Array;
  readonly speed: Float32Array;
  readonly beat: Float32Array;
  /** Half the length of each, and a number of its own. */
  readonly size: Float32Array;
  readonly own: Float32Array;
  /** How large they are. In a dream they are larger. */
  grown = 1;
  /** Middle of the shoal. */
  readonly middle: Place = { x: SHOAL_WAY[0][0], y: SHOAL_WAY[0][1], z: SHOAL_WAY[0][2] };
  /** 0 on their own way, 1 circling around someone. */
  drawn = 0;
  private readonly walls: Float32Array;
  private readonly place: Float32Array;
  private next = 1;
  private turn = 0;
  private time = 0;
  private called = 0;
  /** In a dream: they are in open water, and keep so much more room. */
  private open = 0;

  constructor() {
    const n = this.count, rnd = random(CONFIG.world.seed + 6201);
    this.at = new Float32Array(n * 3); this.go = new Float32Array(n * 3); this.walls = new Float32Array(n * 3); this.place = new Float32Array(n * 4);
    this.speed = new Float32Array(n); this.beat = new Float32Array(n); this.size = new Float32Array(n); this.own = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = 0.25 + 1.15 * Math.sqrt(rnd()), h = (rnd() - 0.5) * 1.3;
      this.place.set([a, r, h, (0.24 + rnd() * 0.2)], i * 4);
      this.at.set([this.middle.x + Math.cos(a) * r, this.middle.y + h, this.middle.z + Math.sin(a) * r], i * 3);
      this.go.set([1, 0, 0], i * 3);
      this.size[i] = (G.length[0] + (G.length[1] - G.length[0]) * rnd() ** 1.5) / 2;
      this.own[i] = rnd();
      this.beat[i] = rnd() * 9;
    }
  }

  /** Someone hums. They come to have a look, if they are near. */
  hear(from: Place): void {
    if (Math.hypot(from.x - this.middle.x, from.y - this.middle.y, from.z - this.middle.z) < G.hears) this.called = 22;
  }

  /** Lends them to a dream. The answer puts them back to where they were. */
  lend(): () => void {
    const { at, go, speed, walls, middle, grown, drawn } = this, was = [at, go, speed, walls].map((a) => a.slice()), { x, y, z } = middle;
    return () => { [at, go, speed, walls].forEach((a, i) => a.set(was[i])); Object.assign(middle, { x, y, z }); this.grown = grown; this.drawn = drawn; this.open = 0; };
  }

  /** All of them around a place in open water, `grown` times as large, and `wide` times as far apart. */
  gather(at: Place, grown: number, wide: number): void {
    Object.assign(this.middle, at);
    Object.assign(this, { grown, open: wide, drawn: 0 });
    this.walls.fill(0);
    for (let i = 0; i < this.count; i++) { const [a, r, h] = this.place.subarray(i * 4); this.at.set([at.x + Math.cos(a) * r * wide, at.y + h * wide, at.z + Math.sin(a) * r * wide], i * 3); }
  }

  /** In open water, after a place that moves. */
  follow(dt: number, goal: Place, who: Swimmer): void {
    if (dt <= 0) return;
    this.time += dt;
    const { middle } = this, k = 1 - Math.exp(-dt / 1.1);
    middle.x += (goal.x - middle.x) * k; middle.y += (goal.y - middle.y) * k; middle.z += (goal.z - middle.z) * k;
    this.swim(dt, who);
  }

  /** `who`: someone in the water below the fen, or null. */
  update(dt: number, who: Swimmer | null): void {
    if (dt <= 0) return;
    this.time += dt;
    this.called = Math.max(0, this.called - dt);
    const { middle } = this, away = who ? Math.hypot(who.x - middle.x, who.y - middle.y, who.z - middle.z) : 1e9;
    // They like someone who is quiet. It has to be somewhere where they can swim around them.
    const like = who && away < (this.called > 0 ? G.hears : 7) && who.speed < 0.5 && (who.still > 0.45 || this.called > 0) && deepDistance(who.x, who.y, who.z) < -1.1 && who.y < -15.5;
    this.drawn += ((like ? 1 : 0) - this.drawn) * (1 - Math.exp(-dt / (like ? 1.6 : 0.7)));
    const goal = like && who ? who : ((p) => ({ x: p[0], y: p[1], z: p[2] }))(SHOAL_WAY[this.next]), dx = goal.x - middle.x, dy = goal.y - middle.y, dz = goal.z - middle.z, d = Math.hypot(dx, dy, dz) || 1, pace = Math.min(d / dt, G.speed * (like ? 1.7 : 1));
    middle.x += (dx / d) * pace * dt; middle.y += (dy / d) * pace * dt; middle.z += (dz / d) * pace * dt;
    if (!like && d < 0.5) this.next = (this.next + 1) % SHOAL_WAY.length;
    this.swim(dt, who);
  }

  /** Each one for itself, around the middle of the shoal. */
  private swim(dt: number, who: Swimmer | null): void {
    const { middle, at, go, place, walls, open } = this, apart = open || 1;
    this.turn = (this.turn + 1) % 5;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3, k = i * 4, wide = place[k + 1], ring = G.around[0] + (G.around[1] - G.around[0]) * ((wide - 0.25) / 1.15), r = (wide + (ring - wide) * this.drawn) * apart, a = place[k] + this.time * place[k + 3] * (1 + this.drawn * 0.7), own = this.own[i];
      const x = at[o], y = at[o + 1], z = at[o + 2];
      // Where it would like to be: its own place in the shoal, which slowly turns.
      let wx = (middle.x + Math.cos(a) * r - x) * 1.5, wy = (middle.y + place[k + 2] * apart * (1 - 0.35 * this.drawn) + 0.2 * Math.sin(this.time * 0.6 + own * 20) - y) * 1.3, wz = (middle.z + Math.sin(a) * r - z) * 1.5;
      if (who) {
        const ex = x - who.x, ey = y - who.y + 0.1, ez = z - who.z, e = Math.hypot(ex, ey, ez) || 1e-3, shy = G.shy * (0.75 + 0.35 * own);
        if (e < shy) { const push = (1 - e / shy) * 9; wx += (ex / e) * push; wy += (ey / e) * push * 0.6; wz += (ez / e) * push; }
      }
      // Each one looks for the rock around it every few frames.
      if (!open && i % 5 === this.turn) {
        const f = -deepDistance(x, y, z), push = Math.max(0, 0.55 - f) * 7;
        walls.set(push > 0 ? deepNormal(x, y, z).map((c) => c * push) : [0, 0, 0], o);
      }
      wx += walls[o]; wy += walls[o + 1]; wz += walls[o + 2];
      const w = Math.hypot(wx, wy, wz) || 1e-3, most = Math.min(w, G.quick), s = this.speed[i] + (Math.max(0.16, most) - this.speed[i]) * (1 - Math.exp(-dt * (w > 3 ? 7 : 2.5)));
      // Fish turn quickly, but not at once, and they rarely swim steeply.
      const turn = 1 - Math.exp(-dt * (w > 3 ? 9 : 3.2));
      let gx = go[o] + (wx / w - go[o]) * turn, gy = go[o + 1] + ((wy / w) * (open ? 0.4 : 0.75) - go[o + 1]) * turn, gz = go[o + 2] + (wz / w - go[o + 2]) * turn;
      const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
      go[o] = gx; go[o + 1] = gy; go[o + 2] = gz;
      this.speed[i] = s;
      this.beat[i] += dt * (5 + s * 13);
      at[o] = x + gx * s * dt; at[o + 1] = y + gy * s * dt; at[o + 2] = z + gz * s * dt;
    }
  }
}
