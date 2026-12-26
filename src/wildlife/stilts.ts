// Four long thin legs that wade: a foot stays exactly where it was set down until its turn to step comes.
import { CONFIG } from '../config.ts';
import type { Foot } from './grazerPose.ts';
import { apart, soon, wrapAngle } from './easing.ts';
import type { Range } from './range.ts';
import { clamp, smooth } from './sculpt.ts';
import { LEGS } from './striderBody.ts';

/** Hind left, fore left, hind right, fore right. */
const ORDER = [0.25, 0.75, 0, 0.5], SWING = 0.3;
/** Braking is quicker than getting going. */
const BRAKE = 1.3;
/** How long it would go on before it starts to stop, and the time between two places it checks on the way, in seconds. */
const AHEAD = 0.45, BEAT = 0.15;
interface Step { from: Foot; t: number; seconds: number }
export interface Motion { x: number; z: number; yaw: number; speed: number; turning: number }
export interface Gait { turnRate: number; /** Length of a full stride: standing, and more for each m/s. */ stride: readonly number[]; /** Change of speed in m/s per second. */ change: number }

export class Stilts {
  x: number; z: number; yaw: number;
  y = 0; pitch = 0; roll = 0; sway = 0;
  speed = 0;
  turning = 0;
  /** `tip` runs from 0 on the ground to 1 with the toes folded. */
  readonly feet: Foot[];
  /** A foot comes down, or leaves the ground. */
  onStep: (foot: Foot, lifted: boolean) => void = () => {};
  private readonly steps: (Step | null)[] = [null, null, null, null];
  private readonly cycles = [-1, -1, -1, -1];
  private readonly range: Range;
  private readonly size: number;
  private readonly gait: Gait;
  private readonly aim: Foot = { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 };
  private readonly soon: Motion = { x: 0, z: 0, yaw: 0, speed: 0, turning: 0 };
  private phase: number;
  /** The foot that is to be drawn up below the body, the one that is, and how far. -1 is none of them. */
  tucks = -1;
  private tucked = -1;
  private up = 0;

  constructor(range: Range, x: number, z: number, yaw: number, size: number, gait: Gait, phase: number) {
    this.range = range; this.x = x; this.z = z; this.yaw = yaw; this.size = size; this.gait = gait; this.phase = phase;
    this.feet = LEGS.map((_, i) => this.plant(i, x, z, yaw, { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 }));
    this.settle(1);
  }

  /** Runs on by 1 with every full stride. */
  get beat(): number { return this.phase; }
  get walking(): boolean { return this.steps.some((s) => s !== null); }
  /** True while foot `i` carries weight. */
  stands(i: number): boolean { return this.steps[i] === null && i !== this.tucked; }
  /** It stands on all its feet, or is walking. */
  get ready(): boolean { return this.tucked < 0; }
  /** How far that leg is up, 0 to 1. */
  get tuckedUp(): number { return this.up; }

  private plant(i: number, x: number, z: number, yaw: number, out: Foot): Foot {
    const [fx, , fz] = LEGS[i].foot, c = Math.cos(yaw), s = Math.sin(yaw), k = this.size, L = this.range.land, e = 0.16 * k;
    out.x = x + (fx * c + fz * s) * k; out.z = z + (fz * c - fx * s) * k; out.yaw = yaw; out.tip = 0;
    out.y = L.height(out.x, out.z);
    const lean = (dx: number, dz: number) => clamp((L.height(out.x + dx * e, out.z + dz * e) - L.height(out.x - dx * e, out.z - dz * e)) / (2 * e), -0.6, 0.6);
    out.ahead = lean(-s, -c); out.aside = lean(c, -s);
    return out;
  }

  /** The body turns and moves on. Walking and looking ahead share this, so that they always agree. */
  private go(m: Motion, dt: number, speed: number, yaw: number): void {
    const { gait: g } = this, off = wrapAngle(yaw - m.yaw), want = clamp(off * 0.9, -g.turnRate, g.turnRate);
    m.turning += (want - m.turning) * soon(dt, 0.6);
    if (Math.abs(off) < 0.015 && Math.abs(m.turning) < 0.02) m.turning = 0;
    const goal = speed * Math.max(0.1, Math.cos(Math.min(1.45, Math.abs(off)))) * (1 - Math.min(0.4, Math.abs(this.pitch))), change = g.change * dt;
    m.speed += clamp(goal - m.speed, -change * BRAKE, change);
    m.yaw = wrapAngle(m.yaw + m.turning * dt);
    m.x -= Math.sin(m.yaw) * m.speed * dt;
    m.z -= Math.cos(m.yaw) * m.speed * dt;
  }

  /** Whether it can go on like this for a moment and then come to a stop, with every place along its curve being `open`. */
  foresees(speed: number, yaw: number, open: (m: Readonly<Motion>) => boolean): boolean {
    const m = this.soon;
    m.x = this.x; m.z = this.z; m.yaw = this.yaw; m.speed = this.speed; m.turning = this.turning;
    for (let t = 0; t < AHEAD || m.speed > 0.05; t += BEAT) {
      this.go(m, BEAT, t < AHEAD ? speed : 0, yaw);
      if (!open(m)) return false;
    }
    return true;
  }

  /** How far it still gets when it stops now, in metres. */
  get halt(): number { return this.speed * this.speed / (2 * BRAKE * this.gait.change); }

  update(dt: number, speed: number, yaw: number): void {
    const { gait: g } = this;
    this.go(this, dt, speed, yaw);

    const stride = (g.stride[0] + g.stride[1] * this.speed) * this.size, rate = Math.max(this.speed / stride + Math.abs(this.turning) * 0.45, Math.abs(this.turning) * 0.95);
    if (rate > 0.03) this.phase += rate * dt;
    for (let i = 0; i < 4; i++) {
      const at = this.phase + ORDER[i], cycle = Math.floor(at);
      if (!this.steps[i] && i !== this.tucked && rate > 0.03 && this.cycles[i] !== cycle && at - cycle < SWING) {
        this.cycles[i] = cycle;
        this.lift(i, clamp(SWING / rate, 0.6, 1.5));
      }
      if (this.steps[i]) this.swing(i, this.steps[i]!, rate, stride, dt);
    }
    if (rate <= 0.03 && !this.walking) this.tidy();
    this.tuck(dt);
    this.settle(dt);
  }

  /** Draws one leg up and keeps it there, or sets it down again on the same spot. */
  private tuck(dt: number): void {
    if (this.tucked < 0) {
      if (this.tucks < 0 || this.walking || this.speed > 0.01) return;
      this.tucked = this.tucks;
      this.onStep(this.feet[this.tucked], true);
    }
    const foot = this.feet[this.tucked], ground = this.range.land.height(foot.x, foot.z);
    this.up = clamp(this.up + (this.tucks === this.tucked ? dt / 2.2 : -dt / 1.1));
    foot.y = ground + smooth(0, 1, this.up) * CONFIG.wildlife.daily.striders.high * this.size;
    foot.tip = smooth(0, 0.5, this.up);
    if (this.up > 0) return;
    foot.y = ground;
    foot.tip = 0;
    this.tucked = -1;
    this.onStep(foot, false);
  }

  private lift(i: number, seconds: number): void {
    this.steps[i] = { from: { ...this.feet[i] }, t: 0, seconds };
    this.onStep(this.feet[i], true);
  }

  private swing(i: number, s: Step, rate: number, stride: number, dt: number): void {
    s.t = Math.min(1, s.t + dt / s.seconds);
    const foot = this.feet[i], L = this.range.land, lead = (1 - s.t) * s.seconds + (0.5 * (1 - SWING)) / Math.max(0.12, rate), way = Math.min(this.speed * lead, stride * 0.4) * Math.min(1, this.speed / 0.1), yaw = this.yaw + clamp(this.turning * lead, -0.35, 0.35);
    this.plant(i, this.x - Math.sin(yaw) * way, this.z - Math.cos(yaw) * way, yaw, this.aim);
    // Up and out of the water first, then forward, and down again on tiptoe.
    const t = smooth(0.12, 0.94, s.t), up = Math.sin(Math.PI * smooth(0, 1, s.t) ** 0.85), wet = Math.min(0.55, this.range.depth(foot.x, foot.z)), high = (0.2 + 0.75 * wet + 0.35 * Math.max(0, this.aim.y - s.from.y)) * this.size;
    for (const k of ['x', 'z', 'ahead', 'aside'] as const) foot[k] = s.from[k] + (this.aim[k] - s.from[k]) * t;
    foot.yaw = s.from.yaw + wrapAngle(this.aim.yaw - s.from.yaw) * t;
    foot.y = Math.max(s.from.y + (this.aim.y - s.from.y) * t, L.height(foot.x, foot.z)) + up * high;
    foot.tip = smooth(0, 0.3, s.t) * smooth(1, 0.72, s.t);
    if (s.t < 1) return;
    foot.y = L.height(foot.x, foot.z);
    foot.tip = 0;
    this.steps[i] = null;
    this.onStep(foot, false);
  }

  /** Standing still: a foot left far from its hip takes one quiet step, one foot at a time. */
  private tidy(): void {
    let worst = 0.2 * this.size, which = -1;
    for (let i = 0; i < 4; i++) {
      if (i === this.tucked) continue;
      this.plant(i, this.x, this.z, this.yaw, this.aim);
      const d = apart(this.aim, this.feet[i]) + Math.abs(wrapAngle(this.aim.yaw - this.feet[i].yaw)) * 0.15;
      if (d > worst) { worst = d; which = i; }
    }
    if (which >= 0) this.lift(which, 1.1);
  }

  /** The trunk rides on the feet that stand, almost level, and leans over them a little. */
  private settle(dt: number): void {
    const now = dt >= 1, by = (tau: number) => (now ? 1 : soon(dt, tau)), { feet: f, size: k } = this, L = this.range.land;
    const [a, b, c, d] = f.map((p, i) => (this.stands(i) ? p.y : L.height(p.x, p.z))), front = (a + b) / 2, back = (c + d) / 2;
    const y = (front + back) / 2 - 0.3 * Math.abs(front - back);
    this.y = now ? y : this.y + (y - this.y) * by(0.3);
    this.pitch += (Math.atan((front - back) / (0.65 * k)) * 0.4 - this.pitch) * by(0.4);
    this.roll += (Math.atan(((b + d) / 2 - (a + c) / 2) / (0.32 * k)) * 0.12 - this.roll) * by(0.4);
    let side = 0, n = 0;
    const co = Math.cos(this.yaw), si = Math.sin(this.yaw);
    f.forEach((p, i) => { if (this.stands(i)) { side += (p.x - this.x) * co - (p.z - this.z) * si; n++; } });
    this.sway += ((n ? (side / n) * 0.5 : 0) - this.sway) * by(0.3);
  }
}
