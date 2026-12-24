// Four feet that never slide. Each one stays where it was set down until its turn to step comes.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { FEET } from './grazerBody.ts';
import type { Foot } from './grazerPose.ts';

const G = CONFIG.wildlife.grazers, TAU = Math.PI * 2;
/** The slow walk of heavy animals: hind left, front left, hind right, front right. */
const ORDER = [0.25, 0.75, 0, 0.5], SWING = 0.27;
/** A trot: legs that stand across from each other move together. */
const TROT = [0.375, 0.875, -0.125, 0.375], TROT_SWING = 0.46;

/** How lively an animal moves. */
export interface Gait {
  turnRate: number;
  /** Seconds to start and end a turn, and change of speed in m/s per second. */
  turnSoft: number; change: number;
  /** Shortest and longest time a foot is in the air, and how long one quiet step takes. */
  step: readonly [number, number]; tidy: number;
  /** Speeds between which the walk becomes a trot, and how high the body bounces then, in body units. */
  trot?: readonly [number, number]; bounce?: number;
  /** How much slopes slow it down. */
  climb: number;
}
const HEAVY: Gait = { turnRate: G.turnRate, turnSoft: 0.5, change: 0.42, step: [0.42, 1.15], tidy: 0.85, climb: 1.1 };

interface Step { from: Foot; t: number; seconds: number }

export const wrapAngle = (a: number): number => a - TAU * Math.round(a / TAU);

export class Walker {
  x: number; z: number; yaw: number;
  /** Height of the ground under the body, its slopes, and how the trunk leans over the carrying legs. */
  y = 0; pitch = 0; roll = 0; sway = 0;
  speed = 0;
  turning = 0;
  /** How far the body is off its usual height, in a trot. */
  lift = 0;
  readonly feet: Foot[];
  /** Called when a foot comes down. */
  onStep: (foot: Foot) => void = () => {};
  private readonly steps: (Step | null)[] = [null, null, null, null];
  private readonly cycles = [-1, -1, -1, -1];
  private readonly land: Land;
  private readonly size: number;
  private readonly gait: Gait;
  private phase: number;
  /** 0 walks, 1 trots. */
  private trot = 0;

  constructor(land: Land, x: number, z: number, yaw: number, size: number, phase = Math.random(), gait = HEAVY) {
    this.phase = phase;
    this.gait = gait;
    this.land = land; this.x = x; this.z = z; this.yaw = yaw; this.size = size;
    this.feet = FEET.map((_, i) => this.plant(i, x, z, yaw, { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 }));
    this.settle(1);
  }

  /** Appears somewhere else. Only for moments when nobody looks. */
  place(x: number, z: number, yaw: number): void {
    Object.assign(this, { x, z, yaw, speed: 0, turning: 0, lift: 0 });
    this.feet.forEach((f, i) => { this.plant(i, x, z, yaw, f); this.steps[i] = null; });
    this.settle(1);
  }

  get walking(): boolean {
    return this.steps.some((s) => s !== null);
  }

  /** True while foot `i` carries weight. */
  stands(i: number): boolean {
    return this.steps[i] === null;
  }

  /** The spot on the ground below hip `i` for a body at x, z. */
  private plant(i: number, x: number, z: number, yaw: number, out: Foot): Foot {
    const [fx, , fz] = FEET[i], c = Math.cos(yaw), s = Math.sin(yaw), k = this.size, L = this.land;
    out.x = x + (fx * c + fz * s) * k; out.z = z + (fz * c - fx * s) * k; out.yaw = yaw; out.tip = 0;
    out.y = L.height(out.x, out.z);
    const e = 0.22 * k, slope = (dx: number, dz: number) => (L.height(out.x + dx * e, out.z + dz * e) - L.height(out.x - dx * e, out.z - dz * e)) / (2 * e);
    out.ahead = slope(-s, -c); out.aside = slope(c, -s);
    return out;
  }

  /** `speed` in m/s, `yaw`: the direction to face. */
  update(dt: number, speed: number, yaw: number): void {
    const { turnSoft, change: pace, trot } = this.gait, turnRate = this.gait.turnRate * (trot ? 1 - Math.min(0.65, (Math.abs(this.pitch) + Math.abs(this.roll)) * 1.7) : 1), off = wrapAngle(yaw - this.yaw), want = Math.max(-turnRate, Math.min(turnRate, off * (0.55 / turnSoft)));
    this.turning += (want - this.turning) * (1 - Math.exp(-dt / turnSoft));
    if (Math.abs(off) < 0.01 && Math.abs(this.turning) < 0.02) this.turning = 0;
    // Slow down for sharp turns, and on slopes.
    const goal = speed * Math.max(0.12, Math.cos(Math.min(1.45, Math.abs(off)))) * (1 - Math.min(0.55, Math.abs(this.pitch) * this.gait.climb)), change = pace * dt;
    this.speed += Math.max(-change * 1.4, Math.min(change, goal - this.speed));
    this.yaw = wrapAngle(this.yaw + this.turning * dt);
    this.x -= Math.sin(this.yaw) * this.speed * dt;
    this.z -= Math.cos(this.yaw) * this.speed * dt;

    // Short steps on slopes, so that the lower legs can reach the ground.
    const stride = (0.68 + 0.5 * this.speed) * this.size * (1 - Math.min(0.48, Math.abs(this.pitch) * 1.1)), rate = Math.max(this.speed / stride + Math.abs(this.turning) * 0.7, Math.abs(this.turning) * 1.35);
    if (rate > 0.03) this.phase += rate * dt;
    if (trot) this.trot += (Math.min(1, Math.max(0, (this.speed - trot[0]) / (trot[1] - trot[0]))) - this.trot) * (1 - Math.exp(-dt / 0.3));
    const swing = SWING + (TROT_SWING - SWING) * this.trot, [least, most] = this.gait.step;
    for (let i = 0; i < 4; i++) {
      const at = this.phase + ORDER[i] + (TROT[i] - ORDER[i]) * this.trot, cycle = Math.floor(at), step = this.steps[i];
      if (!step && rate > 0.03 && this.cycles[i] !== cycle && at - cycle < swing) {
        this.cycles[i] = cycle;
        this.steps[i] = { from: { ...this.feet[i] }, t: 0, seconds: Math.min(most, Math.max(least, swing / rate)) };
      }
      if (this.steps[i]) this.swing(i, this.steps[i]!, rate, stride, swing, dt);
    }
    this.lift = (this.gait.bounce ?? 0) * this.trot * this.size * Math.cos((this.phase - 0.12) * TAU * 2);
    if (rate <= 0.03 && !this.walking) this.tidy();
    this.settle(dt);
  }

  private readonly aim: Foot = { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 };

  private swing(i: number, s: Step, rate: number, stride: number, share: number, dt: number): void {
    s.t = Math.min(1, s.t + dt / s.seconds);
    const foot = this.feet[i], lead = (1 - s.t) * s.seconds + (0.5 * (1 - share)) / Math.max(0.12, rate), way = Math.min(this.speed * lead, stride * 0.42) * Math.min(1, this.speed / 0.12), yaw = this.yaw + Math.max(-0.35, Math.min(0.35, this.turning * lead));
    this.plant(i, this.x - Math.sin(yaw) * way, this.z - Math.cos(yaw) * way, yaw, this.aim);
    if (this.gait.trot) {
      // Where the ground falls away, set the foot down sooner.
      const deep = Math.min(1, Math.max(0, ((this.y - this.aim.y) / this.size - 0.22) / 0.4)), less = way * (1 - 0.75 * deep * deep * (3 - 2 * deep));
      if (deep > 0) this.plant(i, this.x - Math.sin(yaw) * less, this.z - Math.cos(yaw) * less, yaw, this.aim);
    }
    const t = s.t * s.t * (3 - 2 * s.t), up = Math.sin(Math.PI * Math.min(1, s.t * 1.04)) ** 1.2, rise = Math.max(0, this.aim.y - s.from.y);
    for (const k of ['x', 'z', 'ahead', 'aside'] as const) foot[k] = s.from[k] + (this.aim[k] - s.from[k]) * t;
    foot.yaw = s.from.yaw + wrapAngle(this.aim.yaw - s.from.yaw) * t;
    foot.y = Math.max(s.from.y + (this.aim.y - s.from.y) * t, this.land.height(foot.x, foot.z)) + up * (0.11 + rise * 0.35) * this.size;
    foot.tip = s.t < 0.55 ? -0.42 * Math.sin((s.t / 0.55) * Math.PI) : 0.2 * Math.sin(((s.t - 0.55) / 0.45) * Math.PI);
    if (s.t < 1) return;
    foot.y = this.land.height(foot.x, foot.z);
    foot.tip = 0;
    this.steps[i] = null;
    this.onStep(foot);
  }

  /** Standing still: a foot left far from its hip takes one quiet step, one foot at a time. */
  private tidy(): void {
    let worst = 0.17 * this.size, which = -1;
    for (let i = 0; i < 4; i++) {
      this.plant(i, this.x, this.z, this.yaw, this.aim);
      const d = Math.hypot(this.aim.x - this.feet[i].x, this.aim.z - this.feet[i].z) + Math.abs(wrapAngle(this.aim.yaw - this.feet[i].yaw)) * 0.2;
      if (d > worst) { worst = d; which = i; }
    }
    if (which >= 0) this.steps[which] = { from: { ...this.feet[which] }, t: 0, seconds: this.gait.tidy };
  }

  /** The trunk follows the ground under its feet, and leans over the ones that stand. */
  private settle(dt: number): void {
    const quick = 1 - 0.5 * this.trot, soft = (tau: number) => (dt >= 1 ? 1 : 1 - Math.exp(-dt / (tau * quick))), L = this.land, k = this.size, f = this.feet, ground = f.map((p, i) => (this.steps[i] ? L.height(p.x, p.z) : p.y));
    const front = (ground[0] + ground[1]) / 2, back = (ground[2] + ground[3]) / 2, right = (ground[1] + ground[3]) / 2, left = (ground[0] + ground[2]) / 2;
    if (dt >= 1) this.y = (front + back) / 2;
    this.y += ((front + back) / 2 - this.y) * soft(0.16);
    this.pitch += (Math.atan((front - back) / (1.92 * k)) * 0.86 - this.pitch) * soft(0.22);
    this.roll += (Math.atan((right - left) / (0.8 * k)) * 0.35 - this.roll) * soft(0.25);
    let side = 0, n = 0;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    f.forEach((p, i) => { if (!this.steps[i]) { side += (p.x - this.x) * c - (p.z - this.z) * s; n++; } });
    this.sway += ((n ? (side / n) * 0.26 : 0) - this.sway) * soft(0.28);
  }
}
