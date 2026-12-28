// Whirlets: small flyers with long ribbons that come for the time of buds. By day they chase each other over the pool, and wind
// themselves around people who are calm. They gather in a tall spiral when somebody hums, and at night they sleep on the water.
// No browser code, so tools/test-seasons.ts can run them.
import { Euler, Quaternion } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { soon, wrapAngle } from './easing.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const W = CONFIG.wildlife.migrants.whirlets, EULER = new Euler();
type Place = { x: number; y: number; z: number };
export type WhirletSound = 'trill' | 'gather' | 'startled';
export interface Post { x: number; z: number; r: number; /** Height of its top. Without it nobody flies over it. */ top?: number }

export class Whirlet {
  x = 0; y = 0; z = 0;
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  /** Where the wings are: -1 below, 1 above. */
  flap = 0;
  /** To which side the ribbons swing, and how far they lie spread on the water. */
  swing = 0;
  rest = 0;
  lids = 0;
  glow = 0;
  /** 0 not in the canyon, 1 here. */
  here = 0;
  onSound: (what: WhirletSound) => void = () => {};
  readonly speed = { x: 0, y: 0, z: 0 };
  readonly seat: Place;
  readonly index: number;
  private readonly centre: Place;
  private yaw: number;
  private pitch = 0;
  private bank = 0;
  private beat: number;
  private clock: number;
  private pleased = 0;
  private flees = 0;
  private near = 0;

  constructor(index: number, centre: Place, seat: Place, rnd: () => number) {
    this.index = index; this.centre = centre; this.seat = seat;
    this.chance = (index * 0.61803 + 0.2) % 1; this.size = W.size * lerp(0.85, 1.12, rnd()); this.yaw = rnd() * 6.28; this.beat = rnd() * 6; this.clock = rnd() * 40;
    const d = this.dance(0);
    this.x = d.x; this.y = d.y; this.z = d.z;
  }

  get asleep(): boolean { return this.rest > 0.9; }

  /** Loops over the pool. Two of them always share one, a little behind each other. */
  private dance(ahead: number): Place {
    const pair = Math.floor(this.index / 2), t = (this.clock0 + ahead) * W.pace - (this.index % 2) * 0.34 + pair * 2.1, w = 1 + 0.13 * pair, r = W.wide * (0.58 + 0.42 * Math.sin(t * 0.41 + pair));
    return { x: this.centre.x + Math.cos(t * w) * r * 1.15, y: this.centre.y + W.high * (0.5 + 0.5 * Math.sin(t * 0.73 + pair * 1.7)), z: this.centre.z + Math.sin(t * w) * r * 0.9 };
  }
  private clock0 = 0;

  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.flees = 1.6; this.onSound('startled'); return false; }
    this.pleased = 1; this.near = 7;
    this.onSound('trill');
    return true;
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { ball(this.x, this.y, this.z, 0.55 * this.size); }

  /** `together`: seconds of clock that all share. `gather`: 0..1, how much they follow somebody's hum. `count`: how many there are. */
  update(dt: number, together: number, visitor: Visitor, asleep: boolean, gather: number, share: number, count: number, floor: (x: number, z: number) => number, posts: readonly Post[]): void {
    this.clock += dt; this.clock0 = together;
    this.here = clamp(this.here + (share > 0.5 ? dt : -dt) / W.comes);
    this.flees -= dt; this.near -= dt;
    const away = Math.hypot(visitor.x - this.x, visitor.z - this.z), home = Math.hypot(visitor.x - this.centre.x, visitor.z - this.centre.z), eye = visitor.y + visitor.eye;
    const wants = visitor.level === 'land' && home < W.follow && this.flees <= 0 && (this.near > 0 || visitor.calm > lerp(0.3, 0.95, this.index / count)), sleeps = asleep && gather <= 0 && this.near <= 0;
    let goal: Place, fast: number = W.speed;
    if (sleeps) goal = this.seat;
    else if (gather > 0) {
      // A double spiral, half of it turning each way.
      const k = this.index / count, way = this.index % 2 ? 1 : -1, a = together * 1.5 * way + k * 12.6, fx = visitor.x - Math.sin(visitor.yaw) * 3, fz = visitor.z - Math.cos(visitor.yaw) * 3;
      goal = { x: fx + Math.cos(a) * lerp(0.6, 1.25, k), y: visitor.y + 0.7 + k * 2.6 + 0.12 * Math.sin(together * 2 + k * 9), z: fz + Math.sin(a) * lerp(0.6, 1.25, k) };
    } else if (wants) {
      const a = together * lerp(0.85, 1.2, this.chance) * (this.index % 2 ? 1 : -1) + this.chance * 6.28, r = lerp(1.25, 2.3, (this.chance * 7) % 1);
      goal = { x: visitor.x + Math.cos(a) * r, y: eye - 0.15 + 0.5 * Math.sin(a * 1.7 + this.chance * 5), z: visitor.z + Math.sin(a) * r };
    } else goal = this.dance(0.25);
    if (this.flees > 0 && away > 0.01) { goal = { x: this.x + ((this.x - visitor.x) / away) * 3, y: this.y + 1.4, z: this.z + ((this.z - visitor.z) / away) * 3 }; fast = W.speed * 1.7; }
    // Those that arrive or leave come from high up.
    if (this.here < 1) goal = { x: goal.x, y: goal.y + (1 - smooth(0, 1, this.here)) * 15, z: goal.z };
    const v = this.speed, to = { x: goal.x - this.x, y: goal.y - this.y, z: goal.z - this.z }, far = Math.hypot(to.x, to.y, to.z), pace = Math.min(fast, far * (sleeps ? 0.9 : 2.1)), k = soon(dt, sleeps ? 0.5 : 0.32), f = far > 1e-4 ? pace / far : 0;
    v.x += (to.x * f - v.x) * k; v.y += (to.y * f - v.y) * k; v.z += (to.z * f - v.z) * k;
    this.x += v.x * dt; this.y += v.y * dt; this.z += v.z * dt;
    for (const p of posts) { if (p.top !== undefined && this.y > p.top + 0.4) continue; const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz), r = p.r + 0.45; if (d < r && d > 1e-3) { const push = (r - d) * soon(dt, 0.12); this.x += (dx / d) * push; this.z += (dz / d) * push; } }
    // It climbs before it gets to a wall.
    const low = sleeps ? floor(this.x, this.z) + 0.015 : Math.max(floor(this.x, this.z), floor(this.x + v.x * 0.25, this.z + v.z * 0.25), floor(this.x + v.x * 0.5, this.z + v.z * 0.5) - 0.3) + 0.45;
    if (this.y < low) { this.y += Math.min((low - this.y) * soon(dt, 0.14), 5.5 * dt); v.y = Math.max(v.y, 0); }
    const sits = sleeps && far < 0.35;
    this.rest += ((sits ? 1 : 0) - this.rest) * soon(dt, sits ? 0.9 : 0.25);
    if (!sits && this.rest < 0.01) this.rest = 0;
    // It looks where it flies, and leans into every curve.
    const flat = Math.hypot(v.x, v.z), was = this.yaw;
    if (flat > 0.12) this.yaw += clamp(wrapAngle(Math.atan2(-v.x, -v.z) - this.yaw) * soon(dt, sits ? 1.5 : 0.13), -7 * dt, 7 * dt);
    const turning = dt > 0 ? wrapAngle(this.yaw - was) / dt : 0;
    this.pitch += (clamp(Math.atan2(v.y, Math.max(0.4, flat)), -0.9, 0.9) * (1 - this.rest) - this.pitch) * soon(dt, 0.2);
    this.bank += (clamp(turning * 0.3, -0.95, 0.95) * (1 - this.rest) - this.bank) * soon(dt, 0.18);
    this.swing += (clamp(-turning * 0.32, -1.1, 1.1) * (1 - this.rest) - this.swing) * soon(dt, 0.28);
    this.turn.setFromEuler(EULER.set(this.pitch, this.yaw, this.bank, 'YXZ'));
    // Quick beats on the way up, and long glides in between.
    const works = clamp(0.55 + v.y * 0.5 + 0.5 * Math.sin(this.clock * 0.8 + this.chance * 9)) * (1 - this.rest);
    this.beat += dt * lerp(7, 15, works);
    this.flap += (lerp(lerp(0.12, Math.sin(this.beat) * 0.85, works), 1, this.rest) - this.flap) * soon(dt, 0.03 + 0.3 * this.rest);
    this.lids += ((this.rest > 0.6 ? 1 : this.clock % (3 + this.chance * 3) < 0.13 ? 1 : 0) - this.lids) * soon(dt, this.rest > 0.6 ? 0.8 : 0.05);
    this.pleased = Math.max(0, this.pleased - dt / 4);
    this.glow += (Math.max(this.pleased, gather * 0.85) - this.glow) * soon(dt, 0.6);
  }
}

export class Whirlets {
  readonly all: Whirlet[];
  onSound: (at: Place, what: WhirletSound, step: number) => void = () => {};
  private readonly posts: Post[];
  private readonly floor: (x: number, z: number) => number;
  private clock = 0;
  private hum = 0;
  private flute = 3;

  /** `level`: the surface of their pool. `floor`: height of land or water. `free`: whether nothing else floats there. */
  constructor(level: number, floor: (x: number, z: number) => number, posts: readonly Post[], free: (x: number, z: number) => boolean) {
    const pool = CONFIG.world.pools.find((p) => p.name === W.pool)!, rnd = random(CONFIG.world.seed + 211), centre = { x: pool.x, y: level + W.above, z: pool.z }, seats: Place[] = [];
    for (let i = 0; seats.length < W.count && i < 4000; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.8, x = pool.x + Math.cos(a) * pool.rx * r, z = pool.z + Math.sin(a) * pool.rz * r;
      if (floor(x, z) <= level + 0.02 && free(x, z) && seats.every((s) => Math.hypot(s.x - x, s.z - z) > W.apart)) seats.push({ x, y: level + 0.02, z });
    }
    this.floor = floor;
    this.posts = posts.filter((p) => Math.hypot(p.x - pool.x, p.z - pool.z) < W.follow + 6);
    this.all = seats.map((seat, i) => new Whirlet(i, centre, seat, rnd));
    for (const w of this.all) w.onSound = (what) => this.onSound(w, what, w.index);
  }

  hear(visitor: Visitor): void {
    const { x, z } = this.all[0].seat;
    if (visitor.level !== 'land' || this.all[0].here < 0.9 || Math.hypot(visitor.x - x, visitor.z - z) > W.hears) return;
    if (this.hum <= 0) this.onSound(this.all[0], 'gather', 0);
    this.hum = W.gathers;
  }

  update(dt: number, visitor: Visitor, night: number, share: number): void {
    this.clock += dt; this.hum -= dt;
    const gather = clamp(this.hum / 1.2);
    for (const w of this.all) if (share > 0.5 || w.here > 0) w.update(dt, this.clock, visitor, night > 0.6, gather, share, this.all.length, this.floor, this.posts);
    // Now and then two of them call each other.
    if ((this.flute -= dt) < 0) { this.flute = lerp(3, 8, (this.clock * 7.13) % 1); const w = this.all[Math.floor((this.clock * 3.7) % this.all.length)]; if (w.here > 0.9 && w.rest < 0.1) this.onSound(w, 'trill', w.index); }
  }
}
