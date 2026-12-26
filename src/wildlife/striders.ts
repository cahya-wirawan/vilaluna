// The reedstriders together: they drift from pool to pool as a loose group, and sing to each other.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { during } from './daily.ts';
import { apart } from './easing.ts';
import type { Spot } from './paths.ts';
import { Range, type Home, type WaterLevel } from './range.ts';
import { smooth } from './sculpt.ts';
import { Strider } from './strider.ts';

const S = CONFIG.wildlife.striders, N = CONFIG.wildlife.daily.striders;

export class Striders {
  readonly all: Strider[];
  readonly range: Range;
  /** A bill or a foot breaks the water. Strength 0..1. */
  onRipple: (x: number, z: number, strength: number) => void = () => {};
  onDrip: (at: { x: number; y: number; z: number }, strength: number) => void = () => {};
  private readonly rnd = random(CONFIG.world.seed + 401);
  private centre: Spot;
  private move = 50;
  private next = S.callEvery[0] * 0.4;
  private answers: { from: Strider; after: number }[] = [];
  private bedtime = false;

  constructor(land: Land, level: WaterLevel, obstacles: readonly { x: number; z: number; r: number; roots?: number }[], home: Home = S.home) {
    const range = this.range = new Range(land, level, home, obstacles.map((o) => ({ x: o.x, z: o.z, r: o.roots ?? o.r })), S.needs);
    this.centre = this.choose(home);
    const taken: Spot[] = [];
    this.all = S.size.map((size, i) => {
      const at = range.pick(this.rnd, this.centre, 1, 9, (p) => this.shallow(p) - Math.max(0, 3.5 - Math.min(9, ...taken.map((t) => apart(t, p)))) * 2, 40) ?? range.nearest(this.centre, 30) ?? home;
      taken.push(at);
      const s = new Strider(range, at, this.rnd() * Math.PI * 2, size, i, this.rnd);
      const wet = (p: { x: number; y: number; z: number }, strength: number) => { this.onRipple(p.x, p.z, strength); this.onDrip(p, strength); };
      s.onSip = (p) => wet(p, 0.22);
      s.walker.onStep = (foot, lifted) => { if (range.depth(foot.x, foot.z) > 0.03) wet(foot, lifted ? 0.16 : 0.3); };
      return s;
    });
  }

  private shallow(p: Spot): number { const d = this.range.depth(p.x, p.z); return smooth(0.01, 0.1, d) * (1 + smooth(0.55, 0.25, d)); }
  private choose(near: Spot): Spot { return this.range.anywhere(this.rnd, (p) => this.shallow(p) - Math.abs(apart(p, near) - 14) * 0.05, 40); }

  /** Without an `hour` it is always day for them. */
  update(dt: number, visitor: Visitor, hour = 12): void {
    const night = during(hour, N.hours);
    // The first one that wakes begins to sing.
    if (this.bedtime && !night) this.next = 13;
    this.bedtime = night;
    if ((this.move -= dt) < 0 && !night) { this.move = 55 + this.rnd() * 60; this.centre = this.choose(this.centre); }
    for (const s of this.all) s.update(dt, visitor, this.all, this.centre, night);
    this.next -= dt;
    for (let i = this.answers.length - 1; i >= 0; i--) {
      const a = this.answers[i];
      if ((a.after -= dt) > 0) continue;
      if (a.from.atEase) a.from.call('answer', 3 + this.rnd());
      else if (a.after > -4) continue; // still busy: wait a moment, then let it go
      this.answers.splice(i, 1);
    }
    if (this.next > 0) return;
    const free = this.all.filter((s) => s.atEase && s.mood !== 'sleep');
    if (night) { this.next = 6; return; }
    if (free.length) this.sing(free[Math.floor(this.rnd() * free.length)]);
    else this.next = 3;
  }

  /** Something in the distance that they lift their heads for. */
  heed(at: { x: number; y: number; z: number }, seconds: number): void { for (const s of this.all) if (this.rnd() < 0.85) s.heed(at, seconds + this.rnd() * 2); }

  /** One begins, the others fall in, one after the other. */
  sing(who: Strider): void {
    const seconds = 4.4 + this.rnd() * 1.4;
    who.call('song', seconds);
    this.answers = this.all.filter((s) => s !== who).map((from, i) => ({ from, after: seconds * 0.6 + 1 + i * 2.1 + this.rnd() }));
    this.next = S.callEvery[0] + this.rnd() * (S.callEvery[1] - S.callEvery[0]);
  }

  /** The one that is closest to the player, and free to sing. Or any, if nobody is. */
  singer(visitor: Visitor): Strider {
    const far = (s: Strider) => apart(s, visitor) + (s.atEase ? 0 : 100);
    return this.all.reduce((a, b) => (far(b) < far(a) ? b : a));
  }

  /** Someone sings the song of the forest for so many seconds. `together`: and the others with them. Nobody calls in between. */
  recite(who: Strider, seconds: number, together: boolean): void {
    for (const s of this.all) if (s === who || (together && s.atEase)) s.call('song', seconds, true);
    this.answers = [];
    this.next = Math.max(this.next, seconds + 40);
  }

  /** The player hums: heads go up, and the nearest one sings back. */
  hear(visitor: Visitor): void {
    const near = this.all.filter((s) => s.atEase && apart(s, visitor) < S.hears * (s.mood === 'sleep' ? 0.5 : 1)).sort((a, b) => apart(a, visitor) - apart(b, visitor));
    if (this.answers.length) return;
    this.answers = near.slice(0, 2).map((from, i) => ({ from, after: 1.6 + i * 2.6 + this.rnd() }));
    if (near.length) this.next = Math.max(this.next, 16);
  }

  /** Legs the player can't walk through. There is room between them. */
  *bodies(): Generator<{ x: number; z: number; r: number }> {
    for (const s of this.all) for (let i = 0; i < 4; i++) if (s.walker.stands(i)) yield { x: s.walker.feet[i].x, z: s.walker.feet[i].z, r: 0.12 };
  }
}
