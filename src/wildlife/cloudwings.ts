// Cloudwings live in the wind over the sea of clouds. They circle out there all day, and hardly ever come to land: only where somebody
// is calm at the edge, or after all the hollow rocks have sung. Then one glides in, folds its wings, and looks who that is.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { valeDistance } from '../world/terrainShape.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { apart, Glide, headingTo, soon, wrapAngle } from './easing.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const C = CONFIG.wildlife.cloudwings, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), q = new Quaternion();
type Place = { x: number; y: number; z: number };
/** soar: circles over the clouds. come: on its way to the edge. stand: there it is. hop: a short leap with half open wings. go: back into the wind. */
export type CloudwingMood = 'soar' | 'come' | 'stand' | 'hop' | 'go';
export type CloudwingSound = 'song' | 'answer' | 'touch' | 'land' | 'leave';
/** Where it can land: a place on the grass just before the edge, and which way the edge lies there. */
export interface Perch extends Place { out: { x: number; z: number } }
/** Where nothing may stand in its way. */
export interface Ground { height(x: number, z: number): number; /** Rocks and trunks, as circles. `top`: where a low one ends. */ readonly bodies: readonly { x: number; z: number; r: number; top?: number }[] }

/** One piece of a way through the air, as a smooth curve: where it begins and ends, and how fast it is there, in metres per second. */
interface Leg { from: Place; out: Place; to: Place; into: Place; seconds: number }
const curve = ({ from, out, to, into, seconds: T }: Leg, s: number): { at: Place; pace: Place } => {
  const s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * T, c = 3 * s2 - 2 * s3, d = (s3 - s2) * T, da = (6 * s2 - 6 * s) / T, db = 3 * s2 - 4 * s + 1, dc = (6 * s - 6 * s2) / T, dd = 3 * s2 - 2 * s;
  const mix = (k: 'x' | 'y' | 'z') => from[k] * a + out[k] * b + to[k] * c + into[k] * d, go = (k: 'x' | 'y' | 'z') => from[k] * da + out[k] * db + to[k] * dc + into[k] * dd;
  return { at: { x: mix('x'), y: mix('y'), z: mix('z') }, pace: { x: go('x'), y: go('y'), z: go('z') } };
};

/** Places along the edge where one can land, with room around them. */
export const perchesOf = (ground: Ground): Perch[] => {
  const all: Perch[] = [], { from, to, step, back, room } = C.perch;
  for (let z = from; z <= to; z += step) {
    // The edge itself: the last place, going east, that still belongs to the land.
    let x = 150;
    while (x < 200 && valeDistance(x, z) < -back) x += 0.25;
    if (x >= 200) continue;
    const e = 1.5, gx = valeDistance(x + e, z) - valeDistance(x - e, z), gz = valeDistance(x, z + e) - valeDistance(x, z - e), l = Math.hypot(gx, gz) || 1;
    const y = ground.height(x, z);
    // Their wings reach over a stone that is lower than their knees.
    if (ground.bodies.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + (b.top !== undefined && b.top < y + 0.5 ? 0 : room))) continue;
    all.push({ x, y, z, out: { x: gx / l, z: gz / l } });
  }
  return all;
};

export class Cloudwing {
  x = 0; y = 0; z = 0; yaw = 0;
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  mood: CloudwingMood = 'soar';
  /** Wing beat in radians, and how hard it works. */
  phase: number;
  effort = 0;
  /** 1: its wings are open. 1: it stands upright on its legs. 1: it bows. How hard it brakes before it lands. */
  readonly spread = new Glide(1);
  readonly upright = new Glide(0);
  readonly bow = new Glide(0);
  readonly brake = new Glide(0);
  readonly look = { yaw: 0, nod: 0 };
  bend = 0;
  lids = 0;
  glow = 0;
  onSound: (what: CloudwingSound) => void = () => {};
  /** It has come to somebody, and stands there. */
  onLand: () => void = () => {};
  private readonly rnd: () => number;
  private readonly orbit: { x: number; z: number; r: number; y: number; way: number };
  private readonly head = new Glide(0);
  private readonly nod = new Glide(0);
  private readonly tip = new Glide(0);
  private readonly rise = new Glide(0);
  private angle: number;
  /** How fast it turns, in radians per second. */
  private spin = 0;
  private legs: Leg[] = [];
  private along = 0;
  private perch: Perch | null = null;
  private time = 0;
  private until = 0;
  private hopNext = 0;
  private lookNext = 0;
  private wantYaw = 0;
  private wantNod = 0;
  private bowing = 0;
  private stretch = 0;
  private beats = 0;
  private nextBeats: number;
  private blink = 2;
  private clock = 0;
  private facing = 0;

  constructor(index: number, rnd: () => number) {
    this.rnd = rnd;
    this.chance = (index * 0.61803 + 0.17) % 1;
    this.size = lerp(C.size[0], C.size[1], this.chance);
    const [x, z, r, y] = C.orbits[index % C.orbits.length];
    this.orbit = { x, z, r, y, way: index % 2 ? 1 : -1 };
    this.angle = rnd() * Math.PI * 2;
    this.phase = rnd() * 6;
    this.nextBeats = 1 + rnd() * 6;
    const { at, pace } = this.circling(this.angle);
    Object.assign(this, at);
    this.yaw = Math.atan2(-pace.x, -pace.z);
    this.pose(0);
  }

  /** Where it is on its round over the clouds, and how it flies there. The round itself wanders a little. */
  private circling(a: number): { at: Place; pace: Place } {
    const o = this.orbit, r = o.r * (1 + 0.14 * Math.sin(a * 0.37 + this.chance * 9)), w = (C.speed / r) * o.way, sx = 9 * Math.sin(a * 0.13 + this.chance * 20), sz = 11 * Math.sin(a * 0.11 + this.chance * 7);
    return { at: { x: o.x + sx + Math.sin(a) * r, y: o.y + 2.6 * Math.sin(a * 0.29 + this.chance * 30), z: o.z + sz + Math.cos(a) * r }, pace: { x: Math.cos(a) * r * w, y: 0, z: -Math.sin(a) * r * w } };
  }

  get landed(): boolean { return this.mood === 'stand' || this.mood === 'hop'; }
  private get pace(): Place { return this.legs.length ? curve(this.legs[0], clamp(this.along / this.legs[0].seconds)).pace : this.circling(this.angle).pace; }

  private begin(mood: CloudwingMood): void { this.mood = mood; this.time = 0; }

  /** It glides in, from over the clouds and against the wind that comes up there. */
  come(perch: Perch): void {
    const here = { x: this.x, y: this.y, z: this.z }, out = this.pace, far = C.perch.gate, gate = { x: perch.x + perch.out.x * far, y: perch.y + 5.5, z: perch.z + perch.out.z * far }, into = { x: -perch.out.x * 4.4, y: -1.1, z: -perch.out.z * 4.4 };
    this.perch = perch;
    this.legs = [
      { from: here, out, to: gate, into, seconds: Math.max(3, Math.hypot(gate.x - here.x, gate.y - here.y, gate.z - here.z) / 4.6) },
      { from: gate, out: into, to: { x: perch.x, y: perch.y, z: perch.z }, into: { x: -perch.out.x * 0.5, y: -0.5, z: -perch.out.z * 0.5 }, seconds: far / 2.5 },
    ];
    this.along = 0;
    this.begin('come');
  }

  /** It lets itself fall into the wind, and goes back to the others. */
  leave(): void {
    if (this.mood === 'go' || this.mood === 'soar') return;
    const here = { x: this.x, y: this.y, z: this.z }, out = this.perch?.out ?? { x: 1, z: 0 }, flying = this.mood === 'come' && this.along < this.legs[0].seconds * 0.9, first = flying ? this.pace : { x: out.x * 1.2, y: 2.6, z: out.z * 1.2 };
    const gate = { x: here.x + out.x * 15, y: Math.max(here.y + (flying ? 0 : 1.5), this.orbit.y - 8), z: here.z + out.z * 15 }, away = { x: out.x * 5, y: 1.2, z: out.z * 5 };
    // It joins its round where that is closest to its way.
    let best = this.angle, least = Infinity;
    for (let k = 0; k < 16; k++) { const a = this.angle + k * 0.3927, { at, pace } = this.circling(a), dx = at.x - gate.x, dz = at.z - gate.z, d = Math.hypot(dx, dz) || 1, cost = d - 14 * ((dx * pace.x + dz * pace.z) / (d * C.speed)); if (cost < least) { least = cost; best = a; } }
    this.angle = best;
    const { at, pace } = this.circling(best);
    this.legs = [{ from: here, out: first, to: gate, into: away, seconds: flying ? 3.6 : 4 }, { from: gate, out: away, to: at, into: pace, seconds: Math.max(3, Math.hypot(at.x - gate.x, at.y - gate.y, at.z - gate.z) / 4.8) }];
    this.along = 0;
    if (!flying) this.onSound('leave');
    this.begin('go');
  }

  /** A short leap to a place, or only around to another side. */
  private hop(to: Place): void {
    const here = { x: this.x, y: this.y, z: this.z }, seconds = 0.55 + 0.16 * apart(here, to), up = 3.4 * seconds;
    this.legs = [{ from: here, out: { x: (to.x - here.x) / seconds, y: up, z: (to.z - here.z) / seconds }, to, into: { x: (to.x - here.x) / seconds / 2, y: -up * 0.8, z: (to.z - here.z) / seconds / 2 }, seconds }];
    this.along = 0;
    this.begin('hop');
  }

  /** A hand on its neck. True if it likes that. */
  touched(visitor: Visitor): boolean {
    if (this.mood !== 'stand') return false;
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.leave(); return false; }
    this.bowing = 4.5;
    this.until = Math.max(this.until, this.time + 20);
    this.glow = Math.max(this.glow, 0.5);
    this.onSound('touch');
    return true;
  }

  /** Somebody hums: it bows, and answers. */
  hear(): void {
    if (this.mood !== 'stand') return;
    this.bowing = Math.max(this.bowing, 3);
    this.until = Math.max(this.until, this.time + 15);
    this.onSound('answer');
  }

  update(dt: number, visitor: Visitor, ground: Ground, gust: number, calmDay: boolean): void {
    this.clock += dt;
    this.time += dt;
    const away = Math.hypot(this.x - visitor.x, this.z - visitor.z), near = Math.abs(this.y - visitor.y) < 6 ? away : 99;
    if (this.mood === 'soar') {
      this.angle += (C.speed / this.orbit.r) * this.orbit.way * dt * (0.94 + 0.12 * gust);
      const { at, pace } = this.circling(this.angle);
      this.follow(dt, at, pace);
    } else if (this.legs.length) this.travel(dt, ground);
    if (this.mood === 'come' && visitor.alarm > 0.5 && this.legs.length && Math.hypot(this.perch!.x - visitor.x, this.perch!.z - visitor.z) < C.shy * 1.5) this.leave();
    if (this.mood === 'stand') this.rest(dt, visitor, ground, near, calmDay);
    this.express(dt, gust);
    this.pose(dt);
  }

  private travel(dt: number, ground: Ground): void {
    const leg = this.legs[0];
    this.along += dt;
    const s = clamp(this.along / leg.seconds), { at, pace } = curve(leg, s), last = this.legs.length === 1;
    if (this.mood === 'hop') {
      Object.assign(this, { x: at.x, z: at.z, y: Math.max(at.y, ground.height(at.x, at.z)) });
      this.yaw += clamp(wrapAngle(this.facing - this.yaw), -0.8, 0.8) * Math.min(1, dt * 5.5);
    } else this.follow(dt, at, pace, this.mood === 'come' && last ? s : 0);
    if (this.along < leg.seconds) return;
    this.legs.shift();
    this.along -= leg.seconds;
    if (this.legs.length) return;
    this.along = 0;
    if (this.mood === 'go') { this.begin('soar'); this.perch = null; return; }
    this.y = ground.height(this.x, this.z);
    this.facing = this.yaw;
    if (this.mood === 'come') { this.until = lerp(C.stays[0], C.stays[1], this.rnd()); this.hopNext = 7 + this.rnd() * 5; this.lookNext = 0; this.onSound('land'); this.begin('stand'); this.onLand(); }
    else { const kept = this.until; this.begin('stand'); this.until = kept; }
  }

  /** Flies on along its way. `lands`: how far it is on the last piece of it. */
  private follow(dt: number, at: Place, pace: Place, lands = 0): void {
    const flat = Math.hypot(pace.x, pace.z), want = flat > 0.3 ? Math.atan2(-pace.x, -pace.z) : this.yaw, was = this.yaw;
    Object.assign(this, at);
    // It swings around, also when it has to turn back, and never snaps.
    this.spin += (clamp(wrapAngle(want - was) * 4, -3.2, 3.2) - this.spin) * soon(dt, 0.14);
    this.yaw = wrapAngle(was + this.spin * dt);
    const rate = dt > 0 ? wrapAngle(this.yaw - was) / dt : 0;
    this.bend += (rate / Math.max(1.5, flat) - this.bend) * soon(dt, 0.8);
    this.tip.follow(clamp(rate * 0.95, -0.75, 0.75) * (1 - lands), 0.9, dt);
    this.rise.follow(clamp(Math.atan2(pace.y, Math.max(1, flat)), -0.5, 0.6) * (1 - smooth(0.5, 0.9, lands)), 0.6, dt);
    this.brake.follow(smooth(0.45, 0.85, lands), 0.5, dt);
  }

  /** It stands there, looks around, and comes a little closer to those who stay quiet. */
  private rest(dt: number, visitor: Visitor, ground: Ground, near: number, calmDay: boolean): void {
    if ((near < C.shy && visitor.alarm > 0.35) || (near < C.tooClose && visitor.speed > 0.9) || this.time > this.until || !calmDay) { this.leave(); return; }
    this.bowing -= dt;
    this.stretch -= dt;
    const to = headingTo(this, visitor), off = wrapAngle(to - this.yaw);
    if (this.bowing > 0 || (near < 12 && this.clock % 11 < 5.5)) { this.wantYaw = clamp(off, -1.7, 1.7); this.wantNod = clamp(Math.atan2(visitor.y + visitor.eye - this.y - 1.45 * this.size, Math.max(1, near)), -0.5, 0.4); }
    else if (this.clock > this.lookNext) { this.lookNext = this.clock + 1.2 + this.rnd() * 3; this.wantYaw = (this.rnd() - 0.5) * 2.4; this.wantNod = (this.rnd() - 0.45) * 0.5; if (this.rnd() < 0.14) this.stretch = 2.6; }
    if (this.time < this.hopNext || this.bowing > 0) return;
    this.hopNext = this.time + 7 + this.rnd() * 6;
    // Closer, in a leap, as long as they are calm. Or only around, to face them.
    const closer = visitor.calm > C.calm && near > C.nearest + 0.5 && near < 18, way = closer ? to + (this.rnd() - 0.5) * 0.5 : this.yaw, long = closer ? Math.min(C.hop, near - C.nearest) : 0;
    const x = this.x - Math.sin(way) * long, z = this.z - Math.cos(way) * long, y = ground.height(x, z), free = Math.abs(y - this.y) < 0.7 && valeDistance(x, z) < -0.9 && !ground.bodies.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.5);
    if (closer && free) { this.facing = to; this.hop({ x, y, z }); }
    else if (Math.abs(off) > 1.25) { this.facing = this.yaw + clamp(off, -1.5, 1.5); this.hop({ x: this.x, y: this.y, z: this.z }); }
  }

  private express(dt: number, gust: number): void {
    const { mood } = this, leg = this.legs[0], s = leg ? clamp(this.along / leg.seconds) : 0, landing = mood === 'come' && this.legs.length === 1, starts = mood === 'go' && this.legs.length === 2, down = this.landed;
    this.spread.follow(mood === 'hop' ? 0.72 * smooth(1, 0.55, s) : mood === 'stand' ? (this.stretch > 0 ? 0.8 : 0.05 * gust) : 1, mood === 'stand' ? (this.stretch > 0 ? 0.9 : 0.75) : 0.28, dt);
    this.upright.follow(down ? 1 : landing ? smooth(0.62, 1, s) : 0, down ? 0.35 : starts ? 0.7 : 0.5, dt);
    if (!landing) this.brake.follow(0, 0.6, dt);
    this.bow.follow(this.bowing > 0 && mood === 'stand' ? smooth(0, 0.6, this.bowing) * 0.85 : 0, 0.7, dt);
    // In groups of a few beats, with long glides between them. Landing and leaving are hard work.
    if ((this.nextBeats -= dt) < 0) { this.beats = 2 + Math.floor(this.rnd() * 4); this.nextBeats = this.beats / C.beat + 5 + this.rnd() * 10; }
    if (this.beats > 0) this.beats -= dt * C.beat;
    const work = mood === 'stand' ? (this.stretch > 0 ? 0.12 : 0) : mood === 'hop' ? 0.75 : landing ? 0.25 + 0.75 * smooth(0.55, 0.85, s) : starts ? 1 - 0.7 * s : Math.max(this.beats > 0 ? 0.7 : 0, smooth(0.05, 0.3, this.rise.value) * 0.8);
    this.effort += (work - this.effort) * soon(dt, mood === 'hop' || landing || starts ? 0.22 : 0.6);
    this.phase = (this.phase + dt * Math.PI * 2 * C.beat * (0.4 + 0.6 * this.effort) * (mood === 'hop' ? 2.4 : landing || starts ? 1.9 : 1)) % (Math.PI * 200);
    if (mood !== 'stand') this.wantYaw = this.wantNod = 0;
    this.look.yaw = this.head.follow(mood === 'stand' ? this.wantYaw : clamp(-this.bend * 2.5, -0.5, 0.5), 0.5, dt);
    this.look.nod = this.nod.follow(this.wantNod, 0.45, dt);
    this.blink -= dt;
    if (this.blink < -0.18) this.blink = 2 + this.rnd() * 5;
    this.lids += (Math.max(this.blink < 0 ? Math.sin((-this.blink / 0.18) * Math.PI) : 0, this.bow.value > 0.6 ? 0.7 : 0) - this.lids) * soon(dt, 0.05);
    this.glow += ((this.bowing > 0 ? 1 : mood === 'stand' ? 0.15 : 0) - this.glow) * soon(dt, 0.8);
  }

  private pose(dt: number): void {
    const level = this.landed ? 0 : 1;
    if (this.landed) { this.tip.follow(0, 0.4, dt); this.rise.follow(0, 0.4, dt); }
    this.turn.setFromAxisAngle(Y, this.yaw).multiply(q.setFromAxisAngle(X, this.rise.value * (0.3 + 0.7 * level))).multiply(q.setFromAxisAngle(Z, this.tip.value));
  }

  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    if (!this.landed) return;
    const k = this.size, f = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
    add(this.x, this.y + 0.68 * k, this.z, 0.27 * k);
    add(this.x + f.x * 0.22 * k, this.y + (1.1 - 0.3 * this.bow.value) * k, this.z + f.z * 0.22 * k, 0.17 * k);
    add(this.x + f.x * (0.3 + 0.3 * this.bow.value) * k, this.y + (1.5 - 0.6 * this.bow.value) * k, this.z + f.z * (0.3 + 0.3 * this.bow.value) * k, 0.14 * k);
  }
}

export class Cloudwings {
  readonly all: Cloudwing[];
  readonly perches: readonly Perch[];
  /** One of them sings, answers or lands. */
  onSound: (who: Cloudwing, what: CloudwingSound) => void = () => {};
  /** One has come to the edge. */
  onLand: (who: Cloudwing) => void = () => {};
  /** How strong the wind is at a place. */
  gust: (x: number, z: number) => number = () => 0.5;
  private readonly rnd = random(CONFIG.world.seed + 2711);
  private readonly ground: Ground;
  /** Seconds for which the player has been calm at the edge, and until one may come again. */
  private quiet = 0;
  private pause = 0;
  private invited = 0;
  private nextCall = 8;
  private answers: { who: Cloudwing; after: number }[] = [];

  constructor(ground: Ground) {
    this.ground = ground;
    this.perches = perchesOf(ground);
    this.all = C.orbits.map((_, i) => {
      const one = new Cloudwing(i, this.rnd);
      one.onSound = (what) => this.onSound(one, what);
      one.onLand = () => this.onLand(one);
      return one;
    });
  }

  /** The one that stands at the edge, or is on its way there. */
  get guest(): Cloudwing | null { return this.all.find((c) => c.landed || c.mood === 'come') ?? null; }

  /** All the rocks have sung. One of them comes to everybody who is still there, if they don't run. */
  invite(): void { this.invited = C.invited; this.pause = 0; }

  update(dt: number, visitor: Visitor, { rain = 0, storm = 0 }: { rain?: number; storm?: number } = {}): void {
    const fair = rain < 0.3 && storm < 0.4, { guest } = this;
    for (const c of this.all) c.update(dt, visitor, this.ground, this.gust(c.x, c.z), fair);
    this.pause -= dt;
    this.invited -= dt;
    const edge = visitor.level === 'land' && !visitor.flies ? this.perches.reduce((least, p) => Math.min(least, Math.hypot(p.x - visitor.x, p.z - visitor.z)), Infinity) : Infinity;
    if (edge < C.reach && Math.abs(visitor.y - this.ground.height(visitor.x, visitor.z)) < 4) {
      const need = this.invited > 0 ? C.calm * 0.4 : C.calm;
      this.quiet = visitor.calm > need && visitor.alarm < 0.2 ? this.quiet + dt * (this.invited > 0 ? 3 : 1) : Math.max(0, this.quiet - dt * 2);
      if (!guest && fair && this.pause <= 0 && this.quiet > C.after) this.call(visitor);
    } else this.quiet = 0;
    this.nextCall -= dt;
    if (this.nextCall < 0) { this.nextCall = lerp(C.calls[0], C.calls[1], this.rnd()); this.sing(this.all[Math.floor(this.rnd() * this.all.length)], 'song'); }
    for (let i = this.answers.length - 1; i >= 0; i--) if ((this.answers[i].after -= dt) < 0) { this.sing(this.answers[i].who, 'answer'); this.answers.splice(i, 1); }
  }

  private sing(who: Cloudwing, what: CloudwingSound): void { this.onSound(who, what); }

  /** The nearest one comes to a place where they see it: in front of their eyes, not too close, and with no rock in between. */
  private call(visitor: Visitor): boolean {
    const [near, far] = C.perch.away, aside = (p: Perch) => { const a = Math.atan2(-(p.x - visitor.x), -(p.z - visitor.z)) - visitor.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
    const hidden = (p: Perch, d: number) => this.ground.bodies.some((b) => { if (b.top !== undefined && b.top < visitor.y + 0.8) return false; const t = ((b.x - visitor.x) * (p.x - visitor.x) + (b.z - visitor.z) * (p.z - visitor.z)) / d; return t > 0.6 && t < d && Math.hypot(b.x - visitor.x - ((p.x - visitor.x) * t) / d, b.z - visitor.z - ((p.z - visitor.z) * t) / d) < b.r + 0.3; });
    const worth = ({ p, d }: { p: Perch; d: number }) => -5 * aside(p) - 0.4 * d - (hidden(p, d) ? 4 : 0), fit = this.perches.map((p) => ({ p, d: Math.hypot(p.x - visitor.x, p.z - visitor.z) })).filter(({ d }) => d > near && d < far);
    if (!fit.length) return false;
    const [best] = fit.sort((a, b) => worth(b) - worth(a)), [who] = this.all.filter((c) => c.mood === 'soar').sort((a, b) => Math.hypot(a.x - best.p.x, a.z - best.p.z) - Math.hypot(b.x - best.p.x, b.z - best.p.z));
    if (!who) return false;
    who.come(best.p);
    this.pause = C.pause;
    this.quiet = 0;
    this.invited = 0;
    return true;
  }

  /** Somebody hums. Whoever stands there answers, and so do those in the air. */
  hear(visitor: Visitor): void {
    const { guest } = this;
    if (guest?.landed && apart(guest, visitor) < C.hears) { guest.hear(); return; }
    if (this.answers.length) return;
    const near = this.all.filter((c) => Math.hypot(c.x - visitor.x, c.z - visitor.z) < C.calling).sort((a, b) => apart(a, visitor) - apart(b, visitor));
    this.answers = near.slice(0, 2).map((who, i) => ({ who, after: 1.3 + i * 1.9 + this.rnd() * 0.6 }));
    if (near.length) { this.quiet += 2; this.nextCall = Math.max(this.nextCall, 12); }
  }
}
