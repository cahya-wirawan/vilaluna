// One moss-backed grazer: what it is up to, where it looks, and how that moves its body.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { LIPS_AHEAD, type Berth } from './beds.ts';
import type { Worn } from './childhood.ts';
import { Glide } from './easing.ts';
import type { Land } from '../world/land.ts';
import type { Visitor } from './calm.ts';
import { facing, GrazerPose, type Stance } from './grazerPose.ts';
import { Headroom } from './headroom.ts';
import { NECK, ROOT, Swing, within } from './neck.ts';
import type { Paths, Spot } from './paths.ts';
import { Walker, wrapAngle, type Gait } from './walker.ts';

const G = CONFIG.wildlife.grazers, D = CONFIG.wildlife.daily, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const headingTo = (from: Spot, to: Spot) => Math.atan2(from.x - to.x, from.z - to.z);

/**
 * graze: head in the moss. wander: on the way to another patch. watch: looking at the player.
 * hum: calling to the other one. visit: coming to see someone who sits still. lean: head against a hand.
 * leave: moving off, unhurried. errand: on the way to where the hour wants it to be. sleep, shelter, drink: there. rise: getting up,
 * and stretching. shake: shaking itself dry. gaze: looking at something in the sky.
 */
export type Mood = 'graze' | 'wander' | 'watch' | 'hum' | 'visit' | 'lean' | 'leave' | 'errand' | 'sleep' | 'shelter' | 'drink' | 'rise' | 'shake' | 'gaze';
type Place = { x: number; y: number; z: number };
/** The body from above, for one of size 1: circles along the spine, behind and before its middle, and how wide they are. */
export const TRUNK = [-0.95, -0.35, 0.3, 0.95], FLANK = 0.62;
/** What to do in a place. */
export interface Errand { what: 'sleep' | 'shelter' | 'drink'; at: Berth }
export { clamp, headingTo, smooth };

export class Grazer {
  readonly walker: Walker;
  readonly pose: GrazerPose;
  size: number;
  /** Flowers in the moss on its back. */
  readonly worn: Worn[] = [];
  /** False for somebody who has not been born yet. */
  here = true;
  /** The bold one comes first and closer. */
  readonly bold: boolean;
  mood: Mood = 'graze';
  /** 0 silent, 1 in full voice. */
  voice = 0;
  /** Called as a hum begins: how many seconds it will last, and whether it answers the other one. */
  onHum: (seconds: number, answer: boolean) => void = () => {};
  /** Called when the lips close on a tuft. */
  onBite: () => void = () => {};
  /** Its lips touch the water, or drops fall from them. Strength 0..1. */
  onSip: (at: Vector3, strength: number) => void = () => {};
  /** It shakes itself dry. */
  onShake: () => void = () => {};
  /** While it shakes, water flies off its back at a place, that far above the ground. */
  onSpray: (at: Vector3, high: number) => void = () => {};
  /** Asleep, it breathes in, or out. */
  onBreath: (out: boolean) => void = () => {};
  /** Where the hour wants it to be. It goes there by itself as soon as it has nothing else to do. */
  errand: Errand | null = null;
  /** Whether it has arrived there. */
  there = false;
  /** It wants to drink before it goes to see anybody. */
  thirsty = false;
  /** 0 wide awake, 1 fast asleep. */
  drowsy = 0;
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
  protected round = 0;
  protected blink = 3;
  protected open = 0;
  /** Slow bends of spine and tail. The steps add to them. */
  private arch = 0;
  private drag = 0;
  protected replan = 0;
  /** Seconds that it has been on its way. */
  protected going = 0;
  /** Seconds that another one has stood in its way. */
  protected held = 0;
  /** Where somebody has been in its way, how often there, and until when it takes no notice of that. */
  private readonly stall = { x: 0, z: 0, times: 0, until: 0 };
  /** No way to the visitor was found. It looks for one again at this time, not in every frame. */
  private askAgain = 0;
  protected home: Spot = G.home;
  /** Grows while a hand rests on it. */
  protected fond = 0;
  /** No second try to get there before this time. */
  protected again = 0;
  protected readonly sunk = new Glide(0);
  /** Something that it looks at for so many seconds: a place, or somebody. */
  protected heeding: { at: Place | Visitor; left: number } | null = null;
  /** Straight out of the place where it has been, between the others, before it goes anywhere else. */
  protected out: Spot | null = null;
  /** Drinking: how often the head still goes down, whether it is down, and since when. */
  /** `tries`: how long the head has been on its way down to the water. */
  private gulps = { left: 0, down: false, since: 0, sips: 4, tries: 0 };
  /** While asleep: how the head lies, when it moves again, and an ear that twitches. */
  protected doze = { turn: 0, next: 0, ear: 0 };
  private breathing = 0;
  private bow = 0;
  private yawn = 0;
  protected shaking = 0;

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

  /** Another size for the whole animal, and for its head. `slowly`: so little at a time that its feet can stay where they are. Otherwise only for moments when nobody looks. */
  protected resize(size: number, skull: number, slim: number, slowly: boolean): void {
    this.size = this.walker.size = this.headroom.size = size;
    this.pose.grow(size, skull, slim);
    if (!slowly) this.walker.place(this.x, this.z, this.walker.yaw);
  }

  get x(): number { return this.walker.x; }
  get z(): number { return this.walker.z; }
  get y(): number { return this.walker.y; }
  get humming(): boolean { return this.mood === 'hum'; }
  /** How deep the body has sunk to the ground, in body units. */
  low = 0;
  /** It lies in its sleeping place, or is about to. */
  get bedded(): boolean { return this.there && this.errand?.what === 'sleep' && this.mood !== 'leave' && this.mood !== 'rise'; }
  /** What it is doing, if that is something to remember. */
  get habit(): 'asleep' | 'drinking' | 'sheltered' | 'shaking' | null {
    if (this.there && this.errand?.what === 'shelter') return 'sheltered'; // also while it hums
    switch (this.mood) {
      case 'drink': return 'drinking';
      case 'shake': return this.shaking ? 'shaking' : null;
      default: return this.bedded && this.low > 0.6 && this.drowsy > 0.6 ? 'asleep' : null;
    }
  }
  /** Whether it raises its fans to sing, and how loud it is by now. */
  protected get song(): { calls: boolean; loud: number } {
    const calls = this.mood === 'hum' || this.mood === 'lean';
    return { calls, loud: calls ? smooth(this.humAt - 0.3, this.humAt + 1.2, this.moodFor) * smooth(this.humAt + this.humFor + 0.4, this.humAt + this.humFor - 1.4, this.moodFor) : 0 };
  }

  /** On its way somewhere. Not when it finds at once that it is there already. */
  get bound(): boolean { return this.path.length > 0 && this.going > 0.15; }
  /** How much of its speed is left, 0..1, when somebody small stands in its way. */
  protected givesWay(children: readonly Grazer[]): number {
    return children.reduce((least, c) => { const more = FLANK * Math.max(0, c.size - G.young.grow.size); return c.length.reduce((l, p) => Math.min(l, smooth(G.child.stop, G.child.slow, this.aside(p, 2.6, 0.2) - more)), least); }, 1);
  }
  /** Metres between its body and that of another one, if it were `on` metres further ahead and turned to the left by `turn`. Below 0 they would overlap. */
  private gap(other: Grazer, on = 0, turn = 0): number {
    const { x, z, yaw } = this.walker, o = other.walker, s = Math.sin(yaw + turn) * this.size, c = Math.cos(yaw + turn) * this.size, bx = x - Math.sin(yaw) * on, bz = z - Math.cos(yaw) * on, t = Math.sin(o.yaw) * other.size, d = Math.cos(o.yaw) * other.size;
    let least = Infinity;
    for (const a of TRUNK) for (const b of TRUNK) least = Math.min(least, Math.hypot(bx + s * a - o.x - t * b, bz + c * a - o.z - d * b));
    return least - FLANK * (this.size + other.size);
  }
  /** How much of its speed is left, 0..1, when it would walk into another large one. Side by side they don't mind each other. */
  protected spares(other: Grazer): number {
    if (other.size <= G.young.grow.size || this.clock < this.stall.until || Math.hypot(this.x - other.x, this.z - other.z) > G.room.within) return 1;
    const least = Math.min(this.gap(other), G.room.least) - 0.005, { ahead } = G.room;
    for (let on = 0.15; on < ahead; on += 0.15) if (this.gap(other, on) < least) return smooth(0.1, ahead, on);
    return 1;
  }
  /** Whether it would push somebody aside with its shoulders or its hips when it turns towards that side. */
  private sweeps(others: readonly Grazer[], side: number, room: number): boolean {
    return others.some((o) => Math.hypot(this.x - o.x, this.z - o.z) < G.room.within && this.gap(o, 0, side * 0.12) < Math.min(this.gap(o), room) - 0.005);
  }
  /** The direction in which it can turn when it means to face that way: round by the other side if somebody stands beside it, or not at all until they have gone. `room`: how much there has to be between them, or how deep their moss may touch if it is below 0. */
  protected turns(face: number, others: readonly Grazer[], room = -G.room.brush): number {
    const w = this.walker, off = wrapAngle(face - w.yaw), side = Math.sign(off);
    if (Math.abs(off) < 0.05 || this.clock < this.stall.until || !this.sweeps(others, side, room)) return face;
    if (Math.abs(off) < 2 || Math.abs(w.turning) > 0.1 || this.sweeps(others, -side, room)) return w.yaw;
    this.round = -side;
    return w.yaw + this.round * 1.2;
  }
  /** It gives up a way because somebody stands there. If that goes on in one place, nobody would ever get anywhere. */
  protected giveUp(): void {
    const { stall, walker: w } = this;
    this.held = 0;
    this.path = [];
    if (Math.hypot(stall.x - w.x, stall.z - w.z) > 2) Object.assign(stall, { x: w.x, z: w.z, times: 0 });
    if (++stall.times > G.room.times) { stall.times = 0; stall.until = this.clock + G.patience[1] + G.room.squeezes; }
  }
  /** Its body from the shoulders to the hips, for others who want to pass. Somebody small is only its middle. */
  get length(): Spot[] {
    if (this.size <= G.young.grow.size) return [this.walker];
    const { x, z, yaw } = this.walker, s = Math.sin(yaw) * this.size, c = Math.cos(yaw) * this.size;
    return [-0.9, 0, 0.9].map((a) => ({ x: x + s * a, z: z + c * a }));
  }
  /** Metres between a place and the strip of ground that it is about to walk over, up to `far` body units ahead. `from`: where that begins, before its chest or already at its flank. */
  aside(p: Spot, far: number, from = 1.2): number {
    const w = this.walker, c = Math.cos(w.yaw), s = Math.sin(w.yaw), x = p.x - w.x, z = p.z - w.z, on = clamp(-(x * s + z * c), from * this.size, far * this.size);
    return Math.hypot(x + s * on, z + c * on) - FLANK * this.size;
  }
  /** Grazes, or has looked at a visitor for long enough. */
  get willing(): boolean { return !this.errand && (this.mood === 'graze' || (this.mood === 'visit' && !this.path.length && this.moodFor > D.drink.greets)); }
  /** Free to answer a call. */
  get atEase(): boolean { return this.vacant || this.mood === 'errand' || this.mood === 'sleep' || this.mood === 'shelter' || this.mood === 'drink' || this.mood === 'gaze'; }
  /** Has nothing to do that anybody else would mind. */
  private get vacant(): boolean { return this.mood === 'graze' || this.mood === 'wander' || this.mood === 'watch' || (this.mood === 'visit' && this.path.length === 0); }

  /** Calls out. The head rises first, then the voice. `song`: it sings the song of the forest, which has a voice of its own. */
  hum(answer: boolean, seconds = 5 + this.rnd() * 2, song = false): void {
    this.mood = 'hum';
    this.moodFor = 0;
    this.humAt = 1.1;
    this.humFor = seconds;
    this.path = [];
    this.again = Math.min(this.again, this.clock); // then on with what it was doing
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

  /** `children`: those smaller ones whom it takes care not to step on. */
  update(dt: number, visitor: Visitor, other: Grazer, home: Spot, children: readonly Grazer[] = []): void {
    this.home = home;
    this.clock += dt;
    this.moodFor += dt;
    this.lookAgain -= dt;
    if (this.heeding && (this.heeding.left -= dt) < 0) this.heeding = null;
    const w = this.walker, away = Math.hypot(visitor.x - w.x, visitor.z - w.z), calmNeed = this.bold ? G.visitCalm : G.visitCalm + 0.12;

    // Someone in a hurry is reason enough to be elsewhere. Nobody runs.
    // Whoever sleeps notices less.
    const wary = 1 - 0.45 * this.drowsy;
    if (this.mood !== 'leave' && away < G.shyWithin * wary * (0.45 + 0.55 * visitor.alarm) && visitor.alarm > 0.35) this.leave(visitor, other);
    else if (this.mood !== 'leave' && away < 2.6 * wary && visitor.speed > 0.8 && visitor.calm < 0.4) this.leave(visitor, other);
    else if (this.errand && !this.there && this.clock > this.again && (this.vacant || this.mood === 'gaze')) this.setOut(other);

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
      case 'errand': speed = this.goThere(other); break;
      case 'sleep': this.sleep(visitor, away); break;
      case 'shelter': this.shelter(visitor, away); break;
      case 'drink': this.drink(dt); break;
      case 'rise': this.rise(); break;
      case 'shake': this.shake(); break;
      case 'gaze':
        this.face = null;
        if (this.heeding) this.gazeAt(this.heeding.at); else this.begin('graze', 6 + this.rnd() * 14);
        break;
    }
    this.fond += ((this.mood === 'lean' ? 1 : 0) - this.fond) * (1 - Math.exp(-dt / 0.9));
    this.settle(dt);
    if (this.vacant && this.mood !== 'visit' && !this.errand) {
      const calls = !this.thirsty && visitor.calm > calmNeed && away < G.visitWithin && this.clock > this.askAgain;
      if (calls && this.goVisit(visitor, other)) this.begin('visit', 1e9);
      else if (this.mood !== 'watch' && this.lookAgain < 0 && away < G.lookWithin && visitor.speed > 0.4) this.begin('watch', 2.6 + this.rnd() * 2.2);
    }

    this.going = this.path.length ? this.going + dt : 0;
    // Wait for anyone standing in the way. If they stay there, this is far enough.
    if (speed > 0) {
      const nose = 2.1 * this.size, fx = w.x - Math.sin(w.yaw) * nose, fz = w.z - Math.cos(w.yaw) * nose, d = Math.hypot(other.x - fx, other.z - fz);
      let gives = Math.min(this.givesWay(children), this.spares(other), ...children.map((c) => this.spares(c)));
      // Both on their way to the same place: whoever is behind waits.
      const after = !this.bold && this.mood === 'errand' && other.mood === 'errand' && other.bound && (w.x - other.x) * Math.sin(other.walker.yaw) + (w.z - other.z) * Math.cos(other.walker.yaw) > 0.3;
      if (d < 2.3 && (after || this.bold !== (other.mood === 'visit'))) gives *= smooth(1.4, 2.3, d);
      this.held = gives < 0.3 ? this.held + dt : 0;
      speed *= Math.hypot(visitor.x - fx, visitor.z - fz) < 1.7 ? 0 : gives;
      if (this.held > G.patience[0]) { this.giveUp(); this.replan = G.patience[1]; speed = 0; }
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
    face = this.turns(face, [other, ...children]);
    // First up, then on.
    if (this.low > 0.05) { speed = 0; face = w.yaw; }
    w.update(dt, waits ? 0 : speed, waits ? w.yaw : face);
    this.move(dt);
  }

  /** A tree has been planted somewhere. Gives up a way that leads through it. */
  reconsider(): void {
    let from: Spot = this.walker;
    for (const to of this.path) { if (!this.paths.clear(from, to)) { this.path = []; return; } from = to; }
  }

  protected begin(mood: Mood, seconds: number): void {
    // Whatever has disturbed it: afterwards it goes on with what it was doing there.
    if (this.there && this.errand && (mood === 'graze' || mood === 'watch' || mood === 'visit' || mood === 'wander')) mood = this.errand.what;
    if (mood === 'drink' && this.gulps.down) this.gulps.since = 0; // the head has to come down again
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
    if (this.moodFor > this.until && !this.creep) { if (this.goSomewhere(other)) this.begin('wander', 0); else this.until = this.moodFor + 2; } // the other one is in its way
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
  protected reachFor(x: number, z: number, w: { x: number; y: number; z: number; yaw: number } = this.walker, water = -Infinity): number {
    const k = this.size, c = Math.cos(w.yaw), s = Math.sin(w.yaw);
    const gx = w.x + (x * c + z * s) * k, gz = w.z + (z * c - x * s) * k, ground = (Math.max(this.land.height(gx, gz), water) - w.y) / k + (water > -Infinity ? 0.005 : 0.05);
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
    this.there = false;
    this.again = this.clock + 16; // later, when nobody rushes about
    this.heeding = null;
    const w = this.walker, out = Math.atan2(w.x - visitor.x, w.z - visitor.z);
    for (let i = 0; i < 14; i++) {
      const a = out + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.32, r = 11 + this.rnd() * 6, goal = this.paths.nearest({ x: w.x + Math.sin(a) * r, z: w.z + Math.cos(a) * r }, w, 4);
      if (!goal || Math.hypot(goal.x - visitor.x, goal.z - visitor.z) < Math.hypot(w.x - visitor.x, w.z - visitor.z) + 4 || Math.hypot(goal.x - other.x, goal.z - other.z) < 4) continue;
      const path = this.wayTo(goal, 32, other, i > 6);
      if (!path) continue;
      this.path = path;
      this.begin('leave', 0);
      return;
    }
  }

  // ------------------------------------------------------------ what the hour asks for

  /** Sends it somewhere, or lets it go its own way again. */
  send(errand: Errand | null): void {
    const { errand: was, there } = this, stays = there && was !== null && errand !== null && Math.hypot(was.at.x - errand.at.x, was.at.z - errand.at.z) < 0.5;
    this.errand = errand;
    this.there = stays;
    this.again = 0;
    if (stays) return this.begin('graze', 0); // which is what the errand says
    if (there && was) {
      this.out = was.at.out;
      if (was.what === 'sleep') { this.path = []; return this.begin('rise', 0); }
      if (was.what === 'shelter' && !errand) { this.path = []; return this.begin('shake', 0); }
      return this.begin('graze', 3);
    }
    if (this.mood === 'errand') { this.path = []; this.begin('graze', 5); }
  }

  /** Is there at once. Only while nobody looks. */
  appear(errand: Errand): void {
    const { at, what } = errand, lies = what === 'sleep';
    this.errand = errand;
    this.path = [];
    this.heeding = this.out = null;
    this.walker.place(at.x, at.z, at.yaw, lies ? D.lie.forelegs : 0);
    this.sunk.set(lies ? D.lie.low : 0);
    this.low = this.sunk.value;
    this.drowsy = lies ? 1 : 0;
    this.arrive(what);
  }

  protected arrive(what: Errand['what']): void {
    const [least, most] = D.drink.times;
    this.there = true;
    Object.assign(this.gulps, { left: least + Math.floor(this.rnd() * (most - least + 1)), down: true, since: 0, sips: 4, tries: 0 });
    this.begin(what, 0);
  }

  /** Forgets about the hour, and stands up. Only while nobody looks. */
  free(): void {
    this.errand = this.heeding = this.out = null;
    this.there = false;
    this.sunk.set(0);
    this.low = this.drowsy = this.walker.forward = 0;
    if (this.mood === 'errand' || this.mood === 'sleep' || this.mood === 'shelter' || this.mood === 'drink' || this.mood === 'rise') { this.path = []; this.begin('graze', 8 + this.rnd() * 10); }
  }

  /** Something in the distance: it lifts its head, and looks there for a while. */
  heed(at: Place | Visitor, seconds: number): void {
    if (!(this.mood === 'graze' || this.mood === 'wander' || this.mood === 'shelter' || this.mood === 'sleep' || this.mood === 'gaze')) return;
    this.heeding = { at, left: seconds };
    if (this.mood !== 'graze' && this.mood !== 'wander') return;
    this.path = [];
    this.begin('gaze', 0);
  }

  protected setOut(other: Grazer): void {
    const { at } = this.errand!, w = this.walker, start = this.leaveBy(), s = Math.sin(at.yaw), c = Math.cos(at.yaw), x = w.x - at.x, z = w.z - at.z, behind = x * s + z * c;
    this.again = this.clock + 8;
    // Right behind its place already, or a longer way to there.
    const near = !start && behind > 0 && behind < 5 && Math.abs(x * c - z * s) < 0.6 && Math.abs(wrapAngle(at.yaw - w.yaw)) < 0.8;
    // Around something in the open they come from all sides: not over somebody who lies there already.
    const around = at.out ? undefined : (p: Spot) => other.length.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < G.passes), go = (avoid?: (p: Spot) => boolean) => this.paths.route(start ?? w, at.from, 170, avoid), path = near ? [] : (around && go(around)) || go();
    if (!path) return;
    this.path = [...(start ? [start] : []), ...path, { x: at.x, z: at.z }];
    this.begin('errand', 0);
  }

  /** Between the others it can't turn: it has to walk straight out first. */
  private leaveBy(): Spot | null {
    const { out, walker: w } = this;
    this.out = null;
    return out && Math.hypot(out.x - w.x, out.z - w.z) < 7 ? out : null;
  }

  private goThere(other: Grazer): number {
    const { at, what } = this.errand!, w = this.walker, s = Math.sin(at.yaw), c = Math.cos(at.yaw), dx = at.x - w.x, dz = at.z - w.z, left = -(dx * s + dz * c), off = Math.abs(dx * c - dz * s);
    if (this.path.length > 1 || !this.path.length || off > 0.9) {
      const speed = this.follow(what === 'shelter' ? D.hurry : D.walk, other);
      if (!this.path.length && Math.hypot(dx, dz) > 0.9) { this.again = this.clock + 5; this.begin('graze', 9); }
      if (this.path.length || Math.hypot(dx, dz) > 0.9) return speed;
    }
    // The last metres go straight on, along the line on which it will lie or stand.
    if (left > 0.05) {
      this.path = [{ x: at.x, z: at.z }];
      const on = Math.max(1, left * 0.5);
      this.face = Math.atan2(w.x - (at.x - s * on), w.z - (at.z - c * on));
      if (left < 1) this.face = w.yaw + wrapAngle(this.face - w.yaw) * left;
      this.wantHead.set(0, what === 'drink' ? 1.7 : 2.02, -2.45);
      this.wantGaze.set(0, -0.3, -1);
      this.headSeconds = 2;
      return Math.max(0.16, Math.min(D.walk, left * 0.55));
    }
    this.path = [];
    this.face = at.yaw;
    if (w.speed > 0.05 || Math.abs(wrapAngle(at.yaw - w.yaw)) > 0.09) return 0;
    this.arrive(what);
    return 0;
  }

  /** Lying down and getting up, and how fast asleep it is by now. */
  protected settle(dt: number): void {
    const L = D.lie, lies = this.bedded && (this.mood !== 'sleep' || this.moodFor > 1.4 || this.low > 0.1), stretch = this.mood === 'rise' && this.low < 0.3 ? this.bow : 0;
    this.low = this.sunk.follow(lies ? L.low : stretch * 0.9, lies ? L.down : L.up * (stretch ? 0.4 : 1), dt);
    if (this.low < 0.002 && !lies) this.low = 0;
    // The front goes down first, and comes up last.
    const share = clamp(this.low / L.low, 0, 1), kneels = L.kneel * 4 * share * (1 - share), bows = this.mood === 'rise' ? 0.2 * smooth(3.4, 4.6, this.moodFor) * smooth(7.2, 6, this.moodFor) : 0;
    this.bow += (Math.max(kneels, bows) - this.bow) * (1 - Math.exp(-dt / 0.25));
    this.walker.forward = lies ? L.forelegs * smooth(0.1, 0.5, share) : bows > 0.03 ? 0.4 : share > 0.4 ? L.forelegs : 0;
    this.yawn = this.mood === 'rise' ? smooth(6.4, 7.3, this.moodFor) * smooth(9, 8.2, this.moodFor) : 0;
    const rests = lies && share > 0.8 && this.mood === 'sleep';
    this.drowsy += ((rests ? (this.heeding ? 0.3 : 1) : this.mood === 'rise' ? 0.4 * smooth(3, 0, this.moodFor) : 0) - this.drowsy) * (1 - Math.exp(-dt / (rests && !this.heeding ? 2.4 : 0.6)));
    if (this.drowsy < 0.004) this.drowsy = 0;
    if (this.mood !== 'shake') this.shaking = 0;
  }

  private sleep(visitor: Visitor, away: number): void {
    const z = this.doze;
    this.face = null;
    // Somebody walks past close by.
    if (!this.heeding && away < D.wary.within && visitor.speed > D.wary.speed && this.clock > this.again) { this.again = this.clock + 11; this.heeding = { at: visitor, left: 3 + this.rnd() * 2 }; }
    if (this.heeding) return this.gazeAt(this.heeding.at);
    if (this.low < D.lie.low * 0.6) {
      this.wantHead.set(0, 1.75, -2.6);
      this.wantGaze.set(0, -0.35, -1);
      this.headSeconds = 2;
      return;
    }
    if (this.clock > z.next) {
      const [from, to] = D.sleep.stirs;
      z.next = this.clock + from + this.rnd() * (to - from);
      z.turn = this.inward * D.sleep.turn * (0.7 + 0.6 * this.rnd());
      z.ear = 1;
    }
    z.ear = Math.max(0, z.ear - 0.05);
    this.layHead(z.turn);
  }

  /** The side on which the young one lies: 1 to the left, -1 to the right. */
  protected get inward(): number { return this.bold ? -1 : 1; }

  /** Chin on the moss. `turn`: how far to the left, in radians. */
  protected layHead(turn: number): void {
    const w = this.walker, k = this.size, x = -Math.sin(turn) * 1.62, z = ROOT.z - Math.cos(turn) * 1.62, c = Math.cos(w.yaw), s = Math.sin(w.yaw), lift = 0.012 * Math.sin(this.breathing);
    const ground = (at: number) => (this.land.height(w.x + ((x - Math.sin(turn) * at) * c + (z - Math.cos(turn) * at) * s) * k, w.z + ((z - Math.cos(turn) * at) * c - (x - Math.sin(turn) * at) * s) * k) - w.y) / k;
    this.wantHead.set(x, Math.max(ground(0), ground(0.5)) + this.low + 0.27 * (this.pose.lip.length() / 0.75) + lift, z);
    this.wantGaze.set(-Math.sin(turn * 1.5), -0.1, -Math.cos(turn * 1.5));
    this.headSeconds = 3.2;
  }

  private shelter(visitor: Visitor, away: number): void {
    this.face = null;
    if (this.heeding) return this.gazeAt(this.heeding.at);
    if (away < 7 && visitor.speed > 0.4 && this.lookAgain < 0) { this.lookAgain = 14; this.heeding = { at: visitor, left: 4 }; }
    const t = this.clock * 0.21 + (this.bold ? 0 : 2.4), side = 0.5 * Math.sin(t) * smooth(0.1, 0.6, Math.abs(Math.sin(t)));
    this.wantHead.set(-Math.sin(side) * 1.2, 1.95 + 0.05 * Math.sin(this.clock * 0.7), -0.95 - Math.cos(side) * 1.4);
    this.wantGaze.set(-Math.sin(side), -0.24, -Math.cos(side));
    this.headSeconds = 2.4;
  }

  protected drink(dt: number): void {
    const g = this.gulps, { water = -Infinity } = this.errand!.at, w = this.walker, p = this.spot;
    this.face = null;
    if (g.down) {
      this.wantGaze.set(0, -1.5, -1);
      this.reachFor(0.02 * Math.sin(this.clock * 1.7), -LIPS_AHEAD, w, water);
      this.headSeconds = 2.1;
      if (!g.since && this.pose.lips(p).y > water + 0.05) {
        // Something is in the way. It won't stand there bent for ever, but goes to graze.
        g.tries += dt;
        if (g.tries > 14) Object.assign(g, { down: false, left: 0, tries: 0 });
        return;
      }
      g.tries = 0;
      const n = Math.floor(g.since / 1.35);
      g.since += dt;
      if (Math.floor(g.since / 1.35) !== n || g.since === dt) this.onSip(this.pose.lips(p).setY(water), 0.16);
      if (g.since < g.sips) return;
      Object.assign(g, { down: false, since: 0, sips: D.drink.sips[0] + this.rnd() * (D.drink.sips[1] - D.drink.sips[0]) });
      g.left--;
      return;
    }
    // Head up. The water runs from its lips, and it looks about.
    const before = g.since;
    g.since += dt;
    for (const at of [0.9, 1.7, 2.8]) if (before < at && g.since >= at) this.onSip(this.pose.lips(p).setY(water), 0.07);
    const side = 0.5 * Math.sin(this.clock * 0.5);
    this.wantHead.set(-Math.sin(side) * 0.9, 1.9, -2.5);
    this.wantGaze.set(-Math.sin(side), -0.1, -Math.cos(side));
    this.headSeconds = 1.9;
    if (g.since < 3.6) return;
    if (g.left > 0) { g.down = true; g.since = 0; return; }
    this.errand = null;
    this.there = false;
    this.begin('graze', 4 + this.rnd() * 5);
  }

  /** Up on its feet, then a long stretch and a yawn. */
  private rise(): void {
    const t = this.moodFor, bow = smooth(3.4, 4.6, t) * smooth(7.2, 6, t);
    this.face = null;
    this.wantHead.set(0, 2.05 - 0.45 * bow + 0.35 * this.yawn, -2.5);
    this.wantGaze.set(0, -0.2 + 0.6 * this.yawn, -1);
    this.headSeconds = 1.8;
    if (t < 9.4 || this.low > 0.03) return;
    this.walkOut();
  }

  protected shake(): void {
    const S = D.shake, t = this.moodFor - 0.5;
    this.face = null;
    this.wantHead.set(0, 1.85, -2.5);
    this.wantGaze.set(0, -0.35, -1);
    this.headSeconds = 1.2;
    const was = this.shaking;
    this.shaking = t > 0 ? Math.sin(t * S.pace * Math.PI * 2) * smooth(0, 0.3, t) * smooth(S.seconds, S.seconds * 0.55, t) : 0;
    if (!was && this.shaking) this.onShake();
    // At every turn of the shake some drops fly off, first at the shoulders and at last over the tail.
    if (this.shaking && Math.sign(was) !== Math.sign(this.shaking)) {
      const along = clamp(t / S.seconds, 0, 1) * 1.3 - 0.15, side = 0.34 * Math.sign(this.shaking) * this.size, p = this.spot.lerpVectors(this.pose.at[1], this.pose.at[0], along), { yaw, y } = this.walker;
      this.onSpray(p.set(p.x + side * Math.cos(yaw), p.y + 0.42 * this.size, p.z - side * Math.sin(yaw)), p.y - y);
    }
    if (t > S.seconds + 0.6) this.walkOut();
  }

  /** Out from among the others, before it does anything else. */
  protected walkOut(): void {
    const out = this.leaveBy();
    this.path = out && this.paths.clear(this.walker, out) ? [out] : [];
    this.begin(this.path.length ? 'wander' : 'graze', 3 + this.rnd() * 4);
  }

  /** Turns head and eyes to something far off, or to somebody. */
  protected gazeAt(p: Place | Visitor): void {
    const w = this.walker, k = this.size, dx = p.x - w.x, dz = p.z - w.z, c = Math.cos(w.yaw), s = Math.sin(w.yaw), lx = (dx * c - dz * s) / k, lz = (dx * s + dz * c) / k, ly = (p.y + ('eye' in p ? p.eye : 0) - w.y) / k + this.low;
    const angle = Math.atan2(-lx, -lz), side = Math.abs(angle) > 2.2 ? Math.sign(this.wantHead.x ? -this.wantHead.x : angle) * 1.4 : clamp(angle, -1.4, 1.4);
    this.wantHead.set(-Math.sin(side) * 1.3, 2.5, ROOT.z - Math.cos(side) * 1.35);
    this.wantGaze.set(lx - this.wantHead.x, ly - 2.5, lz - this.wantHead.z).normalize();
    this.headSeconds = this.drowsy > 0.3 ? 2.2 : 1.5;
  }

  // ------------------------------------------------------------ going places

  protected goSomewhere(other: Grazer): boolean {
    const w = this.walker, found: { p: Spot; score: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const a = this.rnd() * Math.PI * 2, r = 7 + this.rnd() * 15, p = { x: w.x + Math.sin(a) * r, z: w.z + Math.cos(a) * r };
      if (!this.paths.free(p.x, p.z)) continue;
      const apart = Math.hypot(p.x - other.x, p.z - other.z), home = Math.hypot(p.x - this.home.x, p.z - this.home.z);
      const score = this.land.fertility(p.x, p.z) * 1.4 - Math.max(0, 5 - apart) * 0.8 - Math.max(0, apart - G.stayWithin) * 0.09 - Math.max(0, home - G.home.radius) * 0.16 - Math.abs(wrapAngle(headingTo(w, p) - w.yaw)) * 0.12 + this.rnd() * 0.4 - (this.reaches(p.x, p.z, headingTo(w, p)) ? 0 : 0.9);
      found.push({ p, score });
    }
    // The best place that it can get to without walking into the other one.
    for (const { p } of found.sort((a, b) => b.score - a.score).slice(0, 3)) {
      const path = this.wayTo(p, 46, other, false);
      if (path?.length) { this.path = path; return true; }
    }
    return false;
  }

  /** A way around the other one, if that is no great detour. `anyhow`: otherwise the straight one, and they see to it when they meet. */
  private wayTo(goal: Spot, limit: number, other: Grazer, anyhow = true): Spot[] | null {
    const straight = this.paths.route(this.walker, goal, limit);
    if (!straight) return null;
    const { x, z, yaw } = other.walker, s = Math.sin(yaw), c = Math.cos(yaw), half = 0.95 * other.size;
    const from = (p: Spot) => { const along = clamp((p.x - x) * s + (p.z - z) * c, -half, half); return Math.hypot(p.x - x - s * along, p.z - z - c * along); }, room = Math.min(G.passes, from(this.walker) - 0.5);
    const long = straight.reduce((sum, p, i) => sum + Math.hypot(p.x - (i ? straight[i - 1] : this.walker).x, p.z - (i ? straight[i - 1] : this.walker).z), 0);
    return this.paths.route(this.walker, goal, long * 1.4 + 3, (p) => from(p) < room) ?? (anyhow ? straight : null);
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
      const path = this.wayTo(p, 60, other);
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
    const lx = (dx * c - dz * s) / k, lz = (dx * s + dz * c) / k, ly = (v.y + v.eye - w.y) / k + this.low, angle = Math.atan2(-lx, -lz);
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
    s.x = w.x; s.y = w.y + w.lift - this.low * this.size; s.z = w.z; s.yaw = w.yaw; s.pitch = w.pitch + w.rock - this.bow; s.roll = w.roll + w.lean + this.shaking * D.shake.roll; s.sway = w.sway;
    this.arch += (clamp(w.turning * 0.5, -0.3, 0.3) - this.arch) * ease(0.5);
    this.drag += (clamp(-w.turning * 0.6, -0.4, 0.4) + 0.2 * Math.sin(t * 0.9) * smooth(-0.4, 0.8, Math.sin(t * 0.23)) - this.drag) * ease(0.4);
    // Whoever lies puts the tail around itself, on the side where nobody else is.
    s.rest = smooth(0.25, 0.6, this.low);
    s.bend = this.arch + w.twist; s.tail = (this.drag + w.wag) * (1 - 0.8 * s.rest) - this.inward * 0.5 * s.rest;
    within(this.wantHead, this.wantGaze);
    // Something is close to the head already: get it out of there sooner.
    const hurry = this.headroom.seek(dt, w, s.y - this.pose.dip(this.head.value.y), this.wantHead, this.wantGaze, this.head.value, this.gaze.value) ? 0.55 : 1;
    this.head.follow(this.headroom.head, this.headSeconds * hurry, dt);
    this.gaze.follow(this.headroom.gaze, this.headSeconds * 0.72 * hurry, dt);
    s.head.copy(this.head.value).setY(this.head.value.y + w.nod / this.size);

    const { calls, loud: singing } = this.song;
    this.voice = singing;
    const watching = this.mood === 'watch' || this.mood === 'gaze' || (this.mood === 'visit' && this.path.length === 0) || (this.heeding !== null && this.drowsy < 0.5);
    this.open += ((calls ? smooth(0.2, 1.4, this.moodFor) * (0.85 + 0.15 * Math.sin(t * 2.1)) : watching ? 0.55 : this.mood === 'leave' ? 0.15 : this.drowsy > 0.5 ? 0.4 * this.doze.ear : 0.08 + 0.05 * Math.sin(t * 0.7)) - this.open) * ease(0.55);
    s.fans = clamp(this.open + 0.02 * Math.sin(t * 7) * this.open, 0, 1);
    s.glow += (Math.max(singing, watching ? 0.12 : 0.03) - s.glow) * ease(0.35);
    const before = Math.sin(this.breathing), slow = this.drowsy;
    this.breathing += dt * ((1.15 + w.speed * 0.5) * (1 - slow) + D.sleep.breath * Math.PI * 2 * slow);
    s.breath = Math.sin(this.breathing) * (1 + 0.9 * slow) + singing * 0.8;
    if (slow > 0.9 && before * Math.sin(this.breathing) < 0) this.onBreath(before > 0);
    s.tilt += ((watching ? 0.16 * Math.sin(t * 0.33 + (this.bold ? 0 : 2)) : 0) - s.tilt) * ease(0.8);
    if (this.shaking) s.tilt = -this.shaking * 0.2;
    const chewing = this.mood === 'drink' && this.gulps.down && this.gulps.since > 0 ? 0.1 * Math.max(0, Math.sin(t * 3.4)) : this.mood === 'graze' ? Math.max(0, Math.sin(t * 5.2)) * (this.patch.chew ? 0.13 : 0.2) : 0;
    s.jaw += (chewing + this.yawn * 0.5 + singing * (0.07 + 0.02 * Math.sin(t * 3)) - s.jaw) * ease(0.07 + 0.2 * this.yawn);

    // Slow blinks. Eyes close halfway in song.
    this.blink -= dt;
    if (this.blink < -0.34) this.blink = 2.5 + this.rnd() * 5;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.34) * Math.PI) : 0;
    s.lids = Math.max(shut, singing * 0.62, watching ? 0 : 0.12, this.drowsy, this.yawn * 0.9);
    this.pose.bend(s, dt);
  }
}
