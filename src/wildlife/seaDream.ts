// The dream in which the sky is an ocean. The animals of the deep swim through the canyon: the moonwhale goes down its middle and
// waits for whoever dreams, the shoal streams around them, and the lanterns hang in the open water along the way. While nobody
// dreams, all of them are where they always are. Has no browser or Three.js dependency, so tools/test-dreams.ts can watch it.
import { CONFIG } from '../config.ts';
import type { Glints } from './glints.ts';
import type { Lanterns } from './lanterns.ts';
import { whaleWidth, type Moonwhale } from './moonwhale.ts';
import { Skyway, type Bearing, type Point } from './skyway.ts';

const S = CONFIG.dreams.sea, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
type Place = { x: number; y: number; z: number };
/** Whoever dreams it: their eyes, where they look, and how fast they drift. */
export interface Dreamer extends Place { yaw: number; speed: number }

/** The round of the whale through the canyon. There is room for all of it everywhere. */
export const SEA_WAY: readonly Point[] = [
  [-5.5, 35.8, 35.8], [-12.3, 33, 23.7], [-13.4, 28.8, 8], [-11.7, 26.2, -8], [-7.9, 26, -24], [-2, 26, -40], [-0.1, 26, -56], [0, 26, -72], [0, 26, -88], [1.3, 26.1, -103.4], [12.4, 24.2, -111],
  [23.9, 22.2, -99.8], [29.6, 22, -84], [34.2, 22, -68], [35.9, 22, -52], [36, 22, -36], [36, 22, -20], [35.3, 23.1, -4], [32.5, 28.4, 12], [28, 34.6, 23.5], [19.4, 39.7, 33], [5, 40.1, 38.7],
];

export class SeaDream {
  readonly way = new Skyway(SEA_WAY, { speed: S.whale.speed[1], push: 0.4, side: 0.4, turn: 0.25 }, { closed: true });
  active = false;
  private readonly glints: Glints;
  private readonly lanterns: Lanterns;
  private readonly whale: Moonwhale;
  /** Puts everybody back to where they were. */
  private back: () => void = () => {};
  /** Metres along the way: the whale, and the place that is nearest to the dreamer. */
  private s = 0;
  private near = 0;
  /** How far it has left its way for somebody who is too close to it. */
  private readonly aside = { x: 0, y: 0, z: 0 };
  private readonly on = {} as Bearing;
  private readonly by = {} as Bearing;
  private time = 0;
  /** On which side of them it swims: 1 right, -1 left. */
  private side = 1;

  constructor(glints: Glints, lanterns: Lanterns, whale: Moonwhale) { this.glints = glints; this.lanterns = lanterns; this.whale = whale; }

  begin(at: Dreamer): void {
    if (this.active) return;
    const { glints, lanterns, whale, way } = this, backs = [whale.lend(), glints.lend(), lanterns.lend()];
    this.back = () => { for (const b of backs) b(); };
    this.active = true;
    this.time = 0;
    this.near = this.nearest(at, 0, way.length);
    this.s = this.near - S.whale.behind;
    Object.assign(this.aside, { x: 0, y: 0, z: 0 });
    whale.size = S.whale.size;
    this.swim(0.001, at);
    // The lanterns hang on both sides of the way ahead, some higher and some lower.
    lanterns.hang(lanterns.all.map((_, i) => {
      const b = way.at(this.near + S.lanterns.first + i * S.lanterns.apart, this.by), a = i * 2.4 + 0.6, wide = S.lanterns.aside * (0.75 + 0.5 * ((i * 0.618) % 1));
      return [b.x - b.dz * Math.cos(a) * wide, b.y + Math.sin(a) * wide * 0.7, b.z + b.dx * Math.cos(a) * wide, 1.6, S.lanterns.size[0] + (S.lanterns.size[1] - S.lanterns.size[0]) * ((i * 0.37) % 1)];
    }));
    glints.gather({ x: at.x - Math.sin(at.yaw) * 7, y: at.y - 1, z: at.z - Math.cos(at.yaw) * 7 }, S.glints.size, S.glints.wide);
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    this.back();
  }

  /** A hum, or a hand on the whale: it sings. */
  hear(from: Place): void {
    this.lanterns.hear(from);
    this.whale.hear(from);
  }

  update(dt: number, who: Dreamer): void {
    if (!this.active || dt <= 0) return;
    this.time += dt;
    this.swim(dt, who);
    this.lanterns.update(dt, { ...who, still: 1 });
    // The shoal winds around them like a scarf, mostly ahead, where they can see it.
    const a = this.time * 0.23, ahead = 3.6 + 2.4 * Math.sin(this.time * 0.31), side = Math.sin(a) * 3.8, s = Math.sin(who.yaw), c = Math.cos(who.yaw);
    this.glints.follow(dt, { x: who.x - s * ahead + c * side, y: who.y + Math.sin(a * 1.7 + 1) * 1.5 - 0.3, z: who.z - c * ahead - s * side }, { ...who, still: 1 });
  }

  /** The place on the way between `from` and `to` that is nearest to somebody. */
  private nearest(at: Place, from: number, to: number): number {
    let best = from, least = Infinity;
    for (let s = from; s <= to; s += 1.5) { const b = this.way.at(s, this.by), d = Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z); if (d < least) { least = d; best = s; } }
    return best;
  }

  private swim(dt: number, who: Dreamer): void {
    const { whale, way, on, aside } = this, W = S.whale;
    this.near = this.nearest(who, this.near - 9, this.near + 12);
    // It comes from behind, swims beside them, and is now a little ahead and now a little behind.
    const lead = W.lead * (1 + 0.8 * Math.sin(this.time * 0.075 - 0.5)), want = clamp(who.speed + (this.near + lead - this.s) * 0.16, W.speed[0], W.speed[1]);
    whale.speed += (want - whale.speed) * (1 - Math.exp(-dt / 2.2));
    this.s += whale.speed * dt;
    const b = way.at(this.s, on);
    // It would like to be on one side of them, a little below their eyes, and leaves its way a bit for that. Whoever comes nearer finds it waiting.
    const flat = Math.hypot(b.dx, b.dz) || 1, rx = -b.dz / flat, rz = b.dx / flat, dx = b.x - who.x, dz = b.z - who.z, has = (dx + aside.x) * rx + (dz + aside.z) * rz;
    if (Math.abs(has) > 1) this.side = Math.sign(has);
    const wide = whaleWidth(0.3) * W.size, away = this.side * (wide + clamp(Math.abs(has) - wide, W.room[0], W.room[1])), off = away - (dx * rx + dz * rz), rise = who.y - W.below - b.y;
    const most = Math.min(1, W.most / Math.max(1e-3, Math.hypot(off, rise))), k = 1 - Math.exp(-dt / 2.6), step = (from: number, to: number) => clamp((to - from) * k, -0.7 * dt, 0.7 * dt);
    aside.x += step(aside.x, rx * off * most); aside.y += step(aside.y, rise * most); aside.z += step(aside.z, rz * off * most);
    whale.carry(dt, { x: b.x + aside.x, y: b.y + aside.y, z: b.z + aside.z }, b);
  }
}
