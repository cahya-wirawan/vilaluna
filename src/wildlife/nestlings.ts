// Three young sailkins in a nest on a floating rock, and the one that looks after them. They come closer to somebody who sits still
// beside them, one hop after the other. No browser code, so tools/test-rocks.ts can run them.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { SkySpot } from '../world/skyPlan.ts';
import type { Visitor } from './calm.ts';
import { soon, wrapAngle } from './easing.ts';
import { SAIL_SEAT } from './sailkinShape.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const N = CONFIG.wildlife.nestlings, WIDE = CONFIG.skyRocks.size.nest, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), v = new Vector3(), q = new Quaternion(), r = new Quaternion();
const UPRIGHT = 1.02, LEVEL = -0.86;
type Place = { x: number; y: number; z: number };
/** A place for their paws. */
interface Seat extends Place { yaw: number; /** In the nest, on its rim, or out on the moss. */ where: 'in' | 'rim' | 'out' }
export type NestlingSound = 'peep' | 'answer' | 'purr' | 'wings';
interface Hop { from: Place; to: Place; yaw: number; high: number; t: number; seconds: number }

/** What both have in common: a body that sits, hops or sails, and a face that looks at people. */
class Small {
  x = 0; y = 0; z = 0;
  readonly turn = new Quaternion();
  readonly size: number;
  readonly chance: number;
  readonly aloft = true;
  open = 0;
  beats = 0;
  readonly look = { yaw: 0, nod: LEVEL };
  lids = 0;
  glow = 0;
  swing = 0;
  onSound: (what: NestlingSound) => void = () => {};
  protected yaw = 0;
  protected climb = UPRIGHT;
  protected bank = 0;
  protected pleased = 0;
  protected listen = 0;
  protected leans = 0;
  protected clock: number;
  private blink: number;
  private lookNext = 0;
  private wantYaw = 0;
  private wantNod = LEVEL;
  protected readonly rnd: () => number;

  constructor(size: number, chance: number, rnd: () => number) { this.size = size; this.chance = chance; this.rnd = rnd; this.clock = rnd() * 60; this.blink = rnd() * 4; }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { ball(this.x, this.y, this.z, 0.32 * this.size); }

  /** Where the middle of its body is while its paws are on a seat. */
  protected seat(p: Place, yaw: number, climb = UPRIGHT): Place {
    v.set(SAIL_SEAT[0], SAIL_SEAT[1], SAIL_SEAT[2]).multiplyScalar(this.size).applyQuaternion(q.setFromAxisAngle(Y, yaw).multiply(r.setFromAxisAngle(X, climb)));
    return { x: p.x - v.x, y: p.y - v.y, z: p.z - v.z };
  }

  protected finish(dt: number, visitor: Visitor, air: boolean): void {
    this.turn.setFromAxisAngle(Y, this.yaw).multiply(r.setFromAxisAngle(X, this.climb)).multiply(r.setFromAxisAngle(Z, this.bank));
    this.listen -= dt;
    this.leans -= dt;
    const dx = visitor.x - this.x, dy = visitor.y + visitor.eye - this.y, dz = visitor.z - this.z, flat = Math.hypot(dx, dz), near = Math.hypot(flat, dy) < N.sees;
    if (air) { this.wantYaw = 0; this.wantNod = -this.climb * 0.4; }
    else if (this.listen > 0 || this.leans > 0 || (near && Math.sin(this.clock * 0.5 + this.chance * 9) > -0.5)) {
      this.wantYaw = clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -1.3, 1.3);
      // Young ones tilt their heads a lot.
      this.wantNod = LEVEL + clamp(Math.atan2(dy, flat), -0.5, 0.8) + 0.07 * Math.sin(this.clock * 2.1 + this.chance * 7);
    } else if (this.clock > this.lookNext) { this.lookNext = this.clock + 0.9 + this.rnd() * 2.8; this.wantYaw = (this.rnd() - 0.5) * 2.2; this.wantNod = LEVEL + (this.rnd() - 0.4) * 0.6; }
    const k = soon(dt, 0.14);
    this.look.yaw += (this.wantYaw - this.look.yaw) * k;
    this.look.nod += (this.wantNod - this.look.nod) * k;
    if (this.leans > 0) this.pleased = 1;
    this.pleased = Math.max(0, this.pleased - dt / 3);
    this.glow += (this.pleased - this.glow) * soon(dt, 0.7);
    if ((this.blink -= dt) < 0) this.blink = 1.4 + this.rnd() * 4.5;
    this.lids += ((this.leans > 0 ? 0.78 : this.blink < 0.16 ? 1 : 0) - this.lids) * soon(dt, this.leans > 0 ? 0.4 : 0.05);
    this.swing += (Math.sin(this.clock * 0.7 + this.chance * 7) * 0.24 - this.swing) * soon(dt, 0.8);
  }

  hear(): void { this.listen = 4; this.pleased = Math.max(this.pleased, 0.8); this.onSound('answer'); }
  /** A quiet hand is welcome. */
  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) return false;
    if (this.leans <= 0) this.onSound('purr');
    this.leans = 4.6;
    return true;
  }
}

export class Nestling extends Small {
  at: Seat;
  readonly home: Seat;
  private hop: Hop | null = null;
  private waits: number;
  /** Seconds that it still tries out its sail, without going anywhere. */
  private tries = 0;

  constructor(home: Seat, index: number, rnd: () => number) {
    super(lerp(N.size[0], N.size[1], (index * 0.618) % 1), (index * 0.618 + 0.13) % 1, rnd);
    this.home = this.at = home;
    this.yaw = home.yaw;
    this.waits = 2 + rnd() * 8;
    Object.assign(this, this.seat(home, home.yaw));
  }

  get hops(): boolean { return this.hop !== null; }

  /** A leap to another place, with the sail open on the way. */
  go(to: Seat): void {
    if (this.hop) return;
    const from = { x: this.x, y: this.y, z: this.z }, end = this.seat(to, to.yaw), far = Math.hypot(end.x - from.x, end.z - from.z);
    this.at = to;
    this.hop = { from, to: end, yaw: Math.atan2(-(end.x - from.x), -(end.z - from.z)), high: 0.16 + far * 0.24 + Math.max(0, end.y - from.y) * 0.5, t: 0, seconds: 0.42 + far * 0.26 };
    this.tries = 0;
    this.onSound('wings');
  }

  override touched(visitor: Visitor): boolean { return !this.hop && super.touched(visitor); }

  /** It has nothing to do: a look around, a stretch, or a leap onto the rim and back. */
  private idle(dt: number, free: (from: Seat) => Seat | null): void {
    if ((this.waits -= dt) > 0 || this.leans > 0) return;
    this.waits = lerp(N.every[0], N.every[1], this.rnd());
    const what = this.rnd();
    if (what < 0.45) { this.tries = 1.6; return; }
    const to = this.at.where === 'in' ? free(this.at) : this.home;
    if (to) this.go(to);
  }

  update(dt: number, visitor: Visitor, plays: boolean, free: (from: Seat) => Seat | null): void {
    this.clock += dt;
    if (!this.hop && plays) this.idle(dt, free);
    const h = this.hop;
    if (h) {
      h.t = Math.min(1, h.t + dt / h.seconds);
      const s = h.t, air = Math.sin(Math.PI * s);
      this.x = lerp(h.from.x, h.to.x, s); this.z = lerp(h.from.z, h.to.z, s);
      this.y = lerp(h.from.y, h.to.y, s) + h.high * 4 * s * (1 - s) * (1 - 0.25 * s);
      // It turns towards where it goes, and at the end to where it wants to look.
      this.yaw = wrapAngle(this.yaw + wrapAngle((s < 0.6 ? h.yaw : this.at.yaw) - this.yaw) * soon(dt, 0.1));
      this.climb += (lerp(UPRIGHT, 0.35, smooth(0.05, 0.35, s) * smooth(1, 0.72, s)) - this.climb) * soon(dt, 0.07);
      this.open = smooth(0.02, 0.28, s) * smooth(1, 0.82, s);
      this.beats = air * 0.9;
      if (h.t >= 1) { this.hop = null; this.waits = 1.5 + this.rnd() * 3; }
    } else {
      this.tries = Math.max(0, this.tries - dt);
      const wide = smooth(0, 0.35, this.tries) * smooth(1.6, 1.3, this.tries), k = soon(dt, 0.12);
      this.open += (wide * 0.85 - this.open) * k;
      this.beats += (wide * 0.8 - this.beats) * k;
      this.climb += (UPRIGHT + 0.06 * Math.sin(this.clock * 1.3 + this.chance * 8) - this.climb) * k;
      this.bank += (Math.sin(this.clock * 0.6 + this.chance * 9) * 0.06 - this.bank) * soon(dt, 0.5);
      this.yaw = wrapAngle(this.yaw + wrapAngle(this.at.yaw - this.yaw) * soon(dt, 0.25));
      Object.assign(this, this.seat(this.at, this.yaw, this.climb));
      // It bobs up when it tries its wings.
      this.y += wide * 0.05 * Math.abs(Math.sin(this.clock * 11)) * this.size;
    }
    this.finish(dt, visitor, h !== null);
  }
}

/** The one that looks after them. It circles around the rock, and comes to sit on the rim when somebody is there who keeps still. */
export class Nurse extends Small {
  private readonly rim: Seat;
  private readonly middle: Place;
  private sits = false;
  private way = 0;
  /** 0 in the air, 1 on the rim. */
  private down = 0;

  constructor(rim: Seat, middle: Place, rnd: () => number) {
    super(N.nurse, 0.37, rnd);
    this.rim = rim; this.middle = middle;
    this.way = rnd() * 6;
    this.climb = 0;
  }

  get landed(): boolean { return this.down >= 1; }
  override touched(visitor: Visitor): boolean { return this.landed && super.touched(visitor); }

  update(dt: number, visitor: Visitor, wanted: boolean): void {
    this.clock += dt;
    this.sits = wanted;
    const { circle } = N, was = { x: this.x, y: this.y, z: this.z };
    this.way += (dt * circle.speed) / circle.r;
    const a = this.way, wide = circle.r * (1 + 0.16 * Math.sin(a * 0.7)), sky = { x: this.middle.x + Math.sin(a) * wide, y: this.middle.y + circle.up + 0.9 * Math.sin(a * 1.9), z: this.middle.z + Math.cos(a) * wide }, end = this.seat(this.rim, this.rim.yaw);
    // It only leaves its circle where the nest lies ahead of it.
    if (this.sits || this.down > 0) this.down = clamp(this.down + (this.sits ? dt : -dt) / circle.lands);
    const k = this.down * this.down * (3 - 2 * this.down), over = Math.sin(Math.PI * k) * 0.8;
    this.x = lerp(sky.x, end.x, k); this.y = lerp(sky.y, end.y, k) + over; this.z = lerp(sky.z, end.z, k);
    const dx = this.x - was.x, dz = this.z - was.z, landed = this.down >= 1, close = smooth(0.8, 1, this.down);
    if (landed) this.yaw = wrapAngle(this.yaw + wrapAngle(this.rim.yaw - this.yaw) * soon(dt, 0.25));
    else if (dt > 0 && Math.hypot(dx, dz) < 3 && Math.hypot(dx, dz) > 1e-4) {
      const left = wrapAngle(Math.atan2(-dx, -dz) - this.yaw);
      this.yaw = wrapAngle(this.yaw + left * soon(dt, 0.3) * (1 - close) + wrapAngle(this.rim.yaw - this.yaw) * close * soon(dt, 0.12));
      this.bank += (clamp(left * 2.2, -0.6, 0.6) * (1 - close) - this.bank) * soon(dt, 0.4);
    }
    this.climb += (lerp(0.06, UPRIGHT, close) - this.climb) * soon(dt, 0.2);
    this.open += ((landed ? 0 : 1 - close * 0.6) - this.open) * soon(dt, 0.25);
    this.beats += ((landed ? 0 : 0.12 + 0.5 * Math.max(0, Math.sin(a * 1.9 + 1.2)) ** 3 + close * 0.5) - this.beats) * soon(dt, 0.3);
    if (landed) { this.bank *= 1 - soon(dt, 0.3); }
    this.finish(dt, visitor, !landed);
  }
}

export class Nestlings {
  readonly young: Nestling[];
  readonly nurse: Nurse;
  readonly spot: SkySpot;
  /** They have come out to somebody. */
  onCome: () => void = () => {};
  onSound: (who: Small, what: NestlingSound) => void = () => {};
  private readonly rnd = random(CONFIG.world.seed + 97);
  private readonly rims: Seat[];
  private quiet = 0;
  private peeps = 2;
  private next = 0;
  private rests = 0;
  private told = false;

  constructor(spot: SkySpot) {
    this.spot = spot;
    const seat = (a: number, d: number, up: number, where: Seat['where'], yaw = Math.atan2(-Math.cos(a), -Math.sin(a))): Seat => { const x = spot.x + Math.cos(a) * d, z = spot.z + Math.sin(a) * d; return { x, y: spot.ground(x, z) + up, z, yaw, where }; };
    this.young = [0.5, 2.6, 4.7].map((a, i) => new Nestling(seat(a, WIDE * 0.36, 0.17, 'in'), i, this.rnd));
    this.rims = [0.1, 1.35, 3.1, 4.05].map((a) => seat(a, WIDE * 0.93, 0.44, 'rim'));
    this.nurse = new Nurse(seat(5.5, WIDE * 0.95, 0.44, 'rim'), spot, this.rnd);
    for (const s of this.all) s.onSound = (what) => this.onSound(s, what);
  }

  get all(): Small[] { return [...this.young, this.nurse]; }
  /** How many of them are out on the moss. */
  get out(): number { return this.young.filter((y) => y.at.where === 'out').length; }

  /** A place on the rim that nobody has. */
  private readonly free = (): Seat | null => { const left = this.rims.filter((s) => this.young.every((y) => y.at !== s)); return left.length ? left[Math.floor(this.rnd() * left.length)] : null; };

  /** Where one of them sits in front of somebody. */
  private beside(visitor: Visitor, index: number): Seat | null {
    const { spot } = this, to = Math.atan2(spot.x - visitor.x, spot.z - visitor.z);
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
      const a = to + (index - 1) * 0.8 + turn, d = N.beside + 0.14 * (index % 2), x = visitor.x + Math.sin(a) * d, z = visitor.z + Math.cos(a) * d, off = Math.hypot(x - spot.x, z - spot.z), y = spot.ground(x, z);
      // Neither into the wall of the nest, nor where the rock ends, nor onto one another.
      if (off < WIDE * 1.32 || off > spot.r + 1.9 || Math.abs(y - spot.y) > 1.2 || this.young.some((o) => o.at.where === 'out' && Math.hypot(o.at.x - x, o.at.z - z) < 0.42)) continue;
      return { x, y: y + 0.01, z, yaw: Math.atan2(-(visitor.x - x), -(visitor.z - z)), where: 'out' };
    }
    return null;
  }

  update(dt: number, visitor: Visitor): void {
    const { spot } = this, away = Math.hypot(visitor.x - spot.x, visitor.y - spot.y, visitor.z - spot.z), here = visitor.level === 'aloft' && !visitor.flies && away < N.comes;
    this.quiet = here && visitor.calm > N.calm && visitor.alarm < 0.3 && visitor.speed < 0.25 ? this.quiet + dt : Math.max(0, this.quiet - dt * 3);
    const trusts = this.quiet > N.after, scared = visitor.level === 'aloft' && away < 6 && visitor.alarm > 0.5;
    this.next -= dt;
    this.rests -= dt;
    if (this.next <= 0) for (const [i, y] of this.young.entries()) {
      if (y.hops) continue;
      if (trusts && y.at.where !== 'out') {
        const to = this.beside(visitor, i);
        if (!to) continue;
        // First onto the rim, then down to them.
        y.go(y.at.where === 'in' ? this.free() ?? to : to);
        this.next = 0.55 + this.rnd() * 0.7;
        if (this.out === 1 && !this.told) { this.told = true; this.onCome(); }
        break;
      }
      const far = Math.hypot(visitor.x - y.at.x, visitor.z - y.at.z);
      if (y.at.where === 'out' && (scared || !here || far > 2.6 || (far < 0.5 && visitor.speed > 0.3))) { y.go(y.home); this.next = scared ? 0.08 : 0.4; break; }
    }
    if (!this.out) this.told = false;
    for (const y of this.young) y.update(dt, visitor, !trusts && y.at.where !== 'out', this.free);
    if (trusts) this.rests = 14;
    this.nurse.update(dt, visitor, this.rests > 0);
    if (away < 24 && (this.peeps -= dt) < 0) { this.peeps = lerp(here ? 1.4 : 3, here ? 4.5 : 9, this.rnd()); this.onSound(this.young[Math.floor(this.rnd() * this.young.length)], 'peep'); }
  }

  /** Somebody hums. */
  hear(visitor: Visitor): void {
    const { spot } = this;
    if (visitor.level !== 'aloft' || Math.hypot(visitor.x - spot.x, visitor.y - spot.y, visitor.z - spot.z) > 14) return;
    for (const s of this.all) s.hear();
  }
}
