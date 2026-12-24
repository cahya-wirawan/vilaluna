import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import { poolRadius, type Pool } from '../world/watercourse.ts';
import type { Visitor } from './calm.ts';

const F = CONFIG.wildlife.fish, GRAVITY = CONFIG.water.fall.gravity, KEPT = 48, SPACING = 0.05;
type Spot = { x: number; z: number };
type Point = { x: number; y: number; z: number };

/** Pools close enough to leap between, for the staircase of pools. The first name is the pool itself where a leap has room. Everywhere else fish leap within their own pool. */
const WAYS: Record<string, string[]> = {
  main: ['main', 'step1'], step1: ['step2', 'main'], step2: ['step3', 'step1'], step3: ['step2'],
};

/** A pool as fish see it: where the water is deep enough, and what stands in it. */
export class Basin {
  readonly pool: Pool;
  readonly rocks: { x: number; z: number; r: number }[];
  /** Rings on the water that make fish curious, for some more seconds. */
  lure: (Spot & { left: number }) | null = null;
  private readonly land: Land;
  private readonly least: number;

  constructor(pool: Pool, land: Land, obstacles: { x: number; z: number; r: number }[]) {
    this.pool = pool;
    this.land = land;
    this.rocks = obstacles.filter((o) => Math.hypot((o.x - pool.x) / pool.rx, (o.z - pool.z) / pool.rz) < 1.2);
    this.least = Math.min(0.5, pool.depth * 0.6);
  }

  depth(x: number, z: number): number {
    return this.pool.level - this.land.height(x, z);
  }

  /** Metres of free water around a point, roughly. Negative where a fish must not be. */
  room(x: number, z: number): number {
    let free = Math.min((this.depth(x, z) - this.least) * 1.6, (0.88 - poolRadius(this.pool, x, z)) * this.pool.rz);
    for (const r of this.rocks) free = Math.min(free, Math.hypot(x - r.x, z - r.z) - r.r - 0.15);
    return free;
  }

  /** The last good spot on the way from the middle of the pool to a point outside. */
  shore(x: number, z: number): Spot {
    const { pool } = this, spot = { x: pool.x, z: pool.z };
    for (let t = 0.05; t <= 1; t += 0.05) {
      const a = pool.x + (x - pool.x) * t, b = pool.z + (z - pool.z) * t;
      if (this.room(a, b) > 0.05) { spot.x = a; spot.z = b; }
    }
    return spot;
  }
}

interface Leap { to: Basin; from: Spot; land: Spot; vx: number; vy: number; vz: number; seconds: number; patience: number; /** Where to turn around for a good run-up. */ run: Spot | null }

/** One ribbon fish. Its body follows the exact path of its head, in water and through the air. */
export class Fish {
  basin: Basin;
  readonly length: number;
  readonly hue: number;
  readonly id: number;
  x: number; y: number; z: number;
  yaw: number;
  speed = 0.4;
  /** Phase of the wave that runs along the body. */
  phase: number;
  state: 'swim' | 'rise' | 'fly' | 'dive' = 'swim';
  /** Water level that counts for the picture: of the pool left behind, then of the next one. */
  level: number;
  /** Seconds until it would like to leap again. Infinity: no plan. */
  eager = Infinity;
  leap: Leap | null = null;
  private time = 0;
  private span = 1;
  private readonly a: Point & { vx: number; vy: number; vz: number } = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private readonly b: Point & { vx: number; vy: number; vz: number } = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private readonly trail = new Float32Array(KEPT * 3);
  private newest = 0;
  private readonly trait: [number, number, number];
  private age: number;

  constructor(id: number, basin: Basin, rnd: () => number) {
    this.id = id;
    this.basin = basin;
    this.level = basin.pool.level;
    this.length = F.length[0] + (F.length[1] - F.length[0]) * rnd() * Math.min(1, basin.pool.rz / 4);
    this.hue = rnd();
    this.trait = [rnd(), rnd(), rnd()];
    this.phase = rnd() * 6.28;
    this.yaw = rnd() * 6.28;
    this.age = rnd() * 100;
    this.x = basin.pool.x; this.z = basin.pool.z;
    for (let i = 0; i < 40; i++) {
      const x = basin.pool.x + (rnd() * 2 - 1) * basin.pool.rx, z = basin.pool.z + (rnd() * 2 - 1) * basin.pool.rz;
      if (basin.room(x, z) > 0.15) { this.x = x; this.z = z; break; }
    }
    this.y = this.level - 0.3;
    for (let i = 0; i < KEPT; i++) this.trail.set([this.x + Math.sin(this.yaw) * i * SPACING, this.y, this.z + Math.cos(this.yaw) * i * SPACING], ((KEPT - i) % KEPT) * 3);
  }

  update(dt: number, visitor: Visitor, others: readonly Fish[], onSplash: Shoal['onSplash']): void {
    this.age += dt;
    if (this.state === 'swim') this.swim(dt, visitor, others);
    else {
      this.time += dt;
      const t = Math.min(1, this.time / this.span), x = this.x, y = this.y, z = this.z;
      if (this.state === 'fly') this.fly(Math.min(this.time, this.span));
      else this.bend(t);
      this.speed = Math.hypot(this.x - x, this.y - y, this.z - z) / dt;
      if (Math.hypot(this.x - x, this.z - z) > 1e-5) this.yaw = Math.atan2(-(this.x - x), -(this.z - z));
      if (t >= 1) this.next(onSplash);
    }
    this.phase += dt * (3.2 + Math.min(3, this.speed) * 5);
    this.remember();
  }

  private swim(dt: number, visitor: Visitor, others: readonly Fish[]): void {
    const { basin, trait } = this, { pool } = basin, t = this.age;
    let turn = (Math.sin(t * 0.37 + trait[0] * 50) + Math.sin(t * 0.91 + trait[1] * 50) * 0.7) * 0.5, pace = F.speed * (0.75 + 0.35 * Math.sin(t * 0.23 + trait[2] * 40)), sink = 0.3 + 0.13 * Math.sin(t * 0.31 + trait[1] * 30);
    const towards = (x: number, z: number) => { const a = Math.atan2(-(x - this.x), -(z - this.z)) - this.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const away = Math.hypot(visitor.x - this.x, visitor.z - this.z);
    if (this.leap) {
      const l = this.leap, aim = l.run ?? l.from, d = Math.hypot(aim.x - this.x, aim.z - this.z);
      turn = towards(aim.x, aim.z) * 2.4;
      pace = F.speed * 1.8;
      if (l.run) { if (d < 0.35) l.run = null; }
      else if (d < 0.95 && d > 0.3 && Math.abs(towards(l.from.x, l.from.z)) < 0.8 && Math.abs(towards(l.land.x, l.land.z)) < 0.8) return this.rise();
      if ((this.leap.patience -= dt) < 0) this.leap = null;
    } else if (visitor.alarm > 0.3 && away < 7) {
      turn = -towards(visitor.x, visitor.z) * 1.5;
      pace = F.speed * (1 + 2.2 * visitor.alarm);
      sink = 0.5;
    } else if (basin.lure && trait[1] < 0.85) {
      // Someone has touched the water. Come and see what it was, and circle there.
      const d = Math.hypot(basin.lure.x - this.x, basin.lure.z - this.z);
      if (d > 0.55) { turn = turn * 0.3 + towards(basin.lure.x, basin.lure.z) * 2; pace *= 1 + 1.7 * Math.min(1, d / 2.5); }
      sink = 0.13 + trait[1] * 0.08;
    } else if (visitor.calm > 0.35 + trait[0] * 0.4 && away < 9 && trait[2] < 0.75) {
      // Curious: circle just under the surface, where the player can see it best.
      const spot = basin.shore(visitor.x, visitor.z), d = Math.hypot(spot.x - this.x, spot.z - this.z);
      if (d > 0.9) turn = turn * 0.4 + towards(spot.x, spot.z) * 1.6;
      sink = 0.16 + trait[1] * 0.1;
    }
    for (const o of others) {
      if (o === this || o.basin !== basin) continue;
      const d = Math.hypot(o.x - this.x, o.z - this.z);
      if (d < 0.7 && d > 1e-3) turn -= Math.sign(towards(o.x, o.z)) * (0.7 - d) * 2.5;
    }
    // Feel ahead for the shore, and turn to the side with more water.
    const probe = (side: number) => basin.room(this.x - Math.sin(this.yaw + side) * 0.7, this.z - Math.cos(this.yaw + side) * 0.7);
    const ahead = probe(0), here = basin.room(this.x, this.z);
    if (ahead < 0.3 && !this.leap) turn += (probe(0.9) - probe(-0.9)) * 3.5 + Math.sign(towards(pool.x, pool.z)) * Math.min(3, (0.3 - ahead) * 5);
    if (here < 0) { turn = towards(pool.x, pool.z) * 3; const d = Math.hypot(pool.x - this.x, pool.z - this.z) || 1, k = Math.min(0.25, -here) * 1.6 * dt; this.x += ((pool.x - this.x) / d) * k; this.z += ((pool.z - this.z) / d) * k; }
    this.yaw += Math.max(-2.3, Math.min(2.3, turn)) * dt;
    this.speed += (pace - this.speed) * (1 - Math.exp(-dt * 1.6));
    this.x -= Math.sin(this.yaw) * this.speed * dt;
    this.z -= Math.cos(this.yaw) * this.speed * dt;
    const goal = Math.max(pool.level - sink, pool.level - basin.depth(this.x, this.z) + 0.14);
    this.y += Math.max(-0.3, Math.min(0.3, goal - this.y)) * (1 - Math.exp(-dt * 2.2));
  }

  /** From swimming to the moment the head breaks the surface. */
  private rise(): void {
    const l = this.leap!, dx = -Math.sin(this.yaw), dz = -Math.cos(this.yaw), v = Math.max(0.5, this.speed);
    this.span = 0.62; this.time = 0; this.state = 'rise';
    this.path({ x: this.x, y: this.y, z: this.z, vx: dx * v, vy: -0.5, vz: dz * v }, { x: l.from.x, y: this.level, z: l.from.z, vx: l.vx, vy: l.vy, vz: l.vz });
  }

  private path(a: Fish['a'], b: Fish['b']): void {
    Object.assign(this.a, a);
    Object.assign(this.b, b);
  }

  /** A smooth curve between two places and speeds, kept off the ground. */
  private bend(t: number): void {
    const { a, b, span: s } = this, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
    this.x = a.x * h0 + a.vx * s * h1 + b.x * h2 + b.vx * s * h3;
    this.z = a.z * h0 + a.vz * s * h1 + b.z * h2 + b.vz * s * h3;
    const y = a.y * h0 + a.vy * s * h1 + b.y * h2 + b.vy * s * h3, bed = this.basin.pool.level - this.basin.depth(this.x, this.z) + 0.1;
    this.y = Math.max(y, Math.min(bed, this.basin.pool.level - 0.05));
  }

  private fly(t: number): void {
    const l = this.leap!;
    this.x = l.from.x + l.vx * t;
    this.z = l.from.z + l.vz * t;
    this.y = this.a.y + l.vy * t - 0.5 * GRAVITY * t * t;
    if (t > l.seconds * 0.5) this.level = l.to.pool.level;
  }

  private next(onSplash: Shoal['onSplash']): void {
    const l = this.leap!;
    this.time = 0;
    if (this.state === 'rise') {
      this.state = 'fly';
      this.span = l.seconds;
      this.a.y = this.level;
      onSplash(this.x, this.level, this.z, 0.55);
    } else if (this.state === 'fly') {
      onSplash(this.x, l.to.pool.level, this.z, 1);
      this.basin = l.to;
      this.level = l.to.pool.level;
      const flat = Math.hypot(l.vx, l.vz), dx = l.vx / flat, dz = l.vz / flat, down = l.vy - GRAVITY * l.seconds;
      const reach = [1.1, 0.8, 0.5, 0.25].find((k) => l.to.room(this.x + dx * k, this.z + dz * k) > 0) ?? 0.1, x = this.x + dx * reach, z = this.z + dz * reach;
      this.state = 'dive';
      this.span = 0.75;
      // The water slows it down at once, the more so where space is short.
      const slow = Math.min(0.55, (2 * reach) / this.span / flat);
      this.path({ x: this.x, y: this.level, z: this.z, vx: l.vx * slow, vy: down * 0.55, vz: l.vz * slow }, { x, y: this.level - 0.3, z, vx: dx * Math.min(0.6, 2 * reach), vy: 0, vz: dz * Math.min(0.6, 2 * reach) });
    } else {
      this.state = 'swim';
      this.leap = null;
      this.speed = 0.6;
    }
  }

  private remember(): void {
    const i = this.newest * 3, d = Math.hypot(this.x - this.trail[i], this.y - this.trail[i + 1], this.z - this.trail[i + 2]);
    if (d < SPACING) return;
    // Fast fish cover more than one step per frame.
    const n = Math.floor(d / SPACING), [x, y, z] = [this.trail[i], this.trail[i + 1], this.trail[i + 2]];
    for (let k = 1; k <= n; k++) {
      const s = (k * SPACING) / d;
      this.newest = (this.newest + 1) % KEPT;
      this.trail.set([x + (this.x - x) * s, y + (this.y - y) * s, z + (this.z - z) * s], this.newest * 3);
    }
  }

  /** Writes points along the body, evenly spaced from the head back: x, y, z and the phase of the wave. */
  spine(out: Float32Array, at: number, points: number): void {
    const gap = this.length / (points - 1), T = this.trail;
    let i = this.newest, ax = this.x, ay = this.y, az = this.z, walked = 0;
    for (let n = 0; n < points; n++) {
      const goal = n * gap;
      for (let guard = 0; guard < KEPT; guard++) {
        const bx = T[i * 3], by = T[i * 3 + 1], bz = T[i * 3 + 2], d = Math.hypot(bx - ax, by - ay, bz - az);
        if (walked + d >= goal && d > 0) {
          const s = (goal - walked) / d;
          out.set([ax + (bx - ax) * s, ay + (by - ay) * s, az + (bz - az) * s, this.phase - n * F.wave / (points - 1)], at + n * 4);
          break;
        }
        walked += d; ax = bx; ay = by; az = bz;
        i = (i + KEPT - 1) % KEPT;
      }
    }
    // The body rounds off the corners of its path.
    for (let axis = 0; axis < 3; axis++) {
      let before = out[at + axis];
      for (let n = 1; n + 1 < points; n++) {
        const o = at + n * 4 + axis, here = out[o];
        out[o] = before * 0.25 + here * 0.5 + out[o + 4] * 0.25;
        before = here;
      }
    }
  }
}

/** All ribbon fish, and the one who decides whose turn it is to leap. */
export class Shoal {
  readonly all: Fish[] = [];
  readonly basins: Basin[];
  /** Water level is the second number, strength the last. */
  onSplash: (x: number, y: number, z: number, strength: number) => void = () => {};
  private wait = 4;
  private readonly rnd = random(CONFIG.world.seed + 88);
  private readonly land: Land;

  constructor(land: Land, obstacles: { x: number; z: number; r: number }[]) {
    this.land = land;
    this.basins = CONFIG.world.pools.map((p) => new Basin(p, land, obstacles));
    for (const b of this.basins) for (let i = 0; i < (F.living[b.pool.name] ?? 0); i++) this.all.push(new Fish(this.all.length, b, this.rnd));
  }

  update(dt: number, visitor: Visitor): void {
    for (const b of this.basins) if (b.lure && (b.lure.left -= dt) < 0) b.lure = null;
    for (const f of this.all) {
      f.update(dt, visitor, this.all, this.onSplash);
      if (f.state === 'swim' && !f.leap && (f.eager -= dt) < 0) { f.eager = Infinity; this.send(f, visitor, true); }
    }
    if ((this.wait -= dt) > 0) return;
    const near = (f: Fish) => Math.hypot(f.x - visitor.x, f.z - visitor.z), ready = this.all.filter((f) => f.state === 'swim' && !f.leap && near(f) < F.leaps.within);
    const [least, most] = F.leaps.wait, soon = 1 - 0.5 * visitor.calm;
    this.wait = (least + (most - least) * this.rnd()) * soon;
    if (ready.length && visitor.alarm < 0.3 && !this.send(ready[Math.floor(this.rnd() * ready.length)], visitor, false)) this.wait = 0.6;
  }

  /** A hand has touched the water: fish of this pool come to look. */
  lure(x: number, z: number): boolean {
    const near = this.basins.filter((b) => poolRadius(b.pool, x, z) < 1.25)[0];
    if (!near) return false;
    near.lure = { ...near.shore(x, z), left: CONFIG.touch.lureSeconds };
    return true;
  }

  /** Something has made them lively: the next leap comes soon. */
  stir(): void {
    this.wait = Math.min(this.wait, 0.8 + this.rnd());
  }

  private send(fish: Fish, visitor: Visitor, onward: boolean): boolean {
    const ways = WAYS[fish.basin.pool.name] ?? [fish.basin.pool.name], name = onward ? ways[0] : ways[Math.floor(this.rnd() * ways.length)], to = this.basins.find((b) => b.pool.name === name)!;
    if (to !== fish.basin && this.all.filter((f) => (f.leap?.to ?? f.basin) === to).length >= F.most[name]) return false;
    fish.leap = this.plan(fish, to, visitor);
    if (!fish.leap) return false;
    // A run down the three small pools happens in one go, like a skipping stone.
    if (name.startsWith('step') && this.rnd() < 0.65) fish.eager = 3 + this.rnd() * 1.5;
    return true;
  }

  /** Looks for an arc that starts and ends in deep water and touches nothing on the way. */
  private plan(fish: Fish, to: Basin, visitor: Visitor): Leap | null {
    const own = fish.basin, { rnd } = this;
    for (let tries = 0; tries < 24; tries++) {
      let from: Spot, land: Spot;
      if (to === own) {
        const a = rnd() * 6.283, d = 1.5 + rnd() * 1.1, r = Math.sqrt(rnd()) * 0.8;
        from = { x: own.pool.x + Math.cos(a * 7) * own.pool.rx * r, z: own.pool.z + Math.sin(a * 7) * own.pool.rz * r };
        land = { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d };
      } else {
        const sway = (rnd() - 0.5) * 1.6;
        from = own.shore(to.pool.x + sway, to.pool.z);
        land = to.shore(own.pool.x + sway, own.pool.z);
        const d = Math.hypot(land.x - to.pool.x, land.z - to.pool.z) || 1, inward = Math.min(0.35, d * 0.5);
        land = { x: land.x + ((to.pool.x - land.x) / d) * inward, z: land.z + ((to.pool.z - land.z) / d) * inward };
      }
      const flat = Math.hypot(land.x - from.x, land.z - from.z);
      if (flat < 0.8 || flat > 7.5 || own.room(from.x, from.z) < 0 || to.room(land.x, land.z) < 0) continue;
      const y0 = own.pool.level, y1 = to.pool.level, top = Math.max(y0, y1) + F.leaps.height[0] + (F.leaps.height[1] - F.leaps.height[0]) * rnd() + Math.max(0, flat - 3) * 0.12;
      const vy = Math.sqrt(2 * GRAVITY * (top - y0)), seconds = vy / GRAVITY + Math.sqrt((2 * (top - y1)) / GRAVITY), vx = (land.x - from.x) / seconds, vz = (land.z - from.z) / seconds;
      let clear = true;
      for (let i = 1; i < 12 && clear; i++) {
        const t = (i / 12) * seconds, x = from.x + vx * t, z = from.z + vz * t, y = y0 + vy * t - 0.5 * GRAVITY * t * t;
        if (y < this.land.height(x, z) + 0.12 || Math.hypot(x - visitor.x, z - visitor.z) < 1) clear = false;
        for (const b of [own, to]) for (const r of b.rocks) if (Math.hypot(x - r.x, z - r.z) < r.r + 0.1 && y < b.pool.level + r.r) clear = false;
      }
      if (!clear || to.room(land.x + (vx * seconds / flat) * 0.5, land.z + (vz * seconds / flat) * 0.5) < 0) continue;
      const run = [1.2, 0.9, 0.6].map((k) => ({ x: from.x - ((land.x - from.x) / flat) * k, z: from.z - ((land.z - from.z) / flat) * k })).find((p) => own.room(p.x, p.z) > 0) ?? null;
      return { to, from, land, vx, vy, vz, seconds, run, patience: 14 };
    }
    return null;
  }
}
