// One moss-backed grazer: what it is up to, where it looks, and how that moves its body.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Worn } from './childhood.ts';
import type { Land } from '../world/land.ts';
import type { Visitor } from './calm.ts';
import { facing, GrazerPose, type Stance } from './grazerPose.ts';
import { Headroom } from './headroom.ts';
import { NECK, ROOT, Swing, within } from './neck.ts';
import type { Paths, Spot } from './paths.ts';
import { Walker, wrapAngle, type Gait } from './walker.ts';

const G = CONFIG.wildlife.grazers, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const headingTo = (from: Spot, to: Spot) => Math.atan2(from.x - to.x, from.z - to.z);

/**
 * graze: head in the moss. wander: on the way to another patch. watch: looking at the player.
 * hum: calling to the other one. visit: coming to see someone who sits still. lean: head against a hand.
 * leave: moving off, unhurried.
 */
export type Mood = 'graze' | 'wander' | 'watch' | 'hum' | 'visit' | 'lean' | 'leave';
export { clamp, headingTo, smooth };

export class Grazer {
  readonly walker: Walker;
  readonly pose: GrazerPose;
  size: number;
  /** Flowers in the moss on its back. */
  readonly worn: Worn[] = [];
  /** The bold one comes first and closer. */
  readonly bold: boolean;
  mood: Mood = 'graze';
  /** 0 silent, 1 in full voice. */
  voice = 0;
  /** Called as a hum begins: how many seconds it will last, and whether it answers the other one. */
  onHum: (seconds: number, answer: boolean) => void = () => {};
  /** Called when the lips close on a tuft. */
  onBite: () => void = () => {};
  readonly stance: Stance;
  protected readonly land: Land;
  protected readonly paths: Paths;
  protected readonly rnd: () => number;
  protected readonly head: Swing;
  protected readonly gaze: Swing;
  protected readonly wantHead = new Vector3();
  protected readonly wantGaze = new Vector3(0, -0.1, -1);
  protected readonly headroom: Headroom;
  protected readonly turn = new Quaternion();
  protected readonly spot = new Vector3();
  protected path: Spot[] = [];
  protected face: number | null = null;
  protected clock = 0;
  protected moodFor = 0;
  protected until = 20;
  protected patch = { x: 0, z: -2.4, next: 0, chew: 0, bite: false };
  protected creep = 0;
  protected lookAgain = 6;
  protected humAt = 0;
  protected humFor = 0;
  protected headSeconds = 1.6;
  /** Turns the long way round, 1 to the left or -1 to the right. */
  private round = 0;
  protected blink = 3;
  protected open = 0;
  /** Slow bends of spine and tail. The steps add to them. */
  private arch = 0;
  private drag = 0;
  protected replan = 0;
  /** Seconds that it has been on its way. */
  private going = 0;
  /** Seconds that another one has stood in its way. */
  private held = 0;
  /** No way to the visitor was found. It looks for one again at this time, not in every frame. */
  private askAgain = 0;
  protected home: Spot = G.home;
  /** Grows while a hand rests on it. */
  protected fond = 0;

  constructor(land: Land, paths: Paths, at: Spot & { yaw: number }, size: number, bold: boolean, rnd: () => number, gait: Gait = G.gait, skull?: number) {
    this.land = land; this.paths = paths; this.size = size; this.bold = bold; this.rnd = rnd;
    this.walker = new Walker(land, at.x, at.z, at.yaw, size, gait, rnd());
    this.pose = new GrazerPose(size, gait.sink, skull);
    this.headroom = new Headroom(land, paths, size, this.pose.lip);
    this.head = new Swing(new Vector3(0, 2.3, -2.4), ROOT);
    this.gaze = new Swing(new Vector3(0, -0.1, -1));
    this.clock = rnd() * 100;
    this.until = 14 + rnd() * 20;
    const w = this.walker;
    this.stance = { x: w.x, y: w.y, z: w.z, yaw: w.yaw, pitch: 0, roll: 0, sway: 0, bend: 0, feet: w.feet, head: this.head.value.clone(), gaze: this.gaze.value, tilt: 0, jaw: 0, fans: 0, breath: 0, tail: 0, lids: 0, glow: 0 };
  }

  /** Another size for the whole animal, and for its head. Only for moments when nobody looks. */
  protected resize(size: number, skull: number): void {
    this.size = this.walker.size = this.headroom.size = size;
    this.pose.grow(size, skull);
    this.walker.place(this.x, this.z, this.walker.yaw);
  }

  get x(): number { return this.walker.x; }
  get z(): number { return this.walker.z; }
  get y(): number { return this.walker.y; }
  get humming(): boolean { return this.mood === 'hum'; }
  /** How deep the body has sunk to the ground, in body units. */
  protected low = 0;
  /** Whether it raises its fans to sing, and how loud it is by now. */
  protected get song(): { calls: boolean; loud: number } {
    const calls = this.mood === 'hum' || this.mood === 'lean';
    return { calls, loud: calls ? smooth(this.humAt - 0.3, this.humAt + 1.2, this.moodFor) * smooth(this.humAt + this.humFor + 0.4, this.humAt + this.humFor - 1.4, this.moodFor) : 0 };
  }

  /** On its way somewhere. Not when it finds at once that it is there already. */
  get bound(): boolean { return this.path.length > 0 && this.going > 0.15; }
  /** Metres between a place and the strip of ground that it is about to walk over, up to `far` body units ahead. */
  aside(p: Spot, far: number): number {
    const w = this.walker, c = Math.cos(w.yaw), s = Math.sin(w.yaw), x = p.x - w.x, z = p.z - w.z, on = clamp(-(x * s + z * c), 1.2 * this.size, far * this.size);
    return Math.hypot(x + s * on, z + c * on) - 0.62 * this.size;
  }
  /** Free to answer a call. */
  get atEase(): boolean { return this.mood === 'graze' || this.mood === 'wander' || this.mood === 'watch' || (this.mood === 'visit' && this.path.length === 0); }

  /** Calls out. The head rises first, then the voice. `song`: it sings the song of the forest, which has a voice of its own. */
  hum(answer: boolean, seconds = 5 + this.rnd() * 2, song = false): void {
    this.mood = 'hum';
    this.moodFor = 0;
    this.humAt = 1.1;
    this.humFor = seconds;
    this.path = [];
    if (!song) this.onHum(seconds, answer);
  }

  /** A hand reaches out. It leans in and hums for someone calm, and turns away from anyone else. */
  touched(visitor: Visitor, other: Grazer): boolean {
    if (this.mood === 'lean') return true;
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3 || this.mood === 'leave') {
      if (this.mood !== 'leave') this.leave(visitor, other);
      return false;
    }
    this.path = [];
    this.begin('lean', 0);
    this.humAt = 1.1;
    this.humFor = 4.4;
    this.onHum(this.humFor, false);
    return true;
  }

  /** `child`: someone small whom it takes care not to step on. */
  update(dt: number, visitor: Visitor, other: Grazer, home: Spot, child: Spot | null = null): void {
    this.home = home;
    this.clock += dt;
    this.moodFor += dt;
    this.lookAgain -= dt;
    const w = this.walker, away = Math.hypot(visitor.x - w.x, visitor.z - w.z), calmNeed = this.bold ? G.visitCalm : G.visitCalm + 0.12;

    // Someone in a hurry is reason enough to be elsewhere. Nobody runs.
    if (this.mood !== 'leave' && away < G.shyWithin * (0.45 + 0.55 * visitor.alarm) && visitor.alarm > 0.35) this.leave(visitor, other);
    else if (this.mood !== 'leave' && away < 2.6 && visitor.speed > 0.8 && visitor.calm < 0.4) this.leave(visitor, other);

    let speed = 0;
    switch (this.mood) {
      case 'graze': speed = this.graze(dt, other); break;
      case 'wander':
        speed = this.follow(G.walkSpeed, other);
        if (!this.path.length) this.begin('graze', 24 + this.rnd() * 26);
        break;
      case 'leave':
        speed = this.follow(G.leaveSpeed, other);
        if (!this.path.length) this.begin(away < 16 ? 'watch' : 'graze', away < 16 ? 4 : 20);
        break;
      case 'watch':
        this.lookAt(visitor, 1);
        this.lookAgain = G.lookEvery * (0.8 + this.rnd() * 0.5);
        if (this.moodFor > this.until) this.begin('graze', 14 + this.rnd() * 18);
        break;
      case 'hum': this.call(other); break;
      case 'lean':
        this.face = null;
        this.lookAt(visitor, 1);
        if (this.moodFor > this.humAt + this.humFor + 1.6) this.begin(visitor.calm > calmNeed ? 'visit' : 'watch', 5);
        break;
      case 'visit': speed = this.visit(dt, visitor, other, away); break;
    }
    this.fond += ((this.mood === 'lean' ? 1 : 0) - this.fond) * (1 - Math.exp(-dt / 0.9));
    if (this.atEase && this.mood !== 'visit') {
      const calls = visitor.calm > calmNeed && away < G.visitWithin && this.clock > this.askAgain;
      if (calls && this.goVisit(visitor, other)) this.begin('visit', 1e9);
      else if (this.mood !== 'watch' && this.lookAgain < 0 && away < G.lookWithin && visitor.speed > 0.4) this.begin('watch', 2.6 + this.rnd() * 2.2);
    }

    this.going = this.path.length ? this.going + dt : 0;
    // Wait for anyone standing in the way. If they stay there, this is far enough.
    if (speed > 0) {
      const nose = 2.1 * this.size, fx = w.x - Math.sin(w.yaw) * nose, fz = w.z - Math.cos(w.yaw) * nose, d = Math.hypot(other.x - fx, other.z - fz);
      let gives = child ? smooth(G.child.stop, G.child.slow, this.aside(child, 2.6)) : 1;
      if (d < 2.3 && this.bold !== (other.mood === 'visit')) gives *= smooth(1.4, 2.3, d);
      this.held = gives < 0.3 ? this.held + dt : 0;
      speed *= Math.hypot(visitor.x - fx, visitor.z - fz) < 1.7 ? 0 : gives;
      if (this.held > G.patience[0]) { this.held = 0; this.path = []; this.replan = G.patience[1]; speed = 0; }
    }
    // Turn first, then go on, where a wide curve would lead into a trunk.
    if (speed > 0 && this.face !== null && Math.abs(wrapAngle(this.face - w.yaw)) > 0.25) {
      const soon = Math.max(0.5, w.speed * 2);
      if (!this.paths.free(w.x - Math.sin(w.yaw) * soon, w.z - Math.cos(w.yaw) * soon)) speed = Math.min(speed, 0.05);
    }
    // The head has to be out of the way first. Then the body follows.
    const waits = this.headroom.bumps && this.head.value.distanceTo(this.headroom.head) > 0.2;
    let face = this.face ?? w.yaw;
    // A wall in front, and a long way to turn: round by the side where the head has room, and no second thoughts on the way.
    const { side } = this.headroom, off = wrapAngle(face - w.yaw);
    if (Math.abs(off) < 0.9 || off * this.round > 0) this.round = 0;
    else if (side && off * side < 0) this.round = side;
    if (this.round) face = w.yaw + this.round * 1.2;
    w.update(dt, waits ? 0 : speed, waits ? w.yaw : face);
    this.move(dt);
  }

  /** A tree has been planted somewhere. Gives up a way that leads through it. */
  reconsider(): void {
    let from: Spot = this.walker;
    for (const to of this.path) { if (!this.paths.clear(from, to)) { this.path = []; return; } from = to; }
  }

  protected begin(mood: Mood, seconds: number): void {
    this.mood = mood;
    this.moodFor = 0;
    this.until = seconds;
    this.patch.next = 0;
    this.creep = 0;
  }

  // ------------------------------------------------------------ moods

  protected graze(dt: number, other: Grazer): number {
    const p = this.patch, w = this.walker;
    if (this.clock > p.next) {
      p.next = this.clock + 3.2 + this.rnd() * 3.6;
      // A tuft that it can reach. Not one on top of a wall, or behind a boulder.
      let found = false;
      for (let i = 0; i < 6 && !found; i++) {
        p.x = (this.rnd() - 0.5) * 1.15;
        p.z = -2.42 - this.rnd() * 0.3;
        found = this.reaches(w.x, w.z, w.yaw, p.x, p.z);
      }
      p.bite = found;
      if (!found) this.face = this.openSide();
      else if (this.rnd() < 0.34) this.creep = 1.1 + this.rnd() * 1.5; // a step or two further on
      p.chew = !found || this.rnd() < 0.3 ? 3.4 : 0; // now and then the head comes up to chew
      if (p.chew) p.next = this.clock + p.chew;
    }
    if (p.chew) {
      this.wantHead.set(p.x * 0.3, 1.5, -2.35);
      this.wantGaze.set(p.x * 0.5, -0.22, -1);
      this.headSeconds = 1.9;
    } else {
      const reach = 0.02 * Math.sin(this.clock * 5.2);
      this.wantGaze.set(-p.x * 0.18, -1.6, -1);
      this.reachFor(p.x + reach, p.z);
      this.headSeconds = 1.7;
      if (p.bite && this.head.value.distanceTo(this.wantHead) < 0.12) { p.bite = false; this.onBite(); }
    }
    this.creep = Math.max(0, this.creep - dt);
    if (this.moodFor > this.until && !this.creep && this.goSomewhere(other)) this.begin('wander', 0);
    if (!this.creep) return 0;
    this.face = null;
    const on = 1.6 * this.size, step = 0.4 * this.size;
    return this.paths.free(w.x - Math.sin(w.yaw) * on, w.z - Math.cos(w.yaw) * on) && this.reaches(w.x - Math.sin(w.yaw) * step, w.z - Math.cos(w.yaw) * step, w.yaw) ? 0.3 : 0;
  }

  /** Whether it could graze there. x and z of the tuft in body units. */
  private reaches(x: number, z: number, yaw: number, tuftX = 0, tuftZ = -2.45): boolean {
    this.wantGaze.set(-tuftX * 0.18, -1.6, -1);
    const y = this.land.height(x, z), up = this.reachFor(tuftX, tuftZ, { x, y, z, yaw });
    if (Math.abs(up) > 0.7) return false;
    // Too near, or too far: the neck would have to fold or to stretch.
    this.spot.copy(this.wantHead);
    within(this.wantHead, this.wantGaze);
    return this.spot.distanceTo(this.wantHead) < 0.1 && this.headroom.fits({ x, z, yaw }, y, this.wantHead, this.wantGaze);
  }

  /** The nearest direction in which there is something to graze. */
  private openSide(): number | null {
    const w = this.walker;
    for (let i = 1; i <= 12; i++) {
      const yaw = w.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
      if (this.reaches(w.x, w.z, yaw)) return wrapAngle(yaw);
    }
    return null;
  }

  /** Lowers the lips to the ground in front of the body. x and z in body units, and so is the height that it returns: how far up that ground is. */
  protected reachFor(x: number, z: number, w: { x: number; y: number; z: number; yaw: number } = this.walker): number {
    const k = this.size, c = Math.cos(w.yaw), s = Math.sin(w.yaw);
    const gx = w.x + (x * c + z * s) * k, gz = w.z + (z * c - x * s) * k, ground = (this.land.height(gx, gz) - w.y) / k + 0.05;
    facing(this.spot.copy(this.wantGaze), 0, this.turn);
    this.wantHead.copy(this.pose.lip).applyQuaternion(this.turn).negate();
    this.wantHead.x += x; this.wantHead.y += ground; this.wantHead.z += z;
    return ground;
  }

  protected call(other: Grazer): void {
    const w = this.walker, side = clamp(wrapAngle(headingTo(w, other) - w.yaw), -1.1, 1.1);
    this.wantHead.set(-Math.sin(side) * 1.35, 2.72 + 0.05 * Math.sin(this.clock * 1.4), -1.15 - Math.cos(side) * 1.1);
    this.wantGaze.set(-Math.sin(side), 0.24, -Math.cos(side));
    this.headSeconds = 1.8;
    this.face = null;
    if (this.moodFor > this.humAt + this.humFor + 0.9) this.begin('graze', 12 + this.rnd() * 20);
  }

  protected visit(dt: number, visitor: Visitor, other: Grazer, away: number): number {
    if (visitor.calm < G.visitCalm * 0.6) { this.begin('watch', 3); this.path = []; return 0; }
    const near = this.distanceFor(visitor);
    if (this.path.length) {
      const speed = this.follow(G.walkSpeed, other);
      this.lookAt(visitor, smooth(14, 5, away) * 0.8);
      return away < near ? ((this.path = []), 0) : speed;
    }
    // Close enough. Turn to face the visitor, then stretch out the neck, slowly.
    const w = this.walker, to = headingTo(w, visitor);
    this.face = Math.abs(wrapAngle(to - w.yaw)) > 0.22 ? to : this.face;
    this.lookAt(visitor, 1);
    this.replan -= dt;
    if (away > near + 0.9 && this.replan < 0) { this.replan = 5; this.goVisit(visitor, other); }
    return 0;
  }

  /** How close this one dares to come. */
  protected distanceFor(visitor: Visitor): number {
    const trust = smooth(G.visitCalm, 1, visitor.calm);
    return (G.visitDistance[0] + (G.visitDistance[1] - G.visitDistance[0]) * trust) + (this.bold ? 0 : 1.7);
  }

  protected leave(visitor: Visitor, other: Grazer): void {
    const w = this.walker, out = Math.atan2(w.x - visitor.x, w.z - visitor.z);
    for (let i = 0; i < 14; i++) {
      const a = out + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.32, r = 11 + this.rnd() * 6, goal = this.paths.nearest({ x: w.x + Math.sin(a) * r, z: w.z + Math.cos(a) * r }, w, 4);
      if (!goal || Math.hypot(goal.x - visitor.x, goal.z - visitor.z) < Math.hypot(w.x - visitor.x, w.z - visitor.z) + 4 || Math.hypot(goal.x - other.x, goal.z - other.z) < 4) continue;
      const path = this.paths.route(w, goal, 32);
      if (!path) continue;
      this.path = path;
      this.begin('leave', 0);
      return;
    }
  }

  // ------------------------------------------------------------ going places

  protected goSomewhere(other: Grazer): boolean {
    const w = this.walker;
    let best: Spot | null = null, most = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = this.rnd() * Math.PI * 2, r = 7 + this.rnd() * 15, p = { x: w.x + Math.sin(a) * r, z: w.z + Math.cos(a) * r };
      if (!this.paths.free(p.x, p.z)) continue;
      const apart = Math.hypot(p.x - other.x, p.z - other.z), home = Math.hypot(p.x - this.home.x, p.z - this.home.z);
      const score = this.land.fertility(p.x, p.z) * 1.4 - Math.max(0, 5 - apart) * 0.8 - Math.max(0, apart - G.stayWithin) * 0.09 - Math.max(0, home - G.home.radius) * 0.16 - Math.abs(wrapAngle(headingTo(w, p) - w.yaw)) * 0.12 + this.rnd() * 0.4 - (this.reaches(p.x, p.z, headingTo(w, p)) ? 0 : 0.9);
      if (score > most) { most = score; best = p; }
    }
    if (!best) return false;
    this.path = this.paths.route(w, best, 46) ?? [];
    return this.path.length > 0;
  }

  /** Picks a place in front of the visitor's eyes, as near to the straight way there as it can. */
  protected goVisit(visitor: Visitor, other: Grazer): boolean {
    const w = this.walker, near = this.distanceFor(visitor), here = Math.atan2(w.x - visitor.x, w.z - visitor.z), front = visitor.yaw + Math.PI, side = clamp(wrapAngle(here - front), -0.75, 0.75);
    const far: Spot[] = [];
    for (let i = 0; i < 18; i++) {
      const a = front + side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3, r = near + Math.floor(i / 6) * 0.6, p = { x: visitor.x + Math.sin(a) * r, z: visitor.z + Math.cos(a) * r };
      if (!this.paths.free(p.x, p.z) || Math.hypot(p.x - other.x, p.z - other.z) < 3.4) continue;
      // Too far to walk, and this place is on the same open ground: no need to search again.
      if (far.some((q) => this.paths.clear(q, p))) continue;
      const path = this.paths.route(w, p, 60);
      if (!path) { far.push(p); continue; }
      this.path = path;
      return true;
    }
    this.askAgain = this.clock + G.askEvery;
    return false;
  }

  protected follow(speed: number, other: Grazer): number {
    const w = this.walker;
    while (this.path.length && Math.hypot(this.path[0].x - w.x, this.path[0].z - w.z) < (this.path.length > 1 ? 0.9 : 0.45)) this.path.shift();
    if (!this.path.length || this.moodFor > 75) { this.path = []; return 0; }
    const goal = this.path[0], left = Math.hypot(goal.x - w.x, goal.z - w.z);
    this.face = headingTo(w, goal);
    const side = clamp(wrapAngle(this.face - w.yaw), -0.7, 0.7);
    this.wantHead.set(-Math.sin(side) * 1.1, 2.02, -2.45);
    this.wantGaze.set(-Math.sin(side), -0.16, -Math.cos(side));
    this.headSeconds = 2;
    void other;
    return this.path.length > 1 ? speed : Math.max(0.16, Math.min(speed, left * 0.55));
  }

  /** Turns head and eyes to the player. At `share` 1 the neck follows too, and closes in as trust grows. */
  protected lookAt(v: Visitor, share: number): void {
    const w = this.walker, k = this.size, dx = v.x - w.x, dz = v.z - w.z, c = Math.cos(w.yaw), s = Math.sin(w.yaw), away = Math.hypot(dx, dz);
    const lx = (dx * c - dz * s) / k, lz = (dx * s + dz * c) / k, ly = (v.y + v.eye - w.y) / k, angle = Math.atan2(-lx, -lz);
    // Someone right behind it: it keeps looking over the same shoulder.
    const side = Math.abs(angle) > 2 ? -Math.sign(this.wantHead.x || -angle) * 1.5 : clamp(angle, -1.5, 1.5);
    const trust = Math.max(this.fond, v.calm > G.visitCalm ? smooth(0.7, 1, v.calm) * smooth(6, 3.6, away) : 0), sniff = trust * 0.045 * Math.sin(this.clock * 2.3) * smooth(0.2, 0.8, Math.sin(this.clock * 0.4));
    const reach = clamp(Math.hypot(lx, lz) - (G.nearestTouch + 0.75 - this.fond * CONFIG.touch.lean) / k, 1.5, 2.35 + trust * 0.4), hx = -Math.sin(side) * (reach - 0.7), hz = -0.7 - Math.cos(side) * (reach - 0.7);
    // Someone close by: it raises or lowers its head rather than folding its neck.
    const wanted = clamp(ly + 0.28 + (1 - trust) * 0.42, 0.8, 2.75) - ROOT.y, least = Math.sqrt(Math.max(0, (NECK * 0.78) ** 2 - hx * hx - (hz - ROOT.z) ** 2)), height = ROOT.y + (wanted < 0 ? Math.min(wanted, -least) : Math.max(wanted, least));
    if (share < 1) {
      this.wantGaze.lerp(this.spot.set(lx - this.wantHead.x, ly - this.wantHead.y, lz - this.wantHead.z).normalize(), share);
      return;
    }
    this.wantHead.set(hx, height + sniff, hz - sniff);
    this.wantGaze.set(lx - hx, ly - height, lz - hz).normalize();
    this.headSeconds = 1.5 + trust * 1.4;
  }

  // ------------------------------------------------------------ body language

  protected move(dt: number): void {
    const s = this.stance, w = this.walker, t = this.clock, ease = (tau: number) => 1 - Math.exp(-dt / tau);
    s.x = w.x; s.y = w.y + w.lift - this.low * this.size; s.z = w.z; s.yaw = w.yaw; s.pitch = w.pitch + w.rock; s.roll = w.roll + w.lean; s.sway = w.sway;
    this.arch += (clamp(w.turning * 0.5, -0.3, 0.3) - this.arch) * ease(0.5);
    this.drag += (clamp(-w.turning * 0.6, -0.4, 0.4) + 0.2 * Math.sin(t * 0.9) * smooth(-0.4, 0.8, Math.sin(t * 0.23)) - this.drag) * ease(0.4);
    s.bend = this.arch + w.twist; s.tail = this.drag + w.wag;
    within(this.wantHead, this.wantGaze);
    // Something is close to the head already: get it out of there sooner.
    const hurry = this.headroom.seek(dt, w, s.y - this.pose.dip(this.head.value.y), this.wantHead, this.wantGaze, this.head.value, this.gaze.value) ? 0.55 : 1;
    this.head.follow(this.headroom.head, this.headSeconds * hurry, dt);
    this.gaze.follow(this.headroom.gaze, this.headSeconds * 0.72 * hurry, dt);
    s.head.copy(this.head.value).setY(this.head.value.y + w.nod / this.size);

    const { calls, loud: singing } = this.song;
    this.voice = singing;
    const watching = this.mood === 'watch' || (this.mood === 'visit' && this.path.length === 0);
    this.open += ((calls ? smooth(0.2, 1.4, this.moodFor) * (0.85 + 0.15 * Math.sin(t * 2.1)) : watching ? 0.55 : this.mood === 'leave' ? 0.15 : 0.08 + 0.05 * Math.sin(t * 0.7)) - this.open) * ease(0.55);
    s.fans = clamp(this.open + 0.02 * Math.sin(t * 7) * this.open, 0, 1);
    s.glow += (Math.max(singing, watching ? 0.12 : 0.03) - s.glow) * ease(0.35);
    s.breath = Math.sin(t * (1.15 + w.speed * 0.5)) + singing * 0.8;
    s.tilt += ((watching ? 0.16 * Math.sin(t * 0.33 + (this.bold ? 0 : 2)) : 0) - s.tilt) * ease(0.8);
    const chewing = this.mood === 'graze' ? Math.max(0, Math.sin(t * 5.2)) * (this.patch.chew ? 0.13 : 0.2) : 0;
    s.jaw += (chewing + singing * (0.07 + 0.02 * Math.sin(t * 3)) - s.jaw) * ease(0.07);

    // Slow blinks. Eyes close halfway in song.
    this.blink -= dt;
    if (this.blink < -0.34) this.blink = 2.5 + this.rnd() * 5;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.34) * Math.PI) : 0;
    s.lids = Math.max(shut, singing * 0.62, watching ? 0 : 0.12);
    this.pose.bend(s, dt);
  }
}
