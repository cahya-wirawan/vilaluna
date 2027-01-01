// Tumblers: they hop, sit up and look, curl into a ball and let the wind roll them, then unroll, shake, and hop back.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { touchField } from '../rendering/touchField.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { apart, Glide, headingTo, soon, wrapAngle } from './easing.ts';
import type { Spot } from './paths.ts';
import { Range, type Home, type WaterLevel } from './range.ts';
import type { Breeze } from './rays.ts';
import { clamp, lerp, smooth } from './sculpt.ts';

const T = CONFIG.wildlife.tumblers, Y = new Vector3(0, 1, 0), v = new Vector3(), q = new Quaternion(), tilt = new Quaternion();

/**
 * sit: looking about. hop: on the way somewhere. curl: rolled up, waiting for a gust or for someone loud to go away.
 * roll: carried by the wind. shake: just unrolled. visit: coming to someone quiet, and sitting with them. purr: under a hand.
 */
export type TumblerMood = 'sit' | 'hop' | 'curl' | 'roll' | 'shake' | 'visit' | 'purr';
export type TumblerSound = 'chirp' | 'answer' | 'purr' | 'land' | 'roll' | 'shake';
interface Jump { x: number; y: number; z: number; dx: number; dy: number; dz: number; t: number; seconds: number; high: number }

export class Tumbler {
  x: number; y: number; z: number; yaw: number;
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  /** Lives in a garden on the floating rock. */
  aloft = false;
  /** Has come alone to a garden, and has a nest there where it sleeps at night. */
  alone = false;
  den: Spot | null = null;
  sleepy = false;
  mood: TumblerMood = 'sit';
  /** 1 is a closed ball. */
  curl = 0;
  /** Taller above 0, flatter below. */
  stretch = 0;
  readonly look = { yaw: 0, nod: 0 };
  lids = 0;
  fluff = 0;
  glow = 0;
  vx = 0; vz = 0;
  onSound: (what: TumblerSound) => void = () => {};
  private readonly range: Range;
  private readonly rnd: () => number;
  private readonly breeze: Breeze;
  private readonly head = new Glide(0);
  private readonly nod = new Glide(0);
  private wantYaw = 0;
  private wantNod = 0;
  private jump: Jump | null = null;
  private pause = 0;
  private spring = 0;
  private goal: Spot | null = null;
  private hurry = 0;
  private clock: number;
  private moodFor = 0;
  private until: number;
  private lookNext = 0;
  private blink = 1;
  private air = 0;
  private lift = 0;
  private still = 0;
  private scared = false;
  private upright = 1;

  constructor(range: Range, at: Spot, index: number, rnd: () => number, breeze: Breeze) {
    this.range = range; this.rnd = rnd; this.breeze = breeze; this.x = at.x; this.z = at.z; this.y = range.land.height(at.x, at.z);
    this.chance = (index * 0.61803 + 0.12) % 1; this.size = lerp(T.size[0], T.size[1], rnd()); this.yaw = rnd() * Math.PI * 2; this.clock = rnd() * 60; this.until = 2 + rnd() * 12;
    this.stand(1);
  }

  /** On the ground, unrolled and free to do something else. */
  get atEase(): boolean { return (this.mood === 'sit' || this.mood === 'hop' || this.mood === 'visit') && !this.jump; }
  /** Metres per second while it rolls. */
  get pace(): number { return this.mood === 'roll' ? Math.hypot(this.vx, this.vz) : 0; }
  /** Its feet are on the ground. */
  get grounded(): boolean { return !this.jump && this.air === 0; }

  /** Where it stands, or where it will come down. */
  get lands(): Spot { const j = this.jump; return j ? { x: j.x + j.dx, z: j.z + j.dz } : this; }

  private begin(mood: TumblerMood, seconds = 0): void { this.mood = mood; this.moodFor = 0; this.until = seconds; }

  /** A hand: it purrs under a quiet one, and rolls up from any other. */
  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.hide(true); return false; }
    if (this.mood !== 'purr') this.onSound('purr');
    this.goal = null;
    this.begin('purr', 4.6);
    return true;
  }

  private hide(scared: boolean): void {
    if (this.mood === 'curl' || this.mood === 'roll') { this.scared ||= scared; this.moodFor = 0; return; }
    this.scared = scared;
    this.goal = null;
    this.begin('curl', scared ? 3 + this.rnd() * 3 : 7);
  }

  /** Someone hums: it sits up and looks, and may chirp back. */
  hear(answers: boolean): void {
    if (!this.atEase) return;
    this.goal = null;
    if (this.mood === 'hop') this.begin('sit', 4 + this.rnd() * 3);
    this.lookNext = this.clock + 4;
    this.listen = 3.2;
    if (answers) this.onSound('answer');
  }
  private listen = 0;

  /** The garden plays: it stays and listens. */
  enjoy(seconds: number): void {
    if (!this.atEase) return;
    this.goal = null;
    this.begin(this.mood === 'visit' ? 'visit' : 'sit', seconds);
    this.listen = Math.max(this.listen, seconds);
  }

  /** One small hop on the spot, in time with the music. */
  drum(): void {
    if (this.atEase && this.grounded && !this.goal) this.leap(this.x, this.z, this.yaw, 0.22);
  }

  update(dt: number, visitor: Visitor, others: readonly Tumbler[], sitting: number): void {
    this.clock += dt;
    this.moodFor += dt;
    const away = apart(this, visitor), need = lerp(T.visitCalm[0], T.visitCalm[1], this.chance), gust = this.breeze.gustAt(this.x, this.z);
    if (away < T.shyWithin && visitor.alarm > 0.35 && !this.jump && this.mood !== 'curl' && this.mood !== 'roll') {
      // Too close to run: roll up. Otherwise hop off.
      if (away < 1.9 || this.mood === 'shake') this.hide(true);
      else if (this.hurry < 1) this.flee(visitor);
    }
    // Room for one that comes rolling by.
    if (this.atEase && !this.goal) for (const o of others) if (o.mood === 'roll' && apart(o, this) < 0.95) {
      this.goal = this.range.pick(this.rnd, this, 0.7, 1.8, (p) => apart(p, o) - Math.max(0, 1 - apart(p, visitor)) * 3, 8);
      if (this.goal) { this.hurry = 0.9; this.pause = 0; this.begin('hop'); }
      break;
    }
    switch (this.mood) {
      case 'sit':
        this.gaze(visitor, away);
        if (gust > T.gust && this.moodFor > 2 && this.rnd() < dt * 0.9) this.hide(false);
        else if (visitor.calm > need && away < T.visitWithin && away > 0.5 && this.moodFor > 1.5) this.begin('visit');
        else if (this.moodFor > this.until && !this.jump) { if (this.den && this.sleepy) this.rest(this.den); else this.wander(others, visitor); }
        break;
      case 'hop':
        if (!this.goal && !this.jump) { this.hurry = 0; this.begin('sit', 3 + this.rnd() * 10); }
        break;
      case 'curl': this.wait(gust, visitor, away); break;
      case 'roll': this.roll(dt, gust, visitor, others); break;
      case 'shake':
        if (this.moodFor > this.until) this.begin('sit', 1.5 + this.rnd() * 5);
        break;
      case 'visit': this.visit(visitor, others, away, need, sitting); break;
      case 'purr':
        this.lookTo(visitor, 1);
        if (this.moodFor > this.until) this.begin(visitor.calm > need ? 'visit' : 'sit', 4);
        break;
    }
    if (this.mood !== 'roll') this.hop(dt, visitor, others);
    this.move(dt);
    // Tall grass makes room for it, as it does for the player.
    if (this.y - this.range.land.height(this.x, this.z) < 0.12 && Math.max(Math.abs(this.x - visitor.x), Math.abs(this.z - visitor.z)) < CONFIG.floor.wide / 2) touchField.press(this.x, this.z, this.vx, this.vz, dt, 0.4 + this.size);
  }

  // ------------------------------------------------------------ moods

  private wander(others: readonly Tumbler[], visitor: Visitor): void {
    const { home } = this.range, w = this.breeze.direction.value, up = { x: home.x - w.x * home.radius * 0.35, z: home.z - w.y * home.radius * 0.35 };
    // Back against the wind, not too far from the others.
    this.goal = this.range.pick(this.rnd, this, 1.2, 7, (p) => {
      let near = 99;
      for (const o of others) if (o !== this) near = Math.min(near, apart(o, p));
      return -apart(p, up) * 0.06 - Math.max(0, 1 - near) * 2 - Math.max(0, near - 4) * 0.12 - Math.max(0, 1.4 - apart(p, visitor)) * 2 - this.range.land.fertility(p.x, p.z) * 1.4 + this.rnd();
    });
    this.hurry = 0.2 + this.rnd() * 0.3;
    this.begin('hop');
    if (!this.goal) this.begin('sit', 3);
    else if (this.rnd() < 0.3) this.onSound('chirp');
  }

  /** Home to the nest, and there into a ball. */
  private rest(den: Spot): void {
    if (apart(this, den) < 0.2) { this.hide(false); return; }
    const step = this.range.clear(this, den) ? den : this.range.pick(this.rnd, this, 1, 5, (p) => -apart(p, den));
    this.hurry = 0.15;
    this.goal = step && { x: step.x, z: step.z };
    this.begin(step ? 'hop' : 'sit', step ? 0 : 3);
  }

  private flee(visitor: Visitor): void {
    this.hurry = 1;
    this.goal = this.range.pick(this.rnd, this, 4, 9, (p) => apart(p, visitor) - Math.abs(wrapAngle(headingTo(this, p) - headingTo(visitor, this))) * 1.6, 20);
    if (this.goal) this.begin('hop'); else this.hide(true);
  }

  private wait(gust: number, visitor: Visitor, away: number): void {
    if (this.curl < 0.97) return;
    // Asleep in its nest, no wind takes it.
    if (this.den && this.sleepy && apart(this, this.den) < 0.3) { this.moodFor = Math.min(this.moodFor, this.until - 1.5); return; }
    if (gust > T.gust * 0.8) { this.vx = this.vz = 0; this.still = 0; this.begin('roll'); this.onSound('roll'); return; }
    if (this.moodFor < this.until || (this.scared && visitor.alarm > 0.25 && away < T.shyWithin)) return;
    this.open();
  }

  private open(): void { this.scared = false; this.yaw = this.rnd() * Math.PI * 2; this.upright = 0; this.vx = this.vz = 0; this.begin('shake', 2.1); this.onSound('shake'); }

  private visit(visitor: Visitor, others: readonly Tumbler[], away: number, need: number, sitting: number): void {
    if (visitor.calm < need * 0.6) { this.goal = null; this.begin('sit', 2); return; }
    const near = lerp(T.visitDistance[0], T.visitDistance[1], clamp(sitting / 9));
    this.hurry = 0.3;
    if (away > near + 0.5 && !this.goal && !this.jump && this.moodFor > 0.6) {
      // Everybody finds a place of their own around the visitor, most of them where they can be seen.
      const here = Math.atan2(this.x - visitor.x, this.z - visitor.z), front = visitor.yaw + Math.PI;
      for (let i = 0; i < 9 && !this.goal; i++) {
        const a = lerp(front, front + wrapAngle(here - front), 0.45) + (this.rnd() - 0.5) * 1.7, r = near + this.rnd() * 0.5 + i * 0.1, p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
        if (this.range.free(p.x, p.z) && !others.some((o) => o !== this && apart(o, p) < 0.62) && this.range.clear(this, p)) this.goal = p;
      }
      if (!this.goal) { const step = this.range.pick(this.rnd, this, 1, 5, (p) => -apart(p, visitor)); if (step && apart(step, visitor) < away - 0.4) this.goal = step; }
      this.moodFor = 0;
    }
    if (this.goal) return;
    if (away < near + 0.7) {
      // Close enough: look up at them, tilt the head, shuffle a little.
      this.lookTo(visitor, 1);
      const to = headingTo(this, visitor);
      if (Math.abs(wrapAngle(to - this.yaw)) > 0.9 && !this.jump && this.pause < 0) this.leap(this.x, this.z, to, 0.35);
      if (this.moodFor > 5 + this.chance * 6) { this.moodFor = 0; if (this.rnd() < 0.5) this.onSound('chirp'); }
    } else this.gaze(visitor, away);
  }

  private gaze(visitor: Visitor, away: number): void {
    if (this.listen > 0) { this.lookTo(visitor, 1); return; }
    if (this.clock < this.lookNext) return;
    this.lookNext = this.clock + 0.9 + this.rnd() * 3;
    if (away < 11 && this.rnd() < 0.55) { this.lookTo(visitor, 1); return; }
    this.wantYaw = (this.rnd() - 0.5) * 2.2;
    this.wantNod = (this.rnd() - 0.45) * 0.5;
  }

  private lookTo(visitor: Visitor, share: number): void {
    const up = visitor.y + visitor.eye - this.y - 0.7 * this.size;
    this.wantYaw = clamp(wrapAngle(headingTo(this, visitor) - this.yaw), -1.25, 1.25) * share;
    this.wantNod = clamp(Math.atan2(up, Math.max(0.3, apart(this, visitor))), -0.3, 0.72) * share + 0.05 * Math.sin(this.clock * 1.3);
  }

  // ------------------------------------------------------------ hopping

  private hop(dt: number, visitor: Visitor, others: readonly Tumbler[]): void {
    this.pause -= dt;
    const j = this.jump;
    if (j) {
      j.t = Math.min(1, j.t + dt / j.seconds);
      this.x = j.x + j.dx * j.t; this.z = j.z + j.dz * j.t;
      this.y = Math.max(j.y + j.dy * j.t + 4 * j.high * j.t * (1 - j.t), this.range.land.height(this.x, this.z));
      if (j.t < 1) return;
      this.jump = null;
      this.y = this.range.land.height(this.x, this.z);
      this.spring -= 3.2 + 6 * j.high;
      this.pause = lerp(0.55, 0.04, this.hurry) * (0.5 + this.rnd());
      if (j.high > 0.05) this.onSound('land');
      return;
    }
    const g = this.goal;
    if (!g || this.pause > 0 || this.mood === 'curl' || this.mood === 'shake') return;
    const left = apart(this, g);
    if (left < 0.14) { this.goal = null; return; }
    const long = Math.min(left, T.hop.length * (0.7 + 0.5 * this.hurry) * (this.size / 0.38)), to = headingTo(this, g);
    for (const off of [0, 0.55, -0.55, 1.1, -1.1]) {
      const x = this.x - Math.sin(to + off) * long, z = this.z - Math.cos(to + off) * long;
      if (!this.range.free(x, z) || Math.hypot(x - visitor.x, z - visitor.z) < 0.6 || others.some((o) => { const p = o.lands; return o !== this && Math.hypot(p.x - x, p.z - z) < 0.5 * (this.size + o.size) + 0.05; })) continue;
      this.leap(x, z, to + off, 0.6 + 0.4 * (long / T.hop.length));
      return;
    }
    this.pause = 0.6;
    if (this.rnd() < 0.4) this.goal = null;
  }

  private leap(x: number, z: number, yaw: number, strength: number): void {
    const L = this.range.land, y = L.height(x, z);
    this.jump = { x: this.x, y: this.y, z: this.z, dx: x - this.x, dy: y - this.y, dz: z - this.z, t: 0, seconds: T.hop.seconds * (0.75 + 0.3 * strength), high: T.hop.height * strength * (1 + 0.5 * this.hurry) + Math.max(0, y - this.y) * 0.5 };
    this.yaw = yaw; // turns in the air
    this.spring += 2.2;
    this.wantYaw *= 0.3; this.wantNod = 0;
  }

  // ------------------------------------------------------------ rolling

  private roll(dt: number, gust: number, visitor: Visitor, others: readonly Tumbler[]): void {
    const L = this.range.land, r = this.size * 0.47, w = this.breeze.direction.value, e = 0.25, sx = (L.height(this.x + e, this.z) - L.height(this.x - e, this.z)) / (2 * e), sz = (L.height(this.x, this.z + e) - L.height(this.x, this.z - e)) / (2 * e);
    const push = T.push * gust * (0.8 + 0.4 * this.chance), drag = this.air > 0 ? 0.2 : 0.75;
    this.vx += (w.x * push - sx * 2.6 - this.vx * drag) * dt; this.vz += (w.y * push - sz * 2.6 - this.vz * drag) * dt;
    for (const o of others) {
      if (o === this) continue;
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), room = 0.5 * (this.size + o.size) + 0.06;
      if (d >= room || d < 1e-3) continue;
      // Rolls around the others instead of through them.
      const ux = dx / d, uz = dz / d, into = Math.min(0, this.vx * ux + this.vz * uz), out = (room - d) * Math.min(1, dt * 25);
      this.vx += ux * (dt * 3 - into * 0.9); this.vz += uz * (dt * 3 - into * 0.9);
      if (this.range.free(this.x + ux * out, this.z + uz * out)) { this.x += ux * out; this.z += uz * out; }
    }
    const from = Math.hypot(this.x - visitor.x, this.z - visitor.z);
    if (from < 0.6) { this.vx += ((this.x - visitor.x) / (from + 0.01)) * 6 * dt; this.vz += ((this.z - visitor.z) / (from + 0.01)) * 6 * dt; }
    let pace = Math.hypot(this.vx, this.vz);
    if (pace > T.rollSpeed) { this.vx *= T.rollSpeed / pace; this.vz *= T.rollSpeed / pace; pace = T.rollSpeed; }
    // Edges, trunks, stones and water stop it softly.
    const far = 0.35 + pace * 0.12, nx = this.x + (this.vx / (pace || 1)) * far, nz = this.z + (this.vz / (pace || 1)) * far;
    const open = (x: number, z: number) => this.range.free(x, z) || this.range.leaves(this, x, z);
    if (pace > 0.02 && !open(nx, nz)) {
      const alongX = open(this.x + Math.sign(this.vx) * far, this.z), alongZ = open(this.x, this.z + Math.sign(this.vz) * far);
      this.vx *= alongX ? 0.96 : -0.25; this.vz *= alongZ ? 0.96 : -0.25;
      if (!open(this.x + this.vx * dt, this.z + this.vz * dt)) this.vx = this.vz = 0;
    }
    this.x += this.vx * dt; this.z += this.vz * dt;
    // Small leaps over bumps in the ground.
    if (this.air > 0 || this.lift > 0) { this.lift -= 6.5 * dt; this.air = Math.max(0, this.air + this.lift * dt); if (this.air === 0) { this.lift = 0; this.onSound('land'); } }
    else if (pace > 0.9 && this.rnd() < dt * 1.3) this.lift = 0.5 + this.rnd() * 0.55;
    this.y = L.height(this.x, this.z) + this.air;
    if (pace > 1e-3) this.turn.premultiply(q.setFromAxisAngle(v.set(this.vz, 0, -this.vx).divideScalar(pace), (pace / r) * dt)).normalize();
    this.still = pace < 0.3 ? this.still + dt : 0;
    if ((this.still > 1.1 || this.moodFor > 14) && this.air === 0 && pace < 0.7) this.open();
    else if (this.moodFor > 14 && this.air === 0) { this.vx *= 1 - 1.6 * dt; this.vz *= 1 - 1.6 * dt; }
  }

  // ------------------------------------------------------------ body language

  /** Stands on its feet, a little tilted with the ground. */
  private stand(share: number): void {
    const L = this.range.land, e = 0.2, sx = (L.height(this.x + e, this.z) - L.height(this.x - e, this.z)) / (2 * e), sz = (L.height(this.x, this.z + e) - L.height(this.x, this.z - e)) / (2 * e);
    v.set(-sx * 0.6, 1, -sz * 0.6).normalize();
    tilt.setFromUnitVectors(Y, v).multiply(q.setFromAxisAngle(Y, this.yaw));
    if (share >= 1) this.turn.copy(tilt); else this.turn.slerp(tilt, share);
  }

  private move(dt: number): void {
    const closed = this.mood === 'curl' || this.mood === 'roll';
    this.curl = closed ? Math.min(1, this.curl + dt / 0.55) : Math.max(0, this.curl - dt / 0.95);
    if (this.mood !== 'roll') {
      this.upright = Math.min(1, this.upright + dt / 0.8);
      if (!closed) this.stand(this.upright < 1 ? soon(dt, 0.2) : soon(dt, this.jump ? 0.07 : 0.12));
    }
    if (this.mood === 'shake' && this.moodFor > 0.9 && this.moodFor < 1.75) this.turn.multiply(q.setFromAxisAngle(v.set(0, 0.8, 0.6), 0.24 * Math.sin((this.moodFor - 0.9) * 42) * Math.sin(((this.moodFor - 0.9) / 0.85) * Math.PI)));
    this.listen = Math.max(0, this.listen - dt);
    // Legs and body are one soft spring.
    const calm = this.mood === 'purr' ? -0.05 + 0.02 * Math.sin(this.clock * 5) : this.listen > 0 ? 0.12 : this.jump ? 0.1 * Math.cos(this.jump.t * Math.PI) : 0;
    for (let left = dt; left > 0; left -= 1 / 90) { const s = Math.min(left, 1 / 90); this.spring += ((calm - this.stretch) * 210 - this.spring * 17) * s; this.stretch += this.spring * s; }
    this.stretch = clamp(this.stretch, -0.24, 0.22);
    if (this.mood === 'shake' || closed) this.wantYaw = this.wantNod = 0;
    if (this.mood === 'purr') { this.wantNod += 0.1; }
    this.look.yaw = this.head.follow(this.wantYaw, 0.32, dt);
    this.look.nod = this.nod.follow(this.wantNod, 0.36, dt);
    this.blink -= dt;
    if (this.blink < -0.17) this.blink = this.rnd() < 0.2 ? 0.12 : 1.5 + this.rnd() * 4.5;
    this.lids += (Math.max(this.blink < 0 ? Math.sin((-this.blink / 0.17) * Math.PI) : 0, this.mood === 'purr' ? 0.72 : closed ? 1 : this.mood === 'shake' && this.moodFor < 1.7 ? 0.6 : 0) - this.lids) * soon(dt, 0.045);
    this.fluff += ((this.mood === 'purr' ? 1 : this.mood === 'shake' ? smooth(0.8, 1.1, this.moodFor) * smooth(2.1, 1.7, this.moodFor) : 0) - this.fluff) * soon(dt, 0.25);
    this.glow += ((this.mood === 'purr' ? 1 : this.listen > 0 ? 0.4 : 0) - this.glow) * soon(dt, 0.6);
  }

  balls(add: (x: number, y: number, z: number, r: number) => void): void { add(this.x, this.y + 0.5 * this.size, this.z, 0.56 * this.size + 0.03); }
}

export class Tumblers {
  readonly all: Tumbler[];
  readonly range: Range;
  private readonly rnd = random(CONFIG.world.seed + 577);

  constructor(land: Land, level: WaterLevel, obstacles: readonly { x: number; z: number; r: number }[], breeze: Breeze, home: Home = T.home) {
    const { rnd } = this, range = this.range = new Range(land, level, home, obstacles, T.needs), taken: Spot[] = [], w = breeze.direction.value;
    this.all = Array.from({ length: T.count }, (_, i) => {
      // In groups of three to five, on the side the wind comes from.
      const at = range.anywhere(rnd, (p) => { const near = Math.min(99, ...taken.map((t) => apart(t, p))), group = i % 4 === 0 ? smooth(4, 12, near) * 2 : -Math.abs(near - 1.6) * 0.5; return group - Math.max(0, 0.7 - near) * 5 - ((p.x - home.x) * w.x + (p.z - home.z) * w.y) * 0.02 - land.fertility(p.x, p.z) * 1.5; }, 90);
      taken.push(at);
      return new Tumbler(range, at, i, rnd, breeze);
    });
  }

  /** `above`: the same visitor for those who live on the floating rock. */
  update(dt: number, visitor: Visitor, above = visitor): void {
    let sitting = 0;
    for (const t of this.all) { t.update(dt, t.aloft ? above : visitor, t.alone ? [t] : this.all, sitting); if (t.mood === 'visit') sitting++; }
  }

  hear(visitor: Visitor, above = visitor): void {
    const near = this.all.filter((t) => apart(t, t.aloft ? above : visitor) < T.hears).sort((a, b) => apart(a, visitor) - apart(b, visitor));
    near.forEach((t, i) => t.hear(i < 3));
  }
}
