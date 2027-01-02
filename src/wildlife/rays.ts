// Sky rays: they circle on the wind, call to each other from far away, and now and then one comes down to look at someone quiet.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Glide, soon, wrapAngle } from './easing.ts';
import type { Home } from './range.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const R = CONFIG.wildlife.rays, Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), q = new Quaternion();
/** The wind, for code that runs without a graphics card. */
export interface Breeze { gustAt(x: number, z: number): number; readonly direction: { readonly value: { x: number; y: number } } }
/** Something tall to fly over. */
export interface Crown { x: number; z: number; top: number; r: number }

/** The air above their home: how high the ground and the crowns reach, and how far they may go. */
export class Air {
  readonly home: Home;
  /** Height of the ground in the middle. */
  readonly base: number;
  /** Crowns that reach higher than they ever fly. They go around these, and nothing else knows that they are there. */
  readonly towers: readonly Crown[];
  private readonly n: number;
  private readonly cell = 2.5;
  private readonly reach: number;
  private readonly tops: Float32Array;
  /** The same without room around it. */
  private readonly bare: Float32Array;

  /** `most`: how far above the middle of their home those who use this air can fly. Without it they get over everything. */
  constructor(land: Land, crowns: readonly Crown[], home: Home, most = Infinity) {
    this.home = home;
    this.base = land.height(home.x, home.z);
    this.towers = crowns.filter((c) => c.top > this.base + most && Math.hypot(c.x - home.x, c.z - home.z) < home.radius + R.beyond.metres + c.r);
    this.reach = home.radius + R.beyond.metres + 12;
    const n = this.n = Math.ceil((this.reach * 2) / this.cell) + 1, raw = new Float32Array(n * n), at = (i: number) => i * this.cell - this.reach;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) raw[j * n + i] = land.height(home.x + at(i), home.z + at(j));
    // They fly around these, not over them.
    for (const c of crowns) {
      if (this.towers.includes(c)) continue;
      const span = Math.ceil((c.r + 1) / this.cell), ci = Math.round((c.x - home.x + this.reach) / this.cell), cj = Math.round((c.z - home.z + this.reach) / this.cell);
      for (let j = Math.max(0, cj - span); j <= Math.min(n - 1, cj + span); j++) for (let i = Math.max(0, ci - span); i <= Math.min(n - 1, ci + span); i++) if (Math.hypot(home.x + at(i) - c.x, home.z + at(j) - c.z) < c.r + 1) raw[j * n + i] = Math.max(raw[j * n + i], c.top);
    }
    this.bare = raw;
    this.tops = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let t = -1e9; for (let b = Math.max(0, j - 1); b <= Math.min(n - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(n - 1, i + 1); a++) t = Math.max(t, raw[b * n + a]); this.tops[j * n + i] = t; }
  }

  /** What stands highest around a place. */
  top(x: number, z: number, exactly = false): number {
    const u = clamp((x - this.home.x + this.reach) / this.cell, 0, this.n - 1.001), v = clamp((z - this.home.z + this.reach) / this.cell, 0, this.n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, t = exactly ? this.bare : this.tops, o = j * this.n + i;
    return (t[o] * (1 - a) + t[o + 1] * a) * (1 - b) + (t[o + this.n] * (1 - a) + t[o + this.n + 1] * a) * b;
  }

  /** Metres to the nearest crown that is too high for them. */
  room(x: number, z: number): number { return this.towers.reduce((least, t) => Math.min(least, Math.hypot(x - t.x, z - t.z) - t.r), Infinity); }

  /** Metres outside of the air they use; negative inside. */
  outside(x: number, z: number): number {
    const dx = x - this.home.x, dz = z - this.home.z, out = R.beyond, t = clamp(dx * out.x + dz * out.z, 0, out.metres);
    return Math.hypot(dx - out.x * t, dz - out.z * t) - this.home.radius;
  }
}

/** Radius of the turn before a low pass, and how steeply it comes down from there over the crowns. It is low for a few metres. */
const TURN = 7, DOWN = 0.36, LOW = 3, above = (along: number) => Math.max(0, Math.abs(along) - LOW) * DOWN;
interface Circle { x: number; z: number; r: number; y: number; way: 1 | -1 }
export type RayCall = 'song' | 'answer' | 'touch' | 'pass';
/** What it takes to draw one, and to keep out of its way. */
export interface Flyer { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly span: number; readonly chance: number; readonly turn: Quaternion; readonly speed: number; readonly phase: number; readonly effort: number; readonly voice: number; readonly climb: number; readonly curve: number }
/** The great one, seen by the small ones. */
export interface Leader extends Flyer { readonly mood: string; readonly ridden: boolean }

export class Ray implements Flyer {
  x = 0; y = 0; z = 0; yaw = 0;
  readonly span: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  speed: number = R.speed;
  bank = 0;
  /** Wing beat in radians, and how hard it works, 0 gliding to 1. */
  phase: number;
  effort = 0;
  voice = 0;
  climb = 0;
  turning = 0;
  onCall: (seconds: number, kind: RayCall) => void = () => {};
  /** Called as it glides past the player. */
  onPass: () => void = () => {};
  mood: 'circle' | 'pass' | 'escort' = 'circle';
  /** Its place beside the great ray: metres aside, behind and above. */
  slot: readonly number[] = [0, 0, 0];
  /** It takes its leave from the great ray, away to its own side. */
  parting = false;
  private readonly air: Air;
  private readonly rnd: () => number;
  /** Each keeps to a layer of its own above the trees, in metres. */
  private readonly lane: number;
  private readonly rise = new Glide(0);
  private readonly tip = new Glide(0);
  private circle: Circle;
  private until: number;
  private beats = 0;
  private nextBeats: number;
  private roll = 1;
  private sing = { at: 1e9, seconds: 0 };
  private line = { x: 0, z: 0, dx: 0, dz: 1, y: 0, far: 15, high: 0, since: 0, on: false, called: false, cx: 0, cz: 0, way: 1 };

  constructor(air: Air, index: number, rnd: () => number) {
    this.air = air; this.rnd = rnd; this.chance = (index * 0.61803 + 0.31) % 1; this.lane = index * 0.4; this.span = lerp(R.span[0], R.span[1], this.chance);
    this.phase = rnd() * 6; this.until = 10 + rnd() * 30; this.nextBeats = 2 + rnd() * 8;
    this.circle = this.choose();
    const a = rnd() * Math.PI * 2, c = this.circle;
    this.x = c.x + Math.sin(a) * c.r; this.z = c.z + Math.cos(a) * c.r;
    this.y = this.safe(this.x, this.z, c.y);
    this.yaw = Math.atan2(-Math.cos(a) * c.way, Math.sin(a) * c.way);
    this.pose();
  }

  /** The lowest height that keeps clear of ground and crowns, or `y` if that is higher. */
  private safe(x: number, z: number, y: number): number { return Math.max(y, this.air.top(x, z) + R.clearance); }

  private choose(): Circle {
    const { rnd, air } = this, { home } = air;
    let best: Circle = { x: home.x, z: home.z, r: 10, y: air.base + 8, way: 1 }, least = Infinity;
    for (let i = 0; i < 8; i++) {
      const r = lerp(7, 14, rnd()), out = rnd() < 0.4 ? rnd() * R.beyond.metres : 0, a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * Math.max(0, home.radius - r - 2), c: Circle = { x: home.x + R.beyond.x * out + Math.sin(a) * d, z: home.z + R.beyond.z * out + Math.cos(a) * d, r, y: air.base + lerp(R.height[0], R.height[1], rnd() ** 1.2), way: rnd() < 0.5 ? 1 : -1 };
      // The best circle needs the least climbing over trees, and is not too far away.
      let high = -1e9;
      for (let k = 0; k < 8; k++) high = Math.max(high, air.top(c.x + Math.sin(k * 0.785) * r, c.z + Math.cos(k * 0.785) * r));
      const tight = air.towers.reduce((most, t) => Math.max(most, t.r + R.around + r - Math.hypot(c.x - t.x, c.z - t.z)), 0);
      const cost = tight * 20 + Math.max(0, high + R.clearance - c.y) * 3 + Math.max(0, high + R.clearance - air.base - R.height[1]) * 20 + Math.hypot(c.x - this.x, c.z - this.z) * 0.05 + rnd() * 2;
      if (cost < least) { least = cost; best = c; }
    }
    return best;
  }

  call(kind: RayCall, seconds: number): void { this.sing = { at: 0, seconds }; this.onCall(seconds, kind); }

  /** A hand, just as it glides by: it rolls over once and calls. */
  touched(): boolean {
    if (this.roll >= 1) { this.roll = 0; this.call('touch', 2.6); }
    return true;
  }

  /** Comes down and past the player. False if there is no room. */
  pass(v: Visitor): boolean {
    const { air } = this, eye = v.y + v.eye, y = eye + R.passBy.above;
    for (let i = 0; i < 36; i++) {
      // From one side to the other, in front of their eyes. Where crowns are in the way, it begins further out and higher up.
      const a = v.yaw + Math.PI / 2 + (i % 2 ? Math.PI : 0) + (this.rnd() - 0.5) * (0.6 + i * 0.05), dx = -Math.sin(a), dz = -Math.cos(a), aside = R.passBy.aside + Math.floor(i / 6) * 0.7, px = v.x - Math.sin(v.yaw) * aside, pz = v.z - Math.cos(v.yaw) * aside;
      const far = 15 + (i % 3) * 7, high = y + above(far), side = i % 4 < 2 ? 1 : -1, cx = px - dx * far - dz * TURN * side, cz = pz - dz * far + dx * TURN * side;
      const ok = (x: number, z: number, h: number) => air.top(x, z, true) < h - 0.6 && air.outside(x, z) < 4 && air.room(x, z) > 5;
      let clear = true;
      for (let d = -far; d <= 12 && clear; d += 2) clear = ok(px + dx * d, pz + dz * d, y + above(d));
      // It comes down in a circle that touches the start of the line.
      for (let k = 0; k < 8 && clear; k++) clear = ok(cx + Math.sin(k * 0.785) * TURN, cz + Math.cos(k * 0.785) * TURN, high);
      if (!clear) continue;
      this.line = { x: px, z: pz, dx, dz, y, far, high, since: 0, on: false, called: false, cx, cz, way: -side };
      this.mood = 'pass';
      return true;
    }
    return false;
  }

  update(dt: number, visitor: Visitor, others: readonly Ray[], breeze: Breeze, leader: Leader | null = null): void {
    const { air } = this, c = this.circle, near = Math.hypot(visitor.x - this.x, visitor.z - this.z);
    let wantX: number, wantZ: number, wantY: number, speed: number = R.speed;
    if (this.mood === 'pass') {
      const l = this.line, along = (this.x - l.x) * l.dx + (this.z - l.z) * l.dz, off = Math.abs((this.x - l.x) * l.dz - (this.z - l.z) * l.dx);
      l.since += dt;
      const rx = this.x - l.cx, rz = this.z - l.cz, d = Math.hypot(rx, rz) || 1;
      if (!l.on && along > -l.far - 5 && along < 6 - l.far && off < 2 && Math.abs(this.y - l.high) < 1.2 && -Math.sin(this.yaw) * l.dx - Math.cos(this.yaw) * l.dz > 0.8) l.on = true;
      if (l.on) { wantX = l.x + l.dx * (along + 4) - this.x; wantZ = l.z + l.dz * (along + 4) - this.z; wantY = l.y + above(along + 1.5); }
      else {
        const pull = clamp((TURN - d) / TURN, -1.5, 1) * 1.7;
        wantX = (rz / d) * l.way + (rx / d) * pull; wantZ = (-rx / d) * l.way + (rz / d) * pull;
        wantY = d < TURN + 4 ? l.high : Math.max(c.y, l.high + 1);
      }
      if (l.on) speed = lerp(R.speed, R.passSpeed, smooth(9, 3, Math.abs(along)));
      if (l.on && along > -4 && !l.called) { l.called = true; this.onPass(); if (this.rnd() < 0.7) this.call('pass', 3); }
      if ((l.on && along > 8) || l.since > 80 || visitor.alarm > 0.4) { this.mood = 'circle'; this.until = Math.max(this.until, 12); }
    } else if (this.mood === 'escort' && leader) {
      // Side by side with the great one: it aims for a spot ahead of its place, overtakes in a wide bow, comes up from below, and hurries if it has fallen behind.
      const [far, behind, up] = this.parting ? [Math.sign(this.slot[0]) * 34, 14, -7] : this.slot, fx = -Math.sin(leader.yaw), fz = -Math.cos(leader.yaw), back = (leader.x - this.x) * fx + (leader.z - this.z) * fz, aside = far * (1 + 0.6 * smooth(-4, 3, back)), gx = leader.x - fz * aside - fx * behind, gz = leader.z + fx * aside - fz * behind, late = (gx - this.x) * fx + (gz - this.z) * fz, bend = leader.yaw + leader.curve * (4.5 - behind); // in a bend, its place moves along a curve, too
      wantX = gx - Math.sin(bend) * 9 - this.x; wantZ = gz - Math.cos(bend) * 9 - this.z; wantY = leader.y + up - 3.4 * smooth(2.5, 8, Math.hypot(gx - this.x, gz - this.z));
      speed = clamp(leader.speed + late * 0.35, 2.4, 8.5);
    } else {
      const rx = this.x - c.x, rz = this.z - c.z, d = Math.hypot(rx, rz) || 1, pull = clamp((c.r - d) / c.r, -1.5, 1) * 1.7;
      wantX = (rz / d) * c.way + (rx / d) * pull; wantZ = (-rx / d) * c.way + (rz / d) * pull;
      wantY = c.y + 0.9 * Math.sin(this.phase * 0.05 + this.chance * 20) + (visitor.alarm > 0.3 && near < 16 ? 4 : 0);
      if ((this.until -= dt) < 0) { this.until = 26 + this.rnd() * 34; this.circle = this.choose(); }
    }
    // Room for each other: aside, and above or below.
    const long = Math.hypot(wantX, wantZ) || 1;
    wantX /= long; wantZ /= long;
    const vx = -Math.sin(this.yaw) * this.speed, vz = -Math.cos(this.yaw) * this.speed;
    let over = -Infinity, under = Infinity;
    for (const o of others) {
      if (o === this) continue;
      const dx = this.x - o.x, dy = this.y - o.y, dz = this.z - o.z, d = Math.hypot(dx, dy, dz);
      if (d > 26) continue;
      if (d < 8) { const push = (1 - d / 8) * (this.mood === 'pass' ? 0.4 : 1.8); wantX += (dx / (d + 0.1)) * push; wantZ += (dz / (d + 0.1)) * push; }
      // Where will they be closest? If their ways cross, one goes over and one goes under.
      const ux = vx + Math.sin(o.yaw) * o.speed, uz = vz + Math.cos(o.yaw) * o.speed, soonest = clamp(-(dx * ux + dz * uz) / (ux * ux + uz * uz + 0.01), 0, 5), miss = Math.hypot(dx + ux * soonest, dz + uz * soonest);
      // Whoever is on a low pass keeps to it.
      if (miss > 4.5 || Math.abs(dy) > 5 || (this.mood === 'pass' && this.line.on)) continue;
      if ((o.mood === 'pass' && o.line.on) || dy + (this.lane - o.lane) * 0.6 >= 0) over = Math.max(over, o.y + 2.4); else under = Math.min(under, o.y - 2.4);
    }
    // Nobody gets in the way of the great one.
    if (leader) {
      const dx = this.x - leader.x, dz = this.z - leader.z, d = Math.hypot(dx, dz), room = this.mood === 'escort' ? 9 : 16;
      if (d < room) { const push = (1 - d / room) * 4; wantX += (dx / (d + 0.1)) * push; wantZ += (dz / (d + 0.1)) * push; }
      if (d < (this.mood === 'escort' ? 9 : 17)) under = Math.min(under, leader.y - 4.6);
    }
    // Around what is too high for them, on the side where they are already.
    for (const t of air.towers) {
      const dx = this.x - t.x, dz = this.z - t.z, d = Math.hypot(dx, dz) || 1, room = R.around * (this.mood === 'escort' ? 1.5 : 1), push = smooth(t.r + 4 + room, t.r + 4, d) * 4.5;
      wantX += (dx / d) * push; wantZ += (dz / d) * push;
      // And slowly, as long as it is right ahead.
      if (push > 0 && dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0) speed = Math.min(speed, lerp(speed, R.passSpeed, Math.min(1, push / 2)));
    }
    const out = air.outside(this.x, this.z);
    if (out > (this.mood === 'escort' ? 80 : -2)) { const k = smooth(-2, 3, out) * 2.5; wantX += ((air.home.x + R.beyond.x * R.beyond.metres * 0.4 - this.x) / (air.home.radius + 1)) * k; wantZ += ((air.home.z + R.beyond.z * R.beyond.metres * 0.4 - this.z) / (air.home.radius + 1)) * k; }

    const off = wrapAngle(Math.atan2(-wantX, -wantZ) - this.yaw), brisk = this.mood === 'escort', rate = clamp(off * 0.9, -R.turnRate, R.turnRate);
    this.turning += (rate - this.turning) * soon(dt, 0.55);
    this.yaw = wrapAngle(this.yaw + this.turning * dt);
    // Look ahead for anything tall, and rise in good time.
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), comes = this.mood === 'pass', low = comes ? 0.9 : R.clearance + this.lane;
    const floor = Math.max(air.top(this.x, this.z, comes), air.top(this.x + fx * 5, this.z + fz * 5, comes), air.top(this.x + fx * 10, this.z + fz * 10, comes) - 0.8) + low;
    let goal = Math.max(Math.min(Math.max(wantY, over), under), floor);
    // Never through the player's head.
    if (near < 6 && !(this.mood === 'pass' && this.line.on)) goal = Math.max(goal, visitor.y + visitor.eye + 2);
    this.climb = this.rise.follow(clamp((goal - this.y) * 0.45, this.mood === 'circle' ? -0.95 : -1.5, brisk ? 2.4 : 1.5), 1.5, dt);
    this.speed += (speed - this.climb * 0.5 - this.speed) * soon(dt, 1.4);
    const gust = breeze.gustAt(this.x, this.z), w = breeze.direction.value, drift = 0.75 * gust * (this.mood === 'pass' ? 0.3 : 1);
    this.x += (fx * this.speed + w.x * drift) * dt; this.z += (fz * this.speed + w.y * drift) * dt;
    // Out of a low pass it gets its room back little by little, but it never touches anything.
    const room = comes ? -Infinity : air.top(this.x, this.z) + R.clearance * 0.6;
    this.y = Math.max(this.y + this.climb * dt, Math.min(room, this.y + 2.6 * dt), air.top(this.x, this.z, true) + 0.55);

    // Beats come in small groups. In between it only glides.
    if ((this.nextBeats -= dt) < 0) { this.beats = 2 + Math.floor(this.rnd() * 3); this.nextBeats = this.beats / R.beat + 5 + this.rnd() * 9; }
    if (this.beats > 0) this.beats -= dt * R.beat;
    const work = Math.max(this.beats > 0 ? 0.75 : 0, smooth(0.25, 1.1, this.climb), smooth(2.9, 2.3, this.speed) * 0.45, brisk ? smooth(4.6, 7, this.speed) * 0.8 : 0);
    this.effort += (work - this.effort) * soon(dt, 0.7);
    this.phase += dt * Math.PI * 2 * R.beat * (0.45 + 0.55 * this.effort);
    this.bank = this.tip.follow(clamp(this.turning * 1.35, -0.85, 0.85), 1.1, dt);
    if (this.roll < 1) this.roll = Math.min(1, this.roll + dt / 2.6);
    this.sing.at += dt;
    const s = this.sing, singing = smooth(0, 0.6, s.at) * smooth(s.seconds + 0.3, s.seconds - 0.7, s.at);
    this.voice += (singing - this.voice) * soon(dt, 0.25);
    this.pose();
  }

  private pose(): void {
    const over = smooth(0, 1, this.roll) * Math.PI * 2 * (this.roll < 1 ? 1 : 0);
    this.turn.setFromAxisAngle(Y, this.yaw).multiply(q.setFromAxisAngle(X, Math.atan2(this.climb, this.speed) * 0.85)).multiply(q.setFromAxisAngle(Z, this.bank + over));
  }

  /** How sharply its way curves, 1/m. */
  get curve(): number { return this.turning / Math.max(1, this.speed); }

  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.span, tilt = Math.sin(this.bank);
    for (const u of [-0.28, 0, 0.28]) add(this.x + c * u * k, this.y + tilt * u * k, this.z - s * u * k, 0.2 * k);
  }
}

export class Rays {
  readonly all: Ray[];
  readonly air: Air;
  private readonly rnd = random(CONFIG.world.seed + 911);
  private readonly breeze: Breeze;
  private nextCall = R.callEvery[0] * 0.5;
  private nextPass = R.passEvery[0] * 0.4;
  private answers: { from: Ray; after: number }[] = [];

  constructor(land: Land, crowns: readonly Crown[], breeze: Breeze, home: Home = R.home) {
    this.breeze = breeze;
    this.air = new Air(land, crowns, home, R.height[1] - R.clearance);
    this.all = Array.from({ length: R.count }, (_, i) => new Ray(this.air, i, this.rnd));
  }

  /** `leader`: the great ray. While it carries someone across the heath, some of them fly along. */
  update(dt: number, visitor: Visitor, leader: Leader | null = null): void {
    const close = leader !== null && this.air.outside(leader.x, leader.z) < 60, slots = CONFIG.ride.escort, joined = this.all.filter((r) => r.mood === 'escort');
    // They join before it reaches the heath, and see it off a little way beyond.
    if (leader && close && leader.ridden && this.air.outside(leader.x, leader.z) < (joined.length ? 24 : 14)) {
      for (const slot of slots) {
        if (joined.some((r) => r.slot === slot)) continue;
        const [next] = this.all.filter((r) => r.mood === 'circle').sort((a, b) => Math.hypot(a.x - leader.x, a.z - leader.z) - Math.hypot(b.x - leader.x, b.z - leader.z));
        if (!next || Math.hypot(next.x - leader.x, next.z - leader.z) > 40) break;
        next.slot = slot; next.mood = 'escort'; next.parting = false; joined.push(next);
        if (this.answers.length < 3) this.answers.push({ from: next, after: 1 + this.rnd() * 5 });
      }
    } else for (const r of joined) { r.parting = true; if (!leader || !close || Math.hypot(r.x - leader.x, r.z - leader.z) > 24) r.mood = 'circle'; }
    for (const r of this.all) r.update(dt, visitor, this.all, this.breeze, close ? leader : null);
    this.nextCall -= dt;
    for (let i = this.answers.length - 1; i >= 0; i--) if ((this.answers[i].after -= dt) < 0) { this.answers[i].from.call('answer', 3.4 + this.rnd() * 1.4); this.answers.splice(i, 1); }
    if (this.nextCall < 0) this.sing(this.all[Math.floor(this.rnd() * this.all.length)]);
    if ((this.nextPass -= dt) < 0) {
      this.nextPass = 5;
      if (visitor.calm > R.passCalm && visitor.alarm < 0.2 && this.air.outside(visitor.x, visitor.z) < 0 && !this.all.some((r) => r.mood === 'pass')) this.lure(visitor);
    }
  }

  private lure(visitor: Visitor): boolean {
    const [near] = [...this.all].sort((a, b) => Math.hypot(a.x - visitor.x, a.y - visitor.y, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.y - visitor.y, b.z - visitor.z));
    if (!near.pass(visitor)) return false;
    this.nextPass = R.passEvery[0] + this.rnd() * (R.passEvery[1] - R.passEvery[0]);
    return true;
  }

  private sing(who: Ray): void {
    const seconds = 4.2 + this.rnd() * 2;
    who.call('song', seconds);
    this.answers = [{ from: this.all[(this.all.indexOf(who) + 1 + Math.floor(this.rnd() * (this.all.length - 1))) % this.all.length], after: seconds * 0.75 + this.rnd() * 1.5 }];
    this.nextCall = R.callEvery[0] + this.rnd() * (R.callEvery[1] - R.callEvery[0]);
  }

  /** The player hums: the nearest ones answer, and one may come down to see who it is. */
  hear(visitor: Visitor): void {
    const near = this.all.filter((r) => Math.hypot(r.x - visitor.x, r.z - visitor.z) < R.hears).sort((a, b) => Math.hypot(a.x - visitor.x, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.z - visitor.z));
    if (!near.length || this.answers.length) return;
    this.answers = near.slice(0, 2).map((from, i) => ({ from, after: 1.4 + i * 2.2 + this.rnd() }));
    this.nextCall = Math.max(this.nextCall, 14);
    this.nextPass = Math.min(this.nextPass, 7);
  }
}
