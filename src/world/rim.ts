// The way up to the ledge on the canyon wall. Its stones hover high above the terraces until somebody has seen the pictures below.
// Then they come down, one after another, and stay. No browser code, so tools/test-rim.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import { STORY, type CarvingName } from './carvings.ts';
import { lampAlong, lightOf, stemOf } from './lampShape.ts';
import type { Physics, Solid } from './physics.ts';
import { addRimWay, onRim, onRimWay, rimLamps, rimSteps, rimWay, stepUnder, type RimStep } from './rimPlan.ts';

const R = CONFIG.rim;
type Place = { x: number; y: number; z: number };
type Ground = (x: number, z: number) => number;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), toward = (v: number, goal: number, dt: number, up: number, down: number) => (goal > v ? Math.min(goal, v + dt / up) : Math.max(goal, v - dt / down));

export class Rim {
  readonly way: number[][];
  readonly steps: RimStep[];
  readonly lamps = rimLamps();
  /** asleep: they hover. coming: they are on their way down. there: one can walk up. */
  state: 'asleep' | 'coming' | 'there' = 'asleep';
  /** Seconds since they have begun to come. */
  time = 0;
  /** How brightly each stone shines, and each lamp, 0..1. */
  readonly shine: number[];
  readonly light: number[];
  /** They begin to come. */
  onComes: () => void = () => {};
  /** A stone is where it belongs. */
  onLands: (step: RimStep, index: number) => void = () => {};
  /** Somebody steps on one. */
  onStep: (step: RimStep, index: number) => void = () => {};
  /** A lamp lights up. */
  onLamp: (lamp: Place, index: number) => void = () => {};
  /** Somebody stands where a stone comes down, and is now this high up. */
  onLift: (y: number) => void = () => {};
  private readonly physics: Physics;
  private readonly ground: Ground;
  private solids: Solid[] = [];
  private waited = 0;
  private clock = 0;
  private under = -1;
  private landed = 0;
  /** Seconds since somebody has hummed up there, or since the last picture has been seen. */
  private stirred = Infinity;
  private readonly lit: boolean[];
  /** How far each stone has drifted out of the way of somebody who flies. */
  private readonly yielded: [number, number, number][];
  private before: Place | null = null;

  constructor(physics: Physics, ground: Ground) {
    this.physics = physics;
    this.ground = ground;
    this.way = rimWay(ground);
    this.steps = rimSteps(ground);
    this.shine = this.steps.map(() => 0);
    this.light = this.lamps.map(() => 0);
    this.lit = this.lamps.map(() => false);
    this.yielded = this.steps.map(() => [0, 0, 0]);
  }

  /** Somebody is on the ledge, or on the way there. */
  holds(at: Place): boolean {
    return onRim(at) || (this.solids.length > 0 && at.y > this.ground(at.x, at.z) + 1 && onRimWay(this.way, at));
  }

  /** How far a stone has come, 0..1. */
  come(i: number): number {
    if (this.state !== 'coming') return this.state === 'there' ? 1 : 0;
    const k = clamp((this.time - i * R.comes.every) / R.comes.takes);
    return k * k * k * (k * (k * 6 - 15) + 10);
  }

  /** From where a stone belongs to where it is now, and how far it is turned, in radians. */
  off(i: number): [x: number, y: number, z: number, turn: number] {
    const s = this.steps[i], left = 1 - this.come(i), beat = this.clock * 0.42 + i * 2.4;
    if (left <= 0) return [0, 0, 0, 0];
    const [ax, ay, az] = this.yielded[i];
    // It comes down in a slow bend.
    return [(s.aside + ax) * left + Math.sin(beat * 0.7) * 0.2 * left, (s.up + ay) * left + Math.sin(beat) * R.asleep.bob * left, (s.out * left + az) * left, left * (s.aside * 0.35 + Math.sin(beat * 0.31) * 0.12)];
  }

  /** The stones are down already, because they were when somebody left. */
  open(): void {
    if (this.state === 'there') return;
    this.state = 'there';
    this.landed = this.steps.length;
    this.settle();
  }

  /** As if nobody had ever been here. */
  close(): void {
    this.physics.remove(this.solids);
    this.solids = [];
    this.state = 'asleep';
    this.time = this.waited = this.landed = 0;
    this.stirred = Infinity;
    this.under = -1;
    this.shine.fill(0);
  }

  /** From now on it carries people. */
  private settle(who?: Place): void {
    if (this.solids.length) return;
    this.solids = addRimWay(this.physics, this.way, this.ground);
    const foot = who && this.way.find(([x, y, z]) => Math.hypot(x - who.x, z - who.z) < 1.2 && y > who.y + 0.05 && y < who.y + 2.4);
    if (foot) this.onLift(foot[1]);
  }

  /** Somebody hums. */
  hear(at: Place): void {
    if (onRim(at) && this.stirred > R.lamps.stays) this.stirred = 0;
  }

  /** The middle of the burning lamp that a hand would reach, or null. */
  reachLamp(eye: Place, ahead: Place, solid: number): Place | null {
    for (const [i, l] of this.lamps.entries()) {
      if (this.light[i] < 0.05 || Math.hypot(l.x - eye.x, l.z - eye.z) > CONFIG.lamps.reach + 0.6) continue;
      const heart = lightOf(l), far = lampAlong({ stem: stemOf(l), heart, bell: l.bell }, eye, ahead, CONFIG.lamps.reach);
      if (far !== null && far < solid + 0.4) return heart;
    }
    return null;
  }

  /** All lamps light up, one after another. */
  feast(): void { this.stirred = 0; }

  /** Nobody flies into a stone that hovers: it drifts aside, away from the line they fly along. */
  private yield(dt: number, { x, y, z, flies }: Visitor): void {
    const { from, room, seconds } = R.asleep.yields, last = this.before ?? { x, y, z }, v = [x - last.x, y - last.y, z - last.z], l = Math.hypot(...v), k = 1 - Math.exp(-dt / seconds);
    this.before = { x, y, z };
    this.steps.forEach((s, i) => {
      const own = this.yielded[i], to = [s.x + s.aside - x, s.y + s.up - y - 1, s.z + s.out - z];
      let want = 0, side = [0, 1, 0];
      if (flies && this.state !== 'there' && Math.hypot(...to) < from) {
        // How far ahead it is, and how far beside the line.
        const ahead = l > 1e-4 ? to.reduce((m, c, n) => m + (c * v[n]) / l, 0) : 0, beside = to.map((c, n) => c - (l > 1e-4 ? (v[n] / l) * ahead : 0)), d = Math.hypot(...beside);
        if (ahead > -2) want = Math.max(0, room - d);
        if (d > 0.05) side = beside.map((c) => c / d);
      }
      if (want || own[0] || own[1] || own[2]) for (let n = 0; n < 3; n++) { own[n] += (side[n] * want - own[n]) * k; if (!want && Math.abs(own[n]) < 1e-4) own[n] = 0; }
    });
  }

  /** `left`: how many pictures nobody has seen yet, besides the last one. */
  update(dt: number, visitor: Visitor, { left, night, known }: { left: number; night: number; known: ReadonlySet<CarvingName> }): void {
    this.clock += dt;
    this.yield(dt, visitor);
    const [x0, , z0] = this.way[0], near = visitor.level === 'land' ? Math.hypot(visitor.x - x0, visitor.z - z0) : Infinity, ready = left === 0;
    if (this.state === 'asleep') {
      this.waited = ready && near < R.wakes.within ? this.waited + dt : 0;
      if (this.waited > R.wakes.after) { this.state = 'coming'; this.time = 0; this.onComes(); }
    } else if (this.state === 'coming') {
      this.time += dt;
      while (this.landed < this.steps.length && this.time > this.landed * R.comes.every + R.comes.takes * 0.92) this.onLands(this.steps[this.landed], this.landed++);
      if (this.landed > 0) this.settle(visitor);
      if (this.time > (this.steps.length - 1) * R.comes.every + R.comes.takes) this.state = 'there';
    }
    const on = this.solids.length && visitor.level === 'aloft' ? stepUnder(this.steps, visitor) : -1;
    if (on !== this.under) { this.under = on; if (on >= 0) this.onStep(this.steps[on], on); }
    this.steps.forEach((_, i) => {
      const come = this.come(i), flies = this.state === 'coming' && come > 0.02 && come < 0.98;
      // Those who know the other pictures see that something goes on up there: a slow light runs from stone to stone.
      const calls = this.state === 'asleep' && ready ? 0.42 * Math.max(0, Math.sin(this.clock * 0.6 - i * 0.24)) ** 2 : 0;
      // At night one can find the way by its signs.
      const rests = this.state === 'there' ? R.glows * night : 0;
      this.shine[i] = toward(this.shine[i], i === on ? 1 : flies ? 0.8 : Math.max(calls, rests), dt, 0.35, R.shines);
    });
    this.stirred += dt;
    this.lamps.forEach((l, i) => {
      // One lamp for each picture. By night those burn that somebody has seen.
      const own = known.has(STORY[i]), at = i * 0.65, stir = this.stirred > at && this.stirred < at + R.lamps.stays && own;
      if (stir !== this.lit[i]) { this.lit[i] = stir; if (stir) this.onLamp({ ...l, y: l.y + l.high * 0.8 }, i); }
      this.light[i] = toward(this.light[i], own ? Math.max(R.lamps.rest + (0.75 - R.lamps.rest) * night, stir ? 1 : 0) : 0, dt, 1.1, 3.5);
    });
  }
}
