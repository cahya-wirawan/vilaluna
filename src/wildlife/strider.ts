// One reedstrider: what it is up to, where it looks, and how that moves its body.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Visitor } from './calm.ts';
import { apart, Eased, headingTo, soon, wrapAngle } from './easing.ts';
import { facing, type Foot } from './grazerPose.ts';
import type { Spot } from './paths.ts';
import type { Range } from './range.ts';
import { clamp, lerp, smooth } from './sculpt.ts';
import { Stilts, type Motion } from './stilts.ts';
import { BILL_TIP, StriderPose, type Stance } from './striderPose.ts';

const S = CONFIG.wildlife.striders, N = CONFIG.wildlife.daily.striders;
/** Room they leave between each other's middles, in metres. */
const BERTH = 1.7;

/**
 * stand: looking about. wade: on the way somewhere. sip: bill in the water. preen: bill in its plumes. watch: looking at
 * the player. call: singing. visit: coming to see someone who sits still. greet: head lowered to a hand. leave: striding off.
 * sleep: bill in its plumes, and one leg drawn up.
 */
export type StriderMood = 'stand' | 'wade' | 'sip' | 'preen' | 'watch' | 'call' | 'visit' | 'greet' | 'leave' | 'sleep';
export type StriderCall = 'song' | 'answer' | 'greeting';

export class Strider {
  readonly walker: Stilts;
  readonly pose: StriderPose;
  readonly stance: Stance;
  readonly size: number;
  readonly index: number;
  mood: StriderMood = 'stand';
  /** 0 silent, 1 in full voice. */
  voice = 0;
  onCall: (seconds: number, kind: StriderCall) => void = () => {};
  /** The bill touches the water. */
  onSip: (at: Vector3) => void = () => {};
  /** What it leaves on the living floor: nothing where it stands in water. */
  readonly tracks: { readonly x: number; readonly z: number; readonly size: number; readonly walker: { readonly feet: Foot[]; stands(i: number): boolean } };
  private readonly range: Range;
  private readonly rnd: () => number;
  private readonly head = new Eased(new Vector3(0, 3.08, -1));
  private readonly gaze = new Eased(new Vector3(0, -0.1, -1));
  private readonly wantHead = new Vector3(0, 3.08, -1);
  private readonly wantGaze = new Vector3(0, -0.1, -1);
  private readonly turn = new Quaternion();
  private readonly spot = new Vector3();
  private goal: Spot | null = null;
  private face: number | null = null;
  private clock: number;
  private moodFor = 0;
  private until: number;
  private look = { next: 0, side: 0, up: 0, reach: 0 };
  private drink = { x: 0, z: 0, left: 0, down: false };
  private sing = { at: 0, seconds: 0 };
  private stuck = 0;
  private headSeconds = 2;
  private lookAgain = 8;
  private swallow = 0;
  private open = 0;
  private blink = 2;
  private air = 0;
  private replan = 0;
  private side = 1;
  /** How fast asleep it is, 0..1. */
  drowsy = 0;
  private leg = { up: -1, next: 0, was: -1 };
  /** Something in the distance that it looks at, for so many seconds. */
  private heeding: { at: { x: number; y: number; z: number }; left: number } | null = null;

  constructor(range: Range, at: Spot, yaw: number, size: number, index: number, rnd: () => number) {
    this.range = range; this.size = size; this.index = index; this.rnd = rnd;
    this.walker = new Stilts(range, at.x, at.z, yaw, size, S.gait, rnd());
    this.pose = new StriderPose(size);
    this.clock = rnd() * 100;
    this.until = 4 + rnd() * 10;
    const w = this.walker;
    this.stance = { x: w.x, y: w.y, z: w.z, yaw, pitch: 0, roll: 0, sway: 0, bend: 0, bow: 0, feet: w.feet, head: this.head.value, gaze: this.gaze.value, tilt: 0, crest: 0.1, throat: 0, tail: 0, breath: 0, lids: 0, glow: 0 };
    this.tracks = { get x() { return w.x; }, get z() { return w.z; }, size: 0.62 * size, walker: { feet: w.feet, stands: (i) => w.stands(i) && range.depth(w.feet[i].x, w.feet[i].z) < 0.02 } };
    this.pose.bend(this.stance);
  }

  get x(): number { return this.walker.x; }
  get y(): number { return this.walker.y; }
  get z(): number { return this.walker.z; }
  /** Asleep, with one leg drawn up. */
  get tucked(): boolean { return this.drowsy > 0.8 && this.walker.tuckedUp > 0.8; }
  get atEase(): boolean { return this.mood === 'stand' || this.mood === 'wade' || this.mood === 'preen' || this.mood === 'watch' || this.mood === 'sleep' || (this.mood === 'visit' && !this.goal); }

  /** Something in the distance: up goes the head. */
  heed(at: { x: number; y: number; z: number }, seconds: number): void { if (this.mood === 'sleep' || this.mood === 'stand' || this.mood === 'preen') this.heeding = { at, left: seconds }; }

  /** `song`: it sings the song of the forest, which has a voice of its own. */
  call(kind: StriderCall, seconds: number, song = false): void {
    this.goal = null;
    this.begin(kind === 'greeting' ? 'greet' : 'call', 0);
    this.sing = { at: kind === 'greeting' ? 1.3 : 0.9, seconds };
    if (!song) this.onCall(seconds, kind);
  }

  /** A hand reaches out. It bows its head to someone calm, and steps away from anyone else. */
  touched(visitor: Visitor): boolean {
    if (this.mood === 'greet') return true;
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3 || this.mood === 'leave') { this.leave(visitor); return false; }
    this.call('greeting', 3.4);
    return true;
  }

  /** `bedtime`: the hours in which they sleep. */
  update(dt: number, visitor: Visitor, others: readonly Strider[], centre: Spot, bedtime = false): void {
    this.others = others;
    this.clock += dt;
    this.moodFor += dt;
    this.lookAgain -= dt;
    const w = this.walker, away = apart(visitor, w), need = S.visitCalm + this.index * 0.07;
    if (this.mood !== 'leave' && ((away < S.shyWithin * (0.45 + 0.55 * visitor.alarm) && visitor.alarm > 0.35) || (away < 2 && visitor.speed > 0.9 && visitor.calm < 0.35))) this.leave(visitor);

    let speed = 0;
    switch (this.mood) {
      case 'stand':
        this.idle();
        if (this.moodFor <= this.until) break;
        if (bedtime) this.turnIn(others, centre); else this.next(others, centre, visitor);
        break;
      case 'sleep': this.sleep(bedtime); break;
      case 'preen': this.preen(); break;
      case 'sip': this.sip(); break;
      case 'wade':
      case 'leave':
        speed = this.follow(dt, this.mood === 'leave' ? S.leaveSpeed : S.walkSpeed);
        if (!this.goal) this.begin(this.mood === 'leave' && away < 18 ? 'watch' : 'stand', 3 + this.rnd() * 5);
        break;
      case 'watch':
        this.lookAt(visitor, 0);
        if (this.moodFor > this.until) { this.begin('stand', 2 + this.rnd() * 6); this.lookAgain = 16 + this.rnd() * 14; }
        break;
      case 'call':
        this.wantHead.set(0.1 * Math.sin(this.clock * 0.6), 3.2, -0.86);
        this.wantGaze.set(0.12 * Math.sin(this.clock * 0.6), 0.2, -1);
        this.headSeconds = 1.6;
        if (this.moodFor > this.sing.at + this.sing.seconds + 1) this.begin('stand', 3 + this.rnd() * 6);
        break;
      case 'greet':
        this.greet(visitor);
        if (this.moodFor > this.sing.at + this.sing.seconds + 2.4) this.begin(visitor.calm > need ? 'visit' : 'watch', 4);
        break;
      case 'visit': speed = this.visit(dt, visitor, others, away); break;
    }
    if (this.heeding && (this.heeding.left -= dt) < 0) this.heeding = null;
    if (this.heeding && (this.mood === 'sleep' || this.mood === 'stand' || this.mood === 'preen')) this.lookUp(this.heeding.at);
    this.drowsy += ((this.mood === 'sleep' && this.moodFor > 3 && !this.heeding ? 1 : 0) - this.drowsy) * soon(dt, this.mood === 'sleep' && !this.heeding ? 2.2 : 0.7);
    if (this.drowsy < 0.004) this.drowsy = 0;
    if (this.atEase && this.mood !== 'visit' && !(this.mood === 'sleep' && bedtime)) {
      if (visitor.calm > need && away < S.visitWithin && this.goVisit(visitor, others)) this.begin('visit', 0);
      else if (this.mood !== 'watch' && this.lookAgain < 0 && away < S.lookWithin && visitor.speed > 0.4) this.begin('watch', 3 + this.rnd() * 2);
    }

    // Wait for a visitor in the way.
    if (speed > 0) {
      const fx = w.x - Math.sin(w.yaw) * 1.1, fz = w.z - Math.cos(w.yaw) * 1.1;
      if (this.mood !== 'leave' && Math.hypot(visitor.x - fx, visitor.z - fz) < 1.2) speed = 0;
    }
    // All four feet on the ground first.
    w.tucks = this.mood === 'sleep' ? this.leg.up : -1;
    if (w.ready) w.update(dt, speed, this.face ?? w.yaw); else w.update(dt, 0, w.yaw);
    this.move(dt);
  }

  private begin(mood: StriderMood, seconds: number): void { this.mood = mood; this.moodFor = 0; this.until = seconds; this.stuck = 0; this.look.next = 0; }

  // ------------------------------------------------------------ moods

  /** Looks about: the head turns to something, rests there, and turns to the next thing. */
  private idle(): void {
    const l = this.look;
    if (this.clock > l.next) { l.next = this.clock + 2.4 + this.rnd() * 4.2; l.side = (this.rnd() * 2 - 1) * 1.25; l.up = (this.rnd() - 0.6) * 0.4; l.reach = this.rnd(); }
    this.face = null;
    this.wantHead.set(-Math.sin(l.side) * 0.3, 2.96 + 0.18 * l.reach + 0.02 * Math.sin(this.clock * 0.9), -0.82 - 0.24 * Math.cos(l.side) + 0.1 * l.reach);
    this.wantGaze.set(-Math.sin(l.side), l.up - 0.06, -Math.cos(l.side));
    this.headSeconds = 1.5;
  }

  private next(others: readonly Strider[], centre: Spot, visitor: Visitor): void {
    const w = this.walker, chance = this.rnd(), reach = (x: number) => { const c = Math.cos(w.yaw), s = Math.sin(w.yaw), z = -1.28; return { x: w.x + (x * c + z * s) * this.size, z: w.z + (z * c - x * s) * this.size }; };
    this.side = this.rnd() < 0.5 ? -1 : 1;
    const x = this.side * (0.1 + this.rnd() * 0.3), at = reach(x);
    if (chance < 0.55 && this.range.depth(at.x, at.z) > 0.03) { this.drink = { x, z: -1.28, left: 2 + Math.floor(this.rnd() * 2), down: true }; this.begin('sip', 0); return; }
    if (chance > 0.84) { this.begin('preen', 5 + this.rnd() * 3); return; }
    const { range } = this, goal = range.pick(this.rnd, w, 3, 13, (p) => {
      const d = range.depth(p.x, p.z), near = Math.min(...others.map((o) => (o === this ? 99 : apart(p, o))));
      return smooth(0, 0.08, d) * 0.8 + smooth(0.6, 0.3, d) * 0.4 - Math.max(0, apart(p, centre) - 6) * 0.16 - Math.max(0, 4 - near) * 0.7 - Math.max(0, 5 - apart(p, visitor)) * 0.5 - Math.abs(wrapAngle(headingTo(w, p) - w.yaw)) * 0.14 - (this.crossed(p) ? 1 : 0) + this.rnd() * 0.5;
    });
    if (!goal) { this.begin('stand', 4); return; }
    this.goal = goal;
    this.begin('wade', 0);
  }

  /** To a shallow place close to the others, and to sleep there. */
  private turnIn(others: readonly Strider[], centre: Spot): void {
    const { range, walker: w } = this, [least, most] = N.depth, room = (p: Spot) => Math.min(...others.map((o) => (o === this ? 99 : apart(p, o)))), fine = (p: Spot) => { const d = range.depth(p.x, p.z); return d > least && d < most; };
    if (this.tries < 4 && !(fine(w) && room(w) > 2.2 && (apart(w, centre) < 7 || room(w) < 7))) {
      this.tries++;
      const goal = range.pick(this.rnd, w, 2, 14, (p) => (fine(p) ? 2 : 0) - Math.max(0, apart(p, centre) - 4) * 0.12 - Math.max(0, 2.6 - room(p)) * 2 - (this.crossed(p) ? 2 : 0), 30);
      if (goal && fine(goal)) { this.goal = goal; this.begin('wade', 0); return; }
    }
    this.tries = 0;
    this.side = this.rnd() < 0.5 ? -1 : 1;
    this.leg = { up: -1, next: this.clock + 5, was: -1 };
    this.begin('sleep', 2 + this.index * 6 + this.rnd() * 5);
    this.woken = 0;
  }
  private tries = 0;
  private woken = 0;

  private sleep(bedtime: boolean): void {
    const t = this.clock, s = this.side, l = this.leg, [from, to] = N.changes;
    this.face = null;
    if (this.clock > l.next) {
      // A hind leg, and after a while the other one.
      l.up = l.up >= 0 ? -1 : (l.was = l.was < 0 ? 2 + Math.floor(this.rnd() * 2) : 5 - l.was);
      l.next = this.clock + (l.up < 0 ? 3 : from + this.rnd() * (to - from));
    }
    this.wantHead.set(s * 0.4, 2.36 + 0.012 * Math.sin(t * 0.8), 0.1);
    this.wantGaze.set(-s * 0.42, -0.62, 0.8);
    this.headSeconds = 3;
    if (bedtime) { this.woken = this.moodFor; return; }
    if (this.moodFor - this.woken > this.until) this.begin('stand', 5 + this.rnd() * 5);
  }

  private lookUp(p: { x: number; y: number; z: number }): void {
    const w = this.walker, k = this.size, dx = p.x - w.x, dz = p.z - w.z, c = Math.cos(w.yaw), s = Math.sin(w.yaw), lx = (dx * c - dz * s) / k, lz = (dx * s + dz * c) / k, side = clamp(Math.atan2(-lx, -lz), -1.7, 1.7);
    this.wantHead.set(-Math.sin(side) * 0.4, 3.12, -0.6 - Math.cos(side) * 0.4);
    this.wantGaze.set(lx - this.wantHead.x, (p.y - w.y) / k - 3.12, lz - this.wantHead.z).normalize();
    this.headSeconds = 1.7;
  }

  private sip(): void {
    const d = this.drink, w = this.walker, k = this.size, c = Math.cos(w.yaw), s = Math.sin(w.yaw), x = w.x + (d.x * c + d.z * s) * k, z = w.z + (d.z * c - d.x * s) * k, { range } = this;
    this.face = null;
    // Down and up again in a wide arc in front of the body.
    if (this.moodFor < (d.down ? 1.7 : 1)) {
      this.wantHead.set(d.x * 0.6, d.down ? 1.6 : 1.7, -2);
      this.wantGaze.set(0, d.down ? -0.7 : -0.9, -1);
      this.headSeconds = d.down ? 1.6 : 1.3;
      return;
    }
    if (d.down) {
      this.wantGaze.set(-d.x * 0.2, -1.55, -0.8);
      facing(this.spot.copy(this.wantGaze), 0, this.turn);
      const ground = Math.max(range.level(x, z), range.land.height(x, z)), arrived = this.moodFor > 3.8, dab = arrived ? 0.035 * Math.sin((this.moodFor - 3.8) * 3.4) : 0;
      this.wantHead.copy(BILL_TIP).applyQuaternion(this.turn).negate();
      this.wantHead.x += d.x; this.wantHead.y += (ground - w.y) / k - 0.02 + dab; this.wantHead.z += d.z;
      this.headSeconds = 1.8;
      if (this.moodFor > 3 && this.pose.bill(this.spot).y < ground + 0.06 && this.stuck === 0) { this.stuck = 1; this.onSip(this.spot.set(x, ground, z)); }
      if (this.moodFor > 6) { d.down = false; d.left--; this.moodFor = 0; this.stuck = 0; }
      return;
    }
    // Head up, and the water runs down.
    this.wantHead.set(d.x * 0.3, 3.12, -1.05);
    this.wantGaze.set(0, 0.32 * smooth(3.8, 2.6, this.moodFor), -1);
    this.headSeconds = 1.8;
    if (this.moodFor > 2.7 && this.moodFor < 2.8) this.swallow = 1;
    if (this.moodFor < 4.6) return;
    if (d.left > 0) { d.down = true; d.x += (this.rnd() - 0.5) * 0.2; this.moodFor = 0; }
    else this.begin('stand', 3 + this.rnd() * 7);
  }

  private preen(): void {
    const t = this.clock, s = this.side;
    this.face = null;
    this.wantHead.set(s * (0.44 + 0.03 * Math.sin(t * 2.6)), 2.42 + 0.03 * Math.sin(t * 1.9), 0.06 + 0.1 * Math.sin(t * 0.7));
    this.wantGaze.set(-s * 0.5, -0.8, 0.75 + 0.2 * Math.sin(t * 0.7));
    this.headSeconds = 2.2;
    if (this.moodFor > this.until) this.begin('stand', 3 + this.rnd() * 6);
  }

  private visit(dt: number, visitor: Visitor, others: readonly Strider[], away: number): number {
    if (visitor.calm < S.visitCalm * 0.6) { this.goal = null; this.begin('watch', 3); return 0; }
    const near = this.distanceFor(visitor), w = this.walker;
    this.lookAt(visitor, smooth(S.visitCalm, 1, visitor.calm) * smooth(5, 3, away));
    if (this.goal) { const speed = this.follow(dt, S.walkSpeed, true); if (away < near) this.goal = null; return speed; }
    const to = headingTo(w, visitor);
    if (Math.abs(wrapAngle(to - w.yaw)) > 0.35) this.face = to;
    this.replan -= dt;
    if (away > near + 1 && this.replan < 0) { this.replan = 4; this.goVisit(visitor, others); }
    return 0;
  }

  private distanceFor(visitor: Visitor): number { return S.visitDistance[0] + (S.visitDistance[1] - S.visitDistance[0]) * smooth(S.visitCalm, 1, visitor.calm) + this.index * 1.1; }

  /** Picks a place in front of the visitor's eyes. */
  private goVisit(visitor: Visitor, others: readonly Strider[]): boolean {
    const w = this.walker, near = this.distanceFor(visitor), here = Math.atan2(w.x - visitor.x, w.z - visitor.z), front = visitor.yaw + Math.PI, side = clamp(wrapAngle(here - front), -0.95, 0.95) * 0.8 + (this.index - 1) * 0.3;
    if (apart(w, visitor) < near + 0.6) { this.goal = null; return true; }
    for (let i = 0; i < 20; i++) {
      const a = front + side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.24, r = near + Math.floor(i / 7) * 0.8, p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
      if (!this.range.free(p.x, p.z) || others.some((o) => o !== this && apart(o, p) < 1.9) || this.crossed(p) || !this.range.clear(w, p)) continue;
      this.goal = p;
      return true;
    }
    // No straight way. Come a little closer and try again from there.
    const step = this.range.pick(this.rnd, w, 3, 9, (p) => -apart(p, visitor) - Math.max(0, near - apart(p, visitor)) * 3 - (this.crossed(p) ? 5 : 0));
    if (!step || apart(step, visitor) > apart(w, visitor) - 1) return false;
    this.goal = step;
    return true;
  }

  private greet(visitor: Visitor): void {
    const w = this.walker, k = this.size, to = headingTo(w, visitor), off = wrapAngle(to - w.yaw), away = Math.max(0.8, apart(w, visitor));
    this.face = Math.abs(off) > 0.5 && this.moodFor < 5 ? to : null;
    // The hand is held out in front of the chest.
    const c = Math.cos(w.yaw), s = Math.sin(w.yaw), hold = Math.max(0.35, away - 0.72), hx = w.x + ((visitor.x - w.x) / away) * hold - w.x, hz = w.z + ((visitor.z - w.z) / away) * hold - w.z;
    const lx = (hx * c - hz * s) / k, lz = (hx * s + hz * c) / k, ly = (visitor.y + visitor.eye - 0.42 - w.y) / k, side = clamp(off, -2.2, 2.2);
    // A little sideways, so that one eye rests on them.
    const aside = side + (this.index % 2 ? 0.6 : -0.6);
    this.wantGaze.set(-Math.sin(aside), -0.62, -Math.cos(aside));
    facing(this.spot.copy(this.wantGaze), 0, this.turn);
    this.wantHead.copy(BILL_TIP).applyQuaternion(this.turn).negate().add(this.spot.set(lx, ly + 0.02 * Math.sin(this.clock * 1.7), lz));
    this.headSeconds = 1.9;
  }

  private leave(visitor: Visitor): void {
    const w = this.walker, from = apart(w, visitor), goal = this.range.pick(this.rnd, w, 7, 17, (p) => Math.min(20, apart(p, visitor)) - from - Math.abs(wrapAngle(headingTo(w, p) - headingTo(visitor, w))) * 1.5 - Math.abs(wrapAngle(headingTo(w, p) - w.yaw)) * 1.6 - (this.crossed(p) ? 5 : 0), 26);
    if (this.mood !== 'leave' || !this.goal) this.goal = goal ?? this.goal;
    this.begin(this.goal ? 'leave' : 'watch', 3);
  }

  private others: readonly Strider[] = [];
  /** Heads for the goal. Stops short of anything it can't walk through, and lets others go first. */
  private follow(dt: number, speed: number, looking = false): number {
    const w = this.walker, g = this.goal;
    if (!g) return 0;
    const left = apart(g, w);
    if (left < 0.4 || this.moodFor > 60) { this.goal = null; return 0; }
    this.face = headingTo(w, g);
    const side = clamp(wrapAngle(this.face - w.yaw), -0.8, 0.8), nod = Math.sin(w.beat * Math.PI * 4);
    if (!looking) {
      this.wantHead.set(-Math.sin(side) * 0.5, 2.94 + 0.03 * nod, -1.16 - 0.07 * nod);
      this.wantGaze.set(-Math.sin(side), -0.16, -Math.cos(side));
      this.headSeconds = 0.9 + 1.2 * smooth(1.5, 0, this.moodFor);
    }
    // As fast as the way ahead allows. Where even a slow step would lead too close to something, it turns on the spot first.
    const pace = Math.max(0.2, Math.min(speed, left * 0.6)), most = [pace, pace * 0.6, 0.2].find((v) => w.foresees(v, this.face!, this.ways())) ?? 0;
    // Turning may have led it off the way it had looked at.
    if ((most < pace || !this.range.free(w.x, w.z)) && !this.range.clear(w, g)) { this.goal = null; return 0; }
    this.stuck = most ? Math.max(0, this.stuck - dt) : Math.abs(wrapAngle(this.face - w.yaw)) > 0.3 ? this.stuck : this.stuck + dt;
    if (this.stuck > (this.mood === 'leave' ? 0.8 : 3.5)) { this.goal = null; this.stuck = 0; return 0; } // another way, then
    return most;
  }

  /** Tells for one place after the other along a way whether it may go there. */
  private ways(): (at: Readonly<Motion>) => boolean {
    const { walker: w, range } = this;
    let out = range.free(w.x, w.z);
    const room = out ? 0 : Math.min(0.6, range.room(w.x, w.z) - 0.01);
    // Where the others are, and where they come to stand when they stop now.
    const all = this.others.filter((o) => o !== this).flatMap(({ walker: o }) => [o, { x: o.x - Math.sin(o.yaw) * o.halt, z: o.z - Math.cos(o.yaw) * o.halt }]).map((p) => ({ x: p.x, z: p.z, least: Math.min(BERTH, apart(p, w) - 0.02) }));
    return (at) => {
      // Somewhere too close to a trunk it may leave, but never toward the trunk.
      if (range.passes(at, at.yaw)) out = true;
      else if (out || range.room(at.x, at.z) < room) return false;
      return all.every((o) => apart(at, o) > o.least);
    };
  }

  /** Whether the straight way to a place leads past another one of them too closely. */
  private crossed(p: Spot): boolean {
    const w = this.walker, dx = p.x - w.x, dz = p.z - w.z, long = dx * dx + dz * dz;
    return this.others.some((o) => {
      if (o === this) return false;
      const t = clamp(((o.x - w.x) * dx + (o.z - w.z) * dz) / long);
      return t > 0 && Math.hypot(w.x + dx * t - o.x, w.z + dz * t - o.z) < BERTH;
    });
  }

  /** Turns to the player. `trust` 1 brings the head down to the height of their eyes. */
  private lookAt(v: Visitor, trust: number): void {
    const w = this.walker, k = this.size, dx = v.x - w.x, dz = v.z - w.z, c = Math.cos(w.yaw), s = Math.sin(w.yaw), lx = (dx * c - dz * s) / k, lz = (dx * s + dz * c) / k, ly = (v.y + v.eye - w.y) / k, away = Math.hypot(lx, lz);
    const side = clamp(Math.atan2(-lx, -lz), -1.9, 1.9), reach = clamp(away - 1.45 / k, 0.75, 1.5), out = 0.45 + (reach - 0.45) * trust + 0.25 * (1 - trust), height = (3.04 + (clamp(ly + 0.3, 1, 2.8) - 3.04) * trust) + 0.03 * Math.sin(this.clock * 1.1);
    this.wantHead.set(-Math.sin(side) * out, height, -0.45 - Math.cos(side) * out);
    this.wantGaze.set(lx - this.wantHead.x, ly - this.wantHead.y - 0.05, lz - this.wantHead.z).normalize();
    this.headSeconds = 1.6 + trust * 1.2;
  }

  // ------------------------------------------------------------ body language

  private move(dt: number): void {
    const s = this.stance, w = this.walker, t = this.clock, by = (tau: number) => soon(dt, tau);
    s.x = w.x; s.y = w.y; s.z = w.z; s.yaw = w.yaw; s.pitch = w.pitch; s.roll = w.roll; s.sway = w.sway;
    s.bend += (clamp(w.turning * 0.5, -0.25, 0.25) - s.bend) * by(0.5);
    s.tail += (clamp(-w.turning * 0.8, -0.4, 0.4) + 0.12 * Math.sin(t * 0.8) - s.tail) * by(0.5);
    // A low head stays in front of the chest, never below it.
    this.wantHead.z = Math.min(this.wantHead.z, lerp(-0.95, 0.2, smooth(1.9, 2.4, this.wantHead.y)));
    this.head.follow(this.wantHead, this.headSeconds, dt);
    this.gaze.follow(this.wantGaze, this.headSeconds * 0.75, dt);
    s.bow += (smooth(1.75, 0.7, this.wantHead.y) - s.bow) * by(0.75);

    const song = this.sing, singing = this.mood === 'call' || this.mood === 'greet' ? smooth(song.at - 0.2, song.at + 0.6, this.moodFor) * smooth(song.at + song.seconds + 0.5, song.at + song.seconds - 0.5, this.moodFor) : 0;
    this.voice = singing;
    this.open += ((this.mood === 'call' ? 1 : this.mood === 'greet' ? 0.75 : this.mood === 'watch' || (this.mood === 'visit' && !this.goal) ? 0.5 : 0.06 + 0.05 * Math.sin(t * 0.5)) - this.open) * by(0.6);
    s.crest = clamp(this.open + 0.025 * Math.sin(t * 5) * this.open);
    s.glow += (singing - s.glow) * by(0.3);
    this.swallow = Math.max(0, this.swallow - dt * 1.3);
    s.throat += (singing * (0.75 + 0.25 * Math.sin(t * 4.2)) + 0.5 * Math.sin(this.swallow * Math.PI) - s.throat) * by(0.16);
    this.air += dt * (1.3 + w.speed * 0.5 - 0.6 * this.drowsy);
    s.breath = Math.sin(this.air) * (1 + this.drowsy) + singing * 0.8;
    s.tilt += ((this.mood === 'watch' || this.mood === 'visit' ? 0.24 * Math.sin(t * 0.4 + this.index * 2) : 0) - s.tilt) * by(0.7);
    this.blink -= dt;
    if (this.blink < -0.26) this.blink = 2 + this.rnd() * 5;
    s.lids = Math.max(this.blink < 0 ? Math.sin((-this.blink / 0.26) * Math.PI) : 0, singing * 0.5, this.mood === 'preen' ? 0.45 : 0.04, this.drowsy);
    this.pose.bend(s);
  }

  /** Balls around the body, for a hand or a glance. */
  balls(add: (x: number, y: number, z: number, r: number) => void): void {
    const at = this.pose.at, k = this.size;
    for (const j of [0, 1]) add(at[j].x, at[j].y, at[j].z, 0.34 * k);
    for (const j of [3, 5, 7, 9]) add(at[j].x, at[j].y, at[j].z, 0.15 * k);
    add(at[10].x, at[10].y, at[10].z, 0.2 * k);
  }
}
