// Sailkins: small animals in the crown of the great fan tree. They sit on the rims of its leaves, sail from branch to branch, and join
// people who fly by. No browser code, so tools/test-treetop.ts can run them.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { crownRim } from '../world/crownPlan.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { soon, wrapAngle } from './easing.ts';
import { SAIL_SEAT } from './sailkinShape.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const K = CONFIG.wildlife.sailkins, T = CONFIG.crown.top, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), v = new Vector3(), q = new Quaternion(), r = new Quaternion();
/** How steeply they sit, and how far they bend the head down to look ahead then. */
const UPRIGHT = 1.02, LEVEL = -0.86;
type Place = { x: number; y: number; z: number };

/** A place on the rim of a leaf. `ox`, `oz`: the direction away from the tree. Whoever sits there faces the way. */
export interface Perch extends Place { ox: number; oz: number; yaw: number; who: Sailkin | null }
/** sit: on a branch. glide: to another one. join: beside somebody who flies. home: back to the tree. lean: under a hand. */
/** scout: it flies out to something that it has seen, and circles above it. */
export type SailkinMood = 'sit' | 'glide' | 'join' | 'home' | 'lean' | 'scout';
export type SailkinSound = 'trill' | 'chirp' | 'purr' | 'wings';
interface Curve { a: Place; b: Place; c: Place; d: Place; t: number; seconds: number }

export const sailkinPerches = (foot: Place): Perch[] => [
  ...K.perches.map((height) => { const { x, y, z, ox, oz } = crownRim(height); return { x: foot.x + x, y: foot.y + y + 0.035, z: foot.z + z, ox, oz, yaw: Math.atan2(ox, oz), who: null }; }),
  ...K.ledge.map((deg) => { const a = (deg * Math.PI) / 180, ox = Math.cos(a), oz = Math.sin(a), out = T.radius - 0.04; return { x: foot.x + T.x + ox * out, y: foot.y + T.y + 0.035, z: foot.z + T.z + oz * out, ox, oz, yaw: Math.atan2(ox, oz), who: null }; }),
];

export class Sailkin {
  x = 0; y = 0; z = 0;
  readonly vel = { x: 0, y: 0, z: 0 };
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  readonly aloft = true;
  mood: SailkinMood = 'sit';
  perch: Perch;
  /** How far the sail is open, 0..1, and how hard it beats. */
  open = 0;
  beats = 0;
  readonly look = { yaw: 0, nod: LEVEL };
  lids = 0;
  glow = 0;
  /** How far the tail swings to a side. */
  swing = 0;
  onSound: (what: SailkinSound) => void = () => {};
  /** Where it flies, seen from above, how it climbs, and how it leans. */
  private yaw: number;
  private climb = 0;
  private bank = 0;
  private roll = 0;
  private rolls = 0;
  private curve: Curve | null = null;
  private clock: number;
  private for_ = 0;
  private until: number;
  private lookNext = 0;
  private wantYaw = 0;
  private wantNod = 0;
  private blink = 1;
  private pleased = 0;
  private listen = 0;
  /** Which place beside the visitor it has. */
  slot = 0;
  /** What it has flown out to. */
  private readonly seen = { x: 0, y: 0, z: 0 };
  /** Seconds before it leaps after somebody. */
  waits = 0;
  private readonly rnd: () => number;

  constructor(perch: Perch, index: number, rnd: () => number) {
    this.rnd = rnd; this.perch = perch; perch.who = this;
    this.chance = (index * 0.61803 + 0.21) % 1; this.size = lerp(K.size[0], K.size[1], rnd()); this.yaw = perch.yaw; this.clock = rnd() * 60; this.until = lerp(K.stays[0], K.stays[1], rnd());
    this.settle();
  }

  get flying(): boolean { return this.mood !== 'sit' && this.mood !== 'lean'; }
  get pace(): number { return Math.hypot(this.vel.x, this.vel.y, this.vel.z); }

  private begin(mood: SailkinMood, seconds = 0): void { this.mood = mood; this.for_ = 0; this.until = seconds; }

  /** The middle of its body while it sits on a perch. */
  private seat(p: Perch): Place {
    v.set(SAIL_SEAT[0], SAIL_SEAT[1], SAIL_SEAT[2]).multiplyScalar(this.size).applyQuaternion(q.setFromAxisAngle(Y, p.yaw).multiply(r.setFromAxisAngle(X, UPRIGHT)));
    return { x: p.x - v.x, y: p.y - v.y, z: p.z - v.z };
  }

  private settle(): void {
    Object.assign(this, this.seat(this.perch));
    Object.assign(this.vel, { x: 0, y: 0, z: 0 });
    this.yaw = this.perch.yaw; this.climb = this.bank = 0; this.open = 0;
    this.pose(1);
  }

  /** Lets go of its perch and takes another one. */
  private claim(p: Perch): void { if (this.perch.who === this) this.perch.who = null; this.perch = p; p.who = this; }

  /** Sails to a perch in a wide curve around the outside of the tree. */
  glideTo(p: Perch): void {
    const { x, y, z, vel } = this, from = this.perch, to = this.seat(p), far = Math.hypot(to.x - x, to.y - y, to.z - z), wide = 1.6 + far * 0.34, moving = this.flying;
    this.claim(p);
    this.curve = {
      a: { x, y, z }, b: moving ? { x: x + vel.x * 0.55, y: y + vel.y * 0.55, z: z + vel.z * 0.55 } : { x: x + from.ox * wide, y: y + 0.9, z: z + from.oz * wide },
      c: { x: to.x + p.ox * wide, y: to.y - 0.5, z: to.z + p.oz * wide }, d: to, t: 0, seconds: Math.max(1.5, (far * 1.25 + wide * 0.8) / K.speed),
    };
    if (!moving) this.onSound('wings');
    this.begin('glide');
  }

  /** After somebody who flies by. */
  join(slot: number, seconds: number, waits: number): void { this.slot = slot; this.waits = waits; this.begin('join', seconds + waits); }

  /** Out to something that it has seen from up here, and for so many seconds around above it. */
  scout(at: Place, seconds: number): void {
    if (this.perch.who === this) this.perch.who = null;
    Object.assign(this.vel, { x: this.perch.ox * 2.2, y: 1.6, z: this.perch.oz * 2.2 });
    Object.assign(this.seen, at);
    this.onSound('trill');
    this.pleased = 1;
    this.begin('scout', seconds);
  }

  /** Back to the tree. */
  leave(perch: Perch): void { this.claim(perch); this.curve = null; this.begin('home'); }

  /** Somebody hums. */
  hear(answers: boolean): void {
    if (this.mood === 'join') { if (this.rolls <= 0 && this.waits <= 0) { this.rolls = 1; this.onSound('trill'); } return; }
    this.listen = 3.5;
    if (answers) { this.pleased = Math.max(this.pleased, 0.7); this.onSound('chirp'); }
  }

  /** A quiet hand is welcome. */
  touched(visitor: Visitor): boolean {
    if (this.flying) return false;
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.until = 0; return false; }
    if (this.mood !== 'lean') this.onSound('purr');
    this.begin('lean', 4.8);
    return true;
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { ball(this.x, this.y, this.z, 0.3 * this.size); }

  update(dt: number, visitor: Visitor, goal: Place | null, pace: Place, floor: (at: Place) => number): void {
    this.clock += dt;
    this.for_ += dt;
    const was = { x: this.x, y: this.y, z: this.z };
    if (this.mood === 'join' && this.waits > 0) { this.waits -= dt; if (this.waits <= 0) { if (this.perch.who === this) this.perch.who = null; Object.assign(this.vel, { x: this.perch.ox * 2.2, y: 1.6, z: this.perch.oz * 2.2 }); this.onSound('trill'); this.pleased = 1; } }
    if (this.mood === 'glide' && this.curve) this.follow(dt);
    else if (this.mood === 'join' && this.waits <= 0 && goal) {
      // The further away it is, the faster it comes.
      const dx = goal.x - this.x, dy = goal.y - this.y, dz = goal.z - this.z, d = Math.hypot(dx, dy, dz) || 1, more = Math.min(K.catchUp, d * 0.75) / d;
      // Around those it flies with, never right in front of their eyes.
      const ex = this.x - visitor.x, ey = this.y - visitor.y - visitor.eye, ez = this.z - visitor.z, e = Math.hypot(ex, ey, ez) || 1, off = (Math.max(0, K.apart * 1.5 - e) * 2.6) / e;
      this.steer(dt, pace.x + dx * more + ex * off, pace.y + dy * more + ey * off, pace.z + dz * more + ez * off, floor, 1.2);
    } else if (this.mood === 'scout') {
      // Straight there, and then around it. The time counts from when it has come.
      const S = K.scouts, dx = this.seen.x - this.x, dz = this.seen.z - this.z, d = Math.hypot(dx, dz) || 1, near = clamp(1 - (d - S.radius) / 9, 0, 1), turn = near * 1.45 + clamp((S.radius - d) * 0.3, -0.5, 0.6) * near, speed = lerp(K.speed * 1.9, S.speed, near), c = Math.cos(turn), s = Math.sin(turn);
      if (near < 0.5) this.for_ = 0;
      this.steer(dt, ((dx * c - dz * s) / d) * speed, clamp((this.seen.y + S.high - this.y) * 0.5, -3.5, 3.2), ((dz * c + dx * s) / d) * speed, floor, 2);
    } else if (this.mood === 'home') {
      const p = this.perch, to = { x: p.x + p.ox * 4.5, y: p.y + 1.2, z: p.z + p.oz * 4.5 }, dx = to.x - this.x, dy = to.y - this.y, dz = to.z - this.z, d = Math.hypot(dx, dy, dz) || 1, speed = K.speed * 1.9;
      if (d < 3.2) this.glideTo(p);
      else this.steer(dt, (dx / d) * speed, clamp(dy * 0.5, -3.5, 3.2), (dz / d) * speed, floor, 3);
    }
    if (dt > 0 && this.mood === 'glide') Object.assign(this.vel, { x: (this.x - was.x) / dt, y: (this.y - was.y) / dt, z: (this.z - was.z) / dt });
    this.move(dt, visitor);
  }

  private steer(dt: number, wx: number, wy: number, wz: number, floor: (at: Place) => number, above: number): void {
    const { vel } = this, k = soon(dt, 0.55);
    vel.x += (wx - vel.x) * k; vel.y += (wy - vel.y) * k; vel.z += (wz - vel.z) * k;
    this.x += vel.x * dt; this.y += vel.y * dt; this.z += vel.z * dt;
    // Walls are seen early enough to rise above them.
    const low = Math.max(floor(this), floor({ x: this.x + vel.x * 1.4, y: this.y, z: this.z + vel.z * 1.4 })) + above;
    if (this.y < low) { vel.y += (Math.min(6, (low - this.y) * 1.6) - vel.y) * soon(dt, 0.18); }
  }

  private follow(dt: number): void {
    const c = this.curve!, was = c.t;
    c.t = Math.min(1, c.t + dt / c.seconds);
    // It drops off its branch, gathers speed, and slows down in front of the next.
    const s = c.t * c.t * (3 - 2 * c.t) * 0.55 + c.t * 0.45, u = 1 - s, at = (k: 'x' | 'y' | 'z') => u * u * u * c.a[k] + 3 * u * u * s * c.b[k] + 3 * u * s * s * c.c[k] + s * s * s * c.d[k];
    this.x = at('x'); this.y = at('y'); this.z = at('z');
    if (c.t < 1 || was >= 1) return;
    this.curve = null;
    this.settle();
    this.begin('sit', lerp(K.stays[0], K.stays[1], this.rnd()));
  }

  /** It has sat long enough, or somebody needs room. */
  restless(visitor: Visitor, away: number): boolean {
    return this.mood === 'sit' && (this.for_ > this.until || (away < K.room && visitor.calm < 0.3 && visitor.speed > 0.5 && this.for_ > 2));
  }

  /** It has flown beside them long enough. */
  get tired(): boolean { return (this.mood === 'join' || this.mood === 'scout') && this.for_ > this.until; }

  private move(dt: number, visitor: Visitor): void {
    const { vel } = this, flat = Math.hypot(vel.x, vel.z), end = this.curve ? smooth(0.84, 1, this.curve.t) : 0, air = this.mood === 'join' && this.waits > 0 ? false : this.flying;
    if (air) {
      if (flat > 0.4) {
        const to = Math.atan2(-vel.x, -vel.z), left = wrapAngle(to - this.yaw), k = soon(dt, 0.2);
        this.yaw = wrapAngle(this.yaw + left * k);
        this.bank += (clamp(left * 2.6, -0.85, 0.85) - this.bank) * soon(dt, 0.35);
      }
      this.climb += (Math.atan2(vel.y, Math.max(1.2, flat)) * 0.8 - this.climb) * soon(dt, 0.3);
      if (end > 0) { this.yaw = wrapAngle(this.yaw + wrapAngle(this.perch.yaw - this.yaw) * end * soon(dt, 0.1)); this.climb = lerp(this.climb, UPRIGHT, end); this.bank *= 1 - end; }
      this.open = Math.min(1 - end * 0.85, this.open + dt / 0.35);
      this.beats += (clamp(vel.y * 0.45 + Math.max(0, this.pace - 7.5) * 0.12 + 0.06 + end * 0.5) - this.beats) * soon(dt, 0.3);
      this.swing += (clamp(-this.bank * 0.7, -0.6, 0.6) - this.swing) * soon(dt, 0.4);
    } else {
      this.open = Math.max(0, this.open - dt / 0.3);
      this.beats *= Math.exp(-dt / 0.15);
      this.climb = UPRIGHT;
      this.bank += (Math.sin(this.clock * 0.35 + this.chance * 9) * 0.05 - this.bank) * soon(dt, 0.5);
      this.swing += (Math.sin(this.clock * 0.6 + this.chance * 7) * 0.22 - this.swing) * soon(dt, 0.8);
    }
    // A slow roll in the air, for joy.
    if (this.rolls > 0) { this.rolls = Math.max(0, this.rolls - dt / 1.25); const t = 1 - this.rolls; this.roll = t * t * (3 - 2 * t) * Math.PI * 2 * (this.slot % 2 ? -1 : 1); if (this.rolls === 0) this.roll = 0; }
    this.pose(1);
    this.gaze(dt, visitor, air);
    const lean = this.mood === 'lean';
    if (lean) { this.pleased = 1; if (this.for_ > this.until) this.begin('sit', lerp(K.stays[0], K.stays[1], this.rnd())); }
    this.pleased = Math.max(0, this.pleased - dt / 3);
    this.glow += (this.pleased - this.glow) * soon(dt, 0.7);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.6 + this.rnd() * 5;
    const shut = lean ? 0.78 : this.blink < 0.16 ? 1 : 0;
    this.lids += (shut - this.lids) * soon(dt, lean ? 0.4 : 0.05);
  }

  private pose(share: number): void {
    q.setFromAxisAngle(Y, this.yaw).multiply(r.setFromAxisAngle(X, this.climb)).multiply(r.setFromAxisAngle(Z, this.bank + this.roll));
    if (share >= 1) this.turn.copy(q); else this.turn.slerp(q, share);
  }

  private gaze(dt: number, visitor: Visitor, air: boolean): void {
    this.listen -= dt;
    const dx = visitor.x - this.x, dy = visitor.y + visitor.eye - this.y, dz = visitor.z - this.z, d = Math.hypot(dx, dy, dz);
    if (air) {
      // Beside somebody it looks over to them now and then.
      const over = this.mood === 'join' && Math.sin(this.clock * 0.55 + this.chance * 9) > 0.35;
      this.wantYaw = over ? clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -1.1, 1.1) : 0;
      this.wantNod = -this.climb * 0.4;
    } else if (this.listen > 0 || this.mood === 'lean' || (d < 7 && visitor.calm > 0.15)) {
      this.wantYaw = clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -1.2, 1.2);
      this.wantNod = LEVEL + clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.7) + (this.mood === 'lean' ? 0.08 * Math.sin(this.clock * 2) : 0);
    } else if (this.clock > this.lookNext) {
      this.lookNext = this.clock + 1.2 + this.rnd() * 3.4;
      this.wantYaw = (this.rnd() - 0.5) * 2.1;
      this.wantNod = LEVEL + (this.rnd() - 0.45) * 0.5;
    }
    const k = soon(dt, 0.16);
    this.look.yaw += (this.wantYaw - this.look.yaw) * k;
    this.look.nod += (this.wantNod - this.look.nod) * k;
  }
}

export class Sailkins {
  readonly all: Sailkin[];
  readonly perches: Perch[];
  private readonly foot: Place;
  private readonly floor: (at: Place) => number;
  private readonly rnd = random(CONFIG.world.seed + 71);
  /** Where the visitor has been, and how fast they go. */
  private readonly last = { x: 1e6, y: 0, z: 0 };
  private readonly pace = { x: 0, y: 0, z: 0 };
  private heading = 0;
  private clock = 0;
  private rests = 0;
  private aloft = 0;
  private readonly goal = { x: 0, y: 0, z: 0 };
  /** Somebody has company in the air now. */
  onJoin: () => void = () => {};

  /** `floor`: height of whatever is below a place, and of the land even where that is higher. */
  constructor(foot: Place, floor: (at: Place) => number) {
    this.foot = foot; this.floor = floor;
    this.perches = sailkinPerches(foot);
    const n = this.perches.length;
    this.all = Array.from({ length: K.count }, (_, i) => new Sailkin(this.perches[Math.floor((i * n) / K.count)], i, this.rnd));
  }

  /** Those who fly beside somebody. */
  get beside(): Sailkin[] { return this.all.filter((s) => s.mood === 'join' && s.waits <= 0); }

  /** A free perch, the best by `worth`. */
  private free(worth: (p: Perch) => number): Perch | null {
    let best: Perch | null = null, most = -Infinity;
    for (const p of this.perches) { if (p.who) continue; const w = worth(p); if (w > most) { most = w; best = p; } }
    return best;
  }

  update(dt: number, visitor: Visitor): void {
    this.clock += dt;
    const { last, pace } = this, moved = Math.hypot(visitor.x - last.x, visitor.y - last.y, visitor.z - last.z);
    // Those who are put somewhere else have not flown there.
    if (moved < 40 * dt + 0.5) { const k = soon(dt, 0.25); pace.x += ((visitor.x - last.x) / dt - pace.x) * k; pace.y += ((visitor.y - last.y) / dt - pace.y) * k; pace.z += ((visitor.z - last.z) / dt - pace.z) * k; } else pace.x = pace.y = pace.z = 0;
    last.x = visitor.x; last.y = visitor.y; last.z = visitor.z;
    this.heading = wrapAngle(this.heading + wrapAngle(visitor.yaw - this.heading) * soon(dt, 0.9));
    this.company(dt, visitor);
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    for (const a of this.all) {
      const away = Math.hypot(a.x - visitor.x, a.y - visitor.y - 1, a.z - visitor.z);
      if (a.mood === 'join') {
        const [right, up, ahead] = K.slots[a.slot], t = this.clock * 0.8 + a.chance * 20, g = this.goal, x = right + Math.sin(t) * 0.55, y = up + Math.sin(t * 1.37 + 1) * 0.35, z = ahead + Math.sin(t * 0.71 + 2) * 0.7;
        g.x = visitor.x + x * c - z * s; g.y = visitor.y + visitor.eye + y; g.z = visitor.z - x * s - z * c;
        a.update(dt, visitor, g, pace, this.floor);
        if (a.tired) this.dismiss(a);
        continue;
      }
      if (a.mood === 'scout' && a.tired) { this.dismiss(a); continue; }
      if (a.restless(visitor, away)) {
        const from = a.perch, round = Math.atan2(from.ox, from.oz), to = this.free((p) => {
          const turn = Math.abs(wrapAngle(Math.atan2(p.ox, p.oz) - round)), far = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z);
          // Around the tree, not through it, and not to where somebody stands.
          return -(turn > 1.9 ? 20 : 0) - Math.abs(p.y - from.y) * 0.25 - Math.max(0, far - 9) * 0.5 - Math.max(0, 2.5 - Math.hypot(p.x - visitor.x, p.y - visitor.y, p.z - visitor.z)) * 6 + this.rnd() * 4;
        });
        if (to) a.glideTo(to);
      }
      a.update(dt, visitor, null, pace, this.floor);
    }
  }

  /** Decides who flies along. */
  private company(dt: number, visitor: Visitor): void {
    const J = K.joins, flies = visitor.level === 'aloft' && visitor.flies === true, far = Math.hypot(visitor.x - this.foot.x, visitor.z - this.foot.z);
    this.rests -= dt;
    this.aloft = flies ? this.aloft + dt : 0;
    if (!flies || far > J.leash) { for (const a of this.all) if (a.mood === 'join') this.dismiss(a); return; }
    if (this.aloft < 1.4 || this.rests > 0 || far > J.within || visitor.y - this.floor(visitor) < J.room || Math.hypot(this.pace.x, this.pace.z) > 9.5) return;
    const near = this.all.filter((a) => a.mood === 'sit').sort((a, b) => Math.hypot(a.x - visitor.x, a.y - visitor.y, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.y - visitor.y, b.z - visitor.z)).slice(0, J.most);
    if (!near.length) return;
    this.rests = J.seconds[1] + 14;
    near.forEach((a, i) => a.join(i, lerp(J.seconds[0], J.seconds[1], this.rnd()), 0.1 + i * 0.7));
    this.onJoin();
  }

  /** One of them flies over to something that lies out there, and shows where it is. */
  scout(at: Place): boolean {
    const out = this.all.filter((a) => a.mood === 'sit').sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
    if (!out || this.all.some((a) => a.mood === 'scout')) return false;
    out.scout(at, K.scouts.seconds);
    return true;
  }

  private dismiss(a: Sailkin): void {
    if (a.waits > 0) { a.waits = 0; a.mood = 'sit'; return; }
    const p = this.free((p) => (a.x - p.x) * p.ox + (a.z - p.z) * p.oz - Math.hypot(a.x - p.x, a.z - p.z) * 0.4 - Math.abs(a.y - p.y) * 0.2 + this.rnd() * 2);
    a.leave(p ?? a.perch);
  }

  /** Someone hums: those beside them roll over once, and one or two of the others answer. */
  hear(visitor: Visitor): void {
    const near = this.all.filter((a) => !a.flying && Math.hypot(a.x - visitor.x, a.y - visitor.y, a.z - visitor.z) < K.hears).sort((a, b) => Math.hypot(a.x - visitor.x, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.z - visitor.z));
    near.forEach((a, i) => a.hear(i < 2));
    for (const a of this.beside) a.hear(true);
  }
}
