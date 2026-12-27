// Noddlings: six round, downy animals in a row on a bough of the great fan tree. By day they sleep and lean on each other. They answer a
// hum one after the other, and at night they sometimes sing a round by themselves. No browser code, so tools/test-treetop.ts can run them.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { crownRoost } from '../world/crownPlan.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Glide, soon, wrapAngle } from './easing.ts';
import { clamp, lerp } from './sculpt.ts';

const N = CONFIG.wildlife.noddlings, Y = new Vector3(0, 1, 0);
type Place = { x: number; y: number; z: number };
export type NoddlingSound = 'note' | 'purr' | 'peep';
interface Turn { at: number; step: number; loud: number }

export class Noddling {
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  readonly aloft = true;
  /** Leaning to its right, in radians. */
  lean = 0;
  readonly look = { yaw: 0, nod: 0 };
  lids = 1;
  fluff = 0;
  glow = 0;
  /** Taller above 0, flatter below. */
  stretch = 0;
  onSound: (what: NoddlingSound, step: number) => void = () => {};
  /** A hand is on it: the whole row wants to know. */
  onTouch: () => void = () => {};
  /** Its next notes. */
  readonly turns: Turn[] = [];
  /** Until when it stays awake. */
  awake = 0;
  private readonly tall = new Glide(0);
  private readonly rnd: () => number;
  /** How far it leans in its sleep. */
  private readonly rest: number;
  private clock: number;
  private blink = 2;
  private lookNext = 0;
  private wantYaw = 0;
  private wantNod = 0;
  private pleased = 0;
  private sings = 0;
  private purrs = 0;
  /** It is pushed a little by its neighbour. */
  private nudge = 0;

  constructor(at: Place & { yaw: number }, index: number, count: number, rnd: () => number) {
    this.rnd = rnd; this.x = at.x; this.y = at.y; this.z = at.z; this.yaw = at.yaw + (rnd() - 0.5) * 0.16;
    this.chance = (index * 0.61803 + 0.4) % 1; this.size = N.size * lerp(0.92, 1.1, rnd()); this.clock = rnd() * 30;
    // Both halves of the row lean towards its middle.
    const off = (index - (count - 1) / 2) / (count / 2);
    this.rest = -off * 0.2 - Math.sign(off) * 0.05;
    this.lean = this.rest;
    this.turn.setFromAxisAngle(Y, this.yaw);
  }

  get asleep(): boolean { return this.clock > this.awake && this.lids > 0.9; }

  /** Has to sing in so many seconds. */
  due(seconds: number, step: number, loud: number): void { this.turns.push({ at: this.clock + seconds, step, loud }); }

  wake(seconds: number): void { this.awake = Math.max(this.awake, this.clock + seconds); }
  push(strength: number): void { this.nudge += strength; }

  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.wake(4); this.pleased = Math.max(this.pleased, 0.4); this.onSound('peep', 0); return false; }
    if (this.purrs <= 0) { this.onSound('purr', 0); this.onTouch(); }
    this.purrs = 4.6;
    this.wake(6);
    return true;
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { ball(this.x, this.y + 0.46 * this.size, this.z, 0.46 * this.size); }

  /** `one`: it is the one that keeps an eye on the visitor. */
  update(dt: number, visitor: Visitor, night: number, one: boolean, wet: number): void {
    this.clock += dt;
    for (let i = this.turns.length - 1; i >= 0; i--) {
      const t = this.turns[i];
      if (this.clock < t.at) continue;
      this.turns.splice(i, 1);
      this.wake(lerp(N.awake[0], N.awake[1], this.rnd()));
      this.sings = 0.62;
      this.pleased = Math.max(this.pleased, t.loud);
      this.onSound('note', t.step);
    }
    this.sings -= dt; this.purrs -= dt;
    const up = this.clock < this.awake || night > 0.55, purrs = this.purrs > 0, dx = visitor.x - this.x, dy = visitor.y + visitor.eye - this.y - 0.65 * this.size, dz = visitor.z - this.z, d = Math.hypot(dx, dz);
    // Eyes: shut in sleep, half open for somebody who comes close.
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.8 + this.rnd() * 5;
    const shut = purrs ? 0.86 : up ? (this.blink < 0.18 ? 1 : night > 0.55 || this.clock < this.awake - 1.5 ? 0 : 0.35) : one ? 0.45 : 1;
    this.lids += (shut - this.lids) * soon(dt, purrs || !up ? 0.55 : 0.09);
    if ((up || one) && (d < 6 || this.clock < this.awake)) {
      this.wantYaw = clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -0.95, 0.95);
      this.wantNod = clamp(Math.atan2(dy, Math.max(0.4, d)), -0.35, 0.5);
    } else if (up) {
      if (this.clock > this.lookNext) { this.lookNext = this.clock + 1.5 + this.rnd() * 4; this.wantYaw = (this.rnd() - 0.5) * 1.7; this.wantNod = (this.rnd() - 0.45) * 0.5; }
    } else { this.wantYaw = -Math.sign(this.rest) * 0.18; this.wantNod = -0.3; }
    const k = soon(dt, up ? 0.2 : 0.9);
    this.look.yaw += (this.wantYaw - this.look.yaw) * k;
    this.look.nod += (this.wantNod + (this.sings > 0 ? 0.3 : 0) - this.look.nod) * k;
    this.nudge *= Math.exp(-dt / 0.5);
    const lean = (up ? this.rest * 0.35 : this.rest) + this.nudge + Math.sin(this.clock * 0.5 + this.chance * 9) * 0.025;
    this.lean += (lean - this.lean) * soon(dt, up ? 0.3 : 1.2);
    this.stretch = this.tall.follow(this.sings > 0 ? 0.11 : up ? 0.03 : -0.05, this.sings > 0 ? 0.16 : 0.6, dt);
    this.fluff += (Math.max(purrs ? 1 : 0, this.sings > 0 ? 0.75 : 0, up ? 0.1 : 0.3, wet * 0.8) - this.fluff) * soon(dt, 0.35);
    if (purrs) this.pleased = Math.max(this.pleased, 0.8);
    this.pleased = Math.max(0, this.pleased - dt / 3.4);
    this.glow += (this.pleased - this.glow) * soon(dt, 0.65);
  }
}

/** Steps of their round: up along the row, and down again. */
const TUNE = [0, 2, 4, 5, 7, 9];

export class Noddlings {
  readonly all: Noddling[];
  private readonly rnd = random(CONFIG.world.seed + 73);
  private clock = 0;
  private song: number;
  /** Which way round they have sung last. */
  private back = false;
  private until = 0;

  constructor(foot: Place) {
    this.all = crownRoost.map((s, i) => new Noddling({ x: foot.x + s.x, y: foot.y + s.y - 0.012, z: foot.z + s.z, yaw: s.yaw }, i, crownRoost.length, this.rnd));
    this.song = 12;
    this.all.forEach((n, i) => { n.onTouch = () => this.ripple(i); });
  }

  /** They sing one after the other. */
  round(loud: number, wait = 0.35): void {
    if (this.clock < this.until) return;
    const n = this.all.length;
    this.back = !this.back;
    this.all.forEach((_, i) => { const who = this.all[this.back ? n - 1 - i : i]; who.due(wait + i * N.every, TUNE[this.back ? n - 1 - i : i], loud); });
    // All together at the end.
    this.all.forEach((who, i) => who.due(wait + n * N.every + 0.3, [0, 4, 7, 2, 9, 5][i % 6], loud * 0.7));
    this.until = this.clock + wait + n * N.every + 1.6;
    this.song = this.clock + lerp(N.songs[0], N.songs[1], this.rnd());
  }

  /** A touch runs along the row. */
  private ripple(from: number): void { this.all.forEach((n, i) => { if (i !== from) { n.push((i < from ? -1 : 1) * 0.16 / Math.abs(i - from)); n.wake(2.5 + 0.4 * Math.abs(i - from)); } }); }

  hear(visitor: Visitor): boolean {
    const [a] = this.all;
    if (Math.hypot(a.x - visitor.x, a.y - visitor.y, a.z - visitor.z) > N.hears) return false;
    this.round(1);
    return true;
  }

  update(dt: number, visitor: Visitor, night: number, wet = 0): void {
    this.clock += dt;
    if (night > 0.75 && this.clock > this.song) this.round(0.55, 0);
    let one = -1, least = N.near;
    this.all.forEach((n, i) => { const d = Math.hypot(n.x - visitor.x, n.y - visitor.y - 1, n.z - visitor.z); if (d < least) { least = d; one = i; } });
    this.all.forEach((n, i) => n.update(dt, visitor, night, i === one, wet));
  }
}
