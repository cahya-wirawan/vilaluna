// Drifting lanterns: soft, round animals below the fen that glow, and swim by closing and opening their bell. Has no browser or
// Three.js dependency.
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { Swimmer } from './glints.ts';

const L = CONFIG.deep.lanterns, TURN = Math.PI * 2;
type Place = { x: number; y: number; z: number };

export class Lantern implements Place {
  x = 0; y = 0; z = 0;
  /** Size of its bell. */
  r: number;
  /** Which part of its beat it is in, 0..1: it closes in the first quarter. */
  beat: number;
  /** How far it leans, along x and z. */
  leanX = 0; leanZ = 0;
  /** Light that answers a hand or a hum, 0..1. */
  flash = 0;
  readonly own: number;
  private round: readonly number[];
  private readonly every: number;
  private angle: number;
  private way = 0;
  private rise = 0;
  private readonly off = { x: 0, y: 0, z: 0 };
  private readonly push = { x: 0, y: 0, z: 0 };

  constructor(round: readonly number[], rnd: () => number) {
    this.round = round;
    this.r = round[4];
    this.every = L.beat[0] + (L.beat[1] - L.beat[0]) * rnd();
    this.beat = rnd(); this.angle = rnd() * TURN; this.own = rnd(); this.way = rnd() * 9;
    this.settle();
  }

  /** Another round. The answer brings it back to this one. */
  move(round: readonly number[]): () => void {
    const was = this.round, off = { ...this.off };
    this.round = round; this.r = round[4];
    Object.assign(this.off, { x: 0, y: 0, z: 0 }); Object.assign(this.push, { x: 0, y: 0, z: 0 });
    this.settle();
    return () => { this.move(was); Object.assign(this.off, off); this.settle(); };
  }

  /** How far the bell is closed, 0..1. */
  get closed(): number { return closing(this.beat); }

  private settle(): void {
    const [x, y, z, r] = this.round;
    this.x = x + Math.cos(this.angle) * r + this.off.x;
    this.y = y + 0.8 * Math.sin(this.way) + this.rise + this.off.y;
    this.z = z + Math.sin(this.angle) * r + this.off.z;
  }

  /** `beat`: the common one, while they all beat together. */
  update(dt: number, together: { beat: number; share: number }, who: Swimmer | null): void {
    const apart = ((together.beat - this.beat + 1.5) % 1) - 0.5, was = { x: this.x, z: this.z };
    this.beat = (this.beat + dt / this.every + apart * together.share * Math.min(1, dt * 0.9) + 1) % 1;
    // Each beat carries it on a little, and between two of them it glides.
    const thrust = Math.max(0, Math.sin(this.beat * TURN)) * 1.5 + 0.35;
    this.angle += (thrust * 0.17 * dt) / Math.max(1, this.round[3] * 0.6);
    this.way += dt * 0.07;
    this.rise += (0.11 * thrust - 0.09) * dt - this.rise * dt * 0.4;
    this.flash = Math.max(0, this.flash - dt / 3);
    // The wave of someone who swims past moves them aside.
    if (who) {
      const dx = this.x - who.x, dy = this.y - who.y, dz = this.z - who.z, d = Math.hypot(dx, dy, dz) || 1e-3, close = Math.max(0, 1 - d / (this.r + 1.1));
      if (close > 0) { const k = close * (0.5 + who.speed) * dt * 1.6; this.push.x += (dx / d) * k; this.push.y += (dy / d) * k * 0.5; this.push.z += (dz / d) * k; }
    }
    for (const c of ['x', 'y', 'z'] as const) { this.off[c] += this.push[c] * dt; this.push[c] *= Math.exp(-dt / 1.6); this.off[c] *= Math.exp(-dt / 9); }
    this.settle();
    const k = 1 - Math.exp(-dt / 1.4), lean = 0.55 / Math.max(dt, 1e-3);
    this.leanX += (Math.max(-0.5, Math.min(0.5, (this.x - was.x) * lean)) - this.leanX) * k;
    this.leanZ += (Math.max(-0.5, Math.min(0.5, (this.z - was.z) * lean)) - this.leanZ) * k;
  }

  /** A hand on it. It lights up and drifts away a little. */
  nudge(from: Place): void {
    this.flash = 1;
    const dx = this.x - from.x, dy = this.y - from.y, dz = this.z - from.z, d = Math.hypot(dx, dy, dz) || 1;
    this.push.x += (dx / d) * 0.34; this.push.y += (dy / d) * 0.12 + 0.08; this.push.z += (dz / d) * 0.34;
  }

  touched(): boolean { return true; }
}

/** The bell closes quickly and opens slowly. */
export const closing = (beat: number): number => (beat < 0.24 ? 0.5 - 0.5 * Math.cos((beat / 0.24) * Math.PI) : 0.5 + 0.5 * Math.cos(((beat - 0.24) / 0.76) * Math.PI));

export class Lanterns {
  readonly all: readonly Lantern[];
  /** They all close at the same moment. */
  onBeat: () => void = () => {};
  private left = 0;
  private beat = 0;

  constructor() {
    const rnd = random(CONFIG.world.seed + 6301);
    this.all = L.rounds.map((r) => new Lantern(r, rnd));
  }

  private back: (() => void)[] = [];
  /** Lends them to a dream. The answer puts them back to where they were. */
  lend(): () => void { return () => { for (const b of this.back) b(); this.back = []; this.left = 0; }; }
  /** Each one on a new round: middle, radius, and size of the bell. */
  hang(rounds: readonly (readonly number[])[]): void { this.back = this.all.map((l, i) => l.move(rounds[i])); }

  /** How much they beat together, 0..1. */
  get together(): number { return Math.min(1, this.left / 3); }

  /** Someone hums: for a while they all beat in time. */
  hear(from: Place): void {
    this.left = L.together;
    for (const l of this.all) l.flash = Math.max(l.flash, 0.75 * Math.exp(-Math.hypot(l.x - from.x, l.y - from.y, l.z - from.z) / 16));
  }

  update(dt: number, who: Swimmer | null): void {
    if (dt <= 0) return;
    this.left = Math.max(0, this.left - dt);
    const was = this.beat;
    this.beat = (this.beat + dt / 4) % 1;
    if (this.left > 0 && this.beat < was) this.onBeat();
    const together = { beat: this.beat, share: this.together };
    for (const l of this.all) l.update(dt, together, who);
  }
}
