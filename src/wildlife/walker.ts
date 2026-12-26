// Four feet that never slide. Each one stays where it was set down until its turn to step comes.
import type { Land } from '../world/land.ts';
import { FEET } from './grazerBody.ts';
import type { Foot } from './grazerPose.ts';

const TAU = Math.PI * 2;
/** A walk goes hind left, front left, hind right, front right. At a trot, legs that stand across from each other move together. */
const WALK = [0.75, 0.25, 0, 0.5], TROT = [0.625, 0.125, 0.125, 0.625];
/** From hip to ankle, for an animal of size 1: how far down when it stands, and how long the leg is. */
const HIP = 1.04, LEG = 1.1;

/** How an animal moves. CONFIG.wildlife.grazers.gait explains the values. */
export interface Gait {
  turnRate: number; turnSoft: number; change: number; climb: readonly number[]; step: readonly number[]; tidy: number;
  stride: readonly number[]; pivot: number; air: number; lift: readonly number[];
  heel: number; fold: number; latest: number; uphill: number; narrow: number;
  ride: number; sink: readonly number[]; rock: number; roll: number; bend: number; nod: number; wag: number;
  /** Heavy animals never trot. */
  trot?: Trot;
}
interface Trot { from: number; to: number; run: number; air: readonly number[]; bounce: number; wag: number }

interface Step { from: Foot; t: number; seconds: number }

export const wrapAngle = (a: number): number => a - TAU * Math.round(a / TAU);
const mix = (a: number, b: number, t: number) => a + (b - a) * t, soft01 = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Walker {
  x: number; z: number; yaw: number;
  /** Height of the ground under the body, its slopes, and how the trunk leans over the carrying legs. */
  y = 0; pitch = 0; roll = 0; sway = 0;
  speed = 0;
  turning = 0;
  /** How the body moves along with the steps: off its usual height, nose up, right side up, spine to the left, head up, tail to the left. */
  lift = 0; rock = 0; lean = 0; twist = 0; nod = 0; wag = 0;
  readonly feet: Foot[];
  /** How far in front of their usual place the forefeet stand, in body units. For someone who lies, or stretches. */
  forward = 0;
  /** Called when a foot comes down. */
  onStep: (foot: Foot) => void = () => {};
  private readonly steps: (Step | null)[] = [null, null, null, null];
  private readonly cycles = [-1, -1, -1, -1];
  private readonly land: Land;
  /** Changes only when an animal grows up. */
  size: number;
  private readonly gait: Gait;
  private phase: number;
  /** 0 walks, 1 trots; 0 trots, 1 runs. */
  private trot = 0;
  private run = 0;

  /** `phase`: where in its stride it begins, 0 to 1. */
  constructor(land: Land, x: number, z: number, yaw: number, size: number, gait: Gait, phase: number) {
    this.phase = phase;
    this.gait = gait;
    this.land = land; this.x = x; this.z = z; this.yaw = yaw; this.size = size;
    this.feet = FEET.map((_, i) => this.plant(i, x, z, yaw, { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 }));
    this.settle(1);
  }

  /** Appears somewhere else. Only for moments when nobody looks. */
  place(x: number, z: number, yaw: number, forward = 0): void {
    Object.assign(this, { x, z, yaw, speed: 0, turning: 0, lift: 0, rock: 0, lean: 0, twist: 0, nod: 0, wag: 0, trot: 0, run: 0, forward });
    this.feet.forEach((f, i) => { this.plant(i, x, z, yaw, f); this.steps[i] = null; f.air = undefined; });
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
    const fx = FEET[i][0] * (1 - this.gait.narrow * Math.min(1, this.speed / 0.8)), fz = FEET[i][2] - (i < 2 ? this.forward : 0), c = Math.cos(yaw), s = Math.sin(yaw), k = this.size, L = this.land;
    out.x = x + (fx * c + fz * s) * k; out.z = z + (fz * c - fx * s) * k; out.yaw = yaw; out.tip = 0;
    out.y = L.height(out.x, out.z);
    const e = 0.22 * k, slope = (dx: number, dz: number) => (L.height(out.x + dx * e, out.z + dz * e) - L.height(out.x - dx * e, out.z - dz * e)) / (2 * e);
    out.ahead = slope(-s, -c); out.aside = slope(c, -s);
    return out;
  }

  /** `speed` in m/s, `yaw`: the direction to face. */
  update(dt: number, speed: number, yaw: number): void {
    const { turnSoft, change: pace, trot, climb } = this.gait, turnRate = this.gait.turnRate * (1 - Math.min(0.65, (Math.abs(this.pitch) + Math.abs(this.roll)) * climb[1])), off = wrapAngle(yaw - this.yaw), want = Math.max(-turnRate, Math.min(turnRate, off * (0.55 / turnSoft)));
    this.turning += (want - this.turning) * (1 - Math.exp(-dt / turnSoft));
    if (Math.abs(off) < 0.01 && Math.abs(this.turning) < 0.02) this.turning = 0;
    // Slow down for sharp turns, and on slopes.
    const goal = speed * Math.max(0.12, Math.cos(Math.min(1.45, Math.abs(off)))) * (1 - Math.min(0.55, Math.abs(this.pitch) * climb[0])), change = pace * dt;
    this.speed += Math.max(-change * 1.4, Math.min(change, goal - this.speed));
    this.yaw = wrapAngle(this.yaw + this.turning * dt);
    this.x -= Math.sin(this.yaw) * this.speed * dt;
    this.z -= Math.cos(this.yaw) * this.speed * dt;

    // Short steps on slopes, so that the lower legs can reach the ground.
    const slope = 1 - Math.min(0.3, Math.abs(this.pitch) * 0.7), feet = Math.hypot(this.speed, this.turning * this.size * this.gait.pivot); // how fast the ground passes below its feet, also when it turns
    const [short, longer, less] = this.gait.stride, stride = (short + (longer + less * feet) * feet) * this.size * slope, rate = feet / stride;
    if (rate > 0.03) this.phase += rate * dt;
    let swing = this.gait.air;
    if (trot) {
      const k = 1 - Math.exp(-dt / 0.3), share = (a: number, b: number) => Math.min(1, Math.max(0, (this.speed - a) / (b - a)));
      this.trot += (share(trot.from, trot.to) - this.trot) * k;
      this.run += (share(trot.to, trot.run) - this.run) * k;
      swing = mix(mix(swing, trot.air[0], this.trot), trot.air[1], this.run);
    }
    const [least, most] = this.gait.step;
    for (let i = 0; i < 4; i++) {
      const at = this.phase + mix(WALK[i], TROT[i], this.trot), cycle = Math.floor(at), step = this.steps[i];
      if (!step && rate > 0.03 && this.cycles[i] !== cycle && at - cycle < swing) {
        this.cycles[i] = cycle;
        this.steps[i] = { from: { ...this.feet[i] }, t: 0, seconds: Math.min(most, Math.max(least, swing / rate)) };
      }
      else if (!step && rate > 0.03 && this.trails(i) > this.gait.latest && (trot || !this.steps[i ^ 1])) {
        // Left too far behind while the gait or the direction changed: its turn comes early. A heavy animal keeps one foot of each pair on the ground.
        this.cycles[i] = at - cycle > 0.5 ? cycle + 1 : cycle;
        this.steps[i] = { from: { ...this.feet[i] }, t: 0, seconds: Math.min(most, Math.max(least, swing / rate)) };
      }
      if (this.steps[i]) this.swing(i, this.steps[i]!, rate, stride, swing, dt);
    }
    this.carry(stride, swing);
    if (rate <= 0.03 && !this.walking) this.tidy();
    this.settle(dt);
  }

  /** How far foot `i` is behind its place below the hip, for an animal of size 1. */
  private behind(i: number): number {
    const f = this.feet[i];
    return ((f.x - this.x) * Math.sin(this.yaw) + (f.z - this.z) * Math.cos(this.yaw)) / this.size - FEET[i][2];
  }

  /** How long the leg of a foot has to be that the body moves or turns away from, for an animal of size 1. */
  private trails(i: number): number {
    const f = this.feet[i], back = this.behind(i), aside = ((f.x - this.x) * Math.cos(this.yaw) - (f.z - this.z) * Math.sin(this.yaw)) / this.size - FEET[i][0], high = (this.y + this.lift - f.y) / this.size + HIP - Math.sin(this.pitch) * FEET[i][2];
    return Math.hypot(back > 0 ? back : Math.min(0, back + 0.2), aside, high); // a foot that has just landed is a little ahead
  }

  private readonly aim: Foot = { x: 0, y: 0, z: 0, yaw: 0, tip: 0, ahead: 0, aside: 0 };

  private swing(i: number, s: Step, rate: number, stride: number, share: number, dt: number): void {
    s.t = Math.min(1, s.t + dt / s.seconds);
    const foot = this.feet[i], g = this.gait; foot.air = s.t;
    const lead = (1 - s.t) * s.seconds + (0.5 * (1 - share)) / Math.max(0.12, rate), yaw = this.yaw + Math.max(-0.5, Math.min(0.5, this.turning * lead));
    let way = Math.min(this.speed * lead, stride * 0.42) * Math.min(1, this.speed / 0.12);
    // On the move, the feet come closer together below the body. On a slope they keep to its upper side, where the legs reach the ground.
    way += ((i < 2 ? -0.13 : 0.08) + Math.max(-0.2, Math.min(0.2, this.pitch * g.uphill))) * this.size * Math.min(1, this.speed / 0.6);
    this.plant(i, this.x - Math.sin(yaw) * way, this.z - Math.cos(yaw) * way, yaw, this.aim);
    // Where the ground falls away, set the foot down sooner.
    const deep = soft01(0.22, 0.62, (this.y - this.aim.y) / this.size), less = way * (1 - 0.75 * deep);
    if (deep > 0) this.plant(i, this.x - Math.sin(yaw) * less, this.z - Math.cos(yaw) * less, yaw, this.aim);
    const t = s.t * s.t * (3 - 2 * s.t), up = Math.sin(Math.PI * s.t ** 0.8) ** 1.1, rise = Math.max(0, this.aim.y - s.from.y);
    for (const k of ['x', 'z', 'ahead', 'aside'] as const) foot[k] = s.from[k] + (this.aim[k] - s.from[k]) * t;
    foot.yaw = s.from.yaw + wrapAngle(this.aim.yaw - s.from.yaw) * t;
    foot.y = Math.max(s.from.y + (this.aim.y - s.from.y) * t, this.land.height(foot.x, foot.z)) + up * (g.lift[0] + g.lift[1] * this.speed + rise * 0.35) * this.size;
    // The foot rolls off, folds back as it swings through, and reaches out with its toes up.
    foot.tip = s.from.tip * (1 - soft01(0, 0.4, s.t)) - g.fold * Math.min(1, 0.4 + this.speed * 0.3) * Math.sin(Math.PI * soft01(0, 0.72, s.t)) + 0.2 * Math.sin(Math.PI * soft01(0.6, 1, s.t));
    if (s.t < 1) return;
    foot.y = this.land.height(foot.x, foot.z);
    foot.tip = 0;
    foot.air = undefined;
    this.steps[i] = null;
    this.onStep(foot);
  }

  /** What the rest of the body does while its legs step. */
  private carry(stride: number, swing: number): void {
    const n = this.gait, k = this.size, go = soft01(0.05, 0.5, this.speed), walk = go * (1 - this.trot), trot = this.trot;
    // Heels come up as the body moves on over the toes.
    this.feet.forEach((f, i) => {
      if (this.steps[i]) return;
      f.tip = -n.heel * (i < 2 ? 0.8 : 1) * go * soft01(0.06, 0.55, this.behind(i));
    });
    // `beat` is 0 while the left hind leg stands upright below the hip. Twice in a stride the body is carried over a leg like this.
    const beat = (this.phase + mix(WALK[2], TROT[2], trot) + (1 - swing) / 2) * TAU, twice = Math.cos(beat * 2), bounce = (n.trot?.bounce ?? 0) * mix(1, 1.5, this.run) * trot;
    // Legs that reach far need a body that rides lower. It sinks by as much as the longest reach will take, instead of dropping at each step.
    const reach = Math.min(0.75, ((stride / k) * (1 - swing)) / 2) * 0.9 * go, sink = Math.max(0, HIP + 0.012 + bounce - Math.sqrt(LEG * LEG - reach * reach));
    this.lift = (-sink - bounce * twice) * k;
    this.rock = -n.rock * walk * twice;
    this.lean = -n.roll * (walk + trot * 0.4) * Math.cos(beat);
    this.twist = -n.bend * (walk * Math.cos(beat) + (walk + trot) * Math.sin(beat));
    this.nod = (n.nod * walk + 0.7 * bounce) * Math.cos(beat * 2 - 0.5) * k;
    this.wag = (n.wag * walk + (n.trot?.wag ?? 0) * trot) * Math.sin(beat - 0.9);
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
    const tau = this.gait.ride, soft = (seconds: number) => (dt >= 1 ? 1 : 1 - Math.exp(-dt / seconds)), L = this.land, k = this.size, f = this.feet, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // It doesn't rise and fall with each foot: it follows the ground below its hips, and looks ahead by as much as it lags behind.
    const on = this.speed * tau, ground = FEET.map(([x, , z]) => {
      const fx = x * k, fz = z * k - on;
      return L.height(this.x + fx * c + fz * s, this.z + fz * c - fx * s);
    });
    const front = (ground[0] + ground[1]) / 2, back = (ground[2] + ground[3]) / 2, right = (ground[1] + ground[3]) / 2, left = (ground[0] + ground[2]) / 2;
    if (dt >= 1) this.y = (front + back) / 2;
    this.y += ((front + back) / 2 - this.y) * soft(tau);
    this.pitch += (Math.atan((front - back) / (1.92 * k)) * 0.95 - this.pitch) * soft(tau);
    this.roll += (Math.atan((right - left) / (0.8 * k)) * 0.35 - this.roll) * soft(0.25);
    let side = 0, n = 0;
    f.forEach((p, i) => { if (!this.steps[i]) { side += (p.x - this.x) * c - (p.z - this.z) * s; n++; } });
    this.sway += ((n ? (side / n) * 0.26 : 0) - this.sway) * soft(0.28);
  }
}
