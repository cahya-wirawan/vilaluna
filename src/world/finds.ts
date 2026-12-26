// Small hidden places. Only the young grazer knows where they are, and it scrapes them free for a friend. No browser code, so
// tools/test-finds.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import type { Spot } from '../wildlife/paths.ts';

const F = CONFIG.finds;
type Place = { x: number; y: number; z: number };

export const FINDS = ['moths', 'grove', 'star', 'flower', 'bed', 'print', 'breath'] as const;
export type FindName = (typeof FINDS)[number];
export const FIND_TITLES: Readonly<Record<FindName, string>> = {
  moths: 'The sleepers under the moss', grove: 'The smallest forest', star: 'A piece of a star', flower: 'The flower for two', bed: 'The old resting place', print: 'Somebody\'s footprint', breath: 'Where the ground breathes',
};
/** open: it has just been scraped free. two: the flower opens because both are there. shy: it closes below a hand. shut: a hand on it while it is closed. */
export type Why = 'open' | 'hand' | 'hum' | 'sit' | 'two' | 'shy' | 'shut';

export interface Find extends Spot {
  readonly name: FindName;
  readonly title: string;
  /** Height of the ground there. */
  readonly y: number;
  /** Half of its width. */
  readonly r: number;
  /** 0 below the moss, 1 free. */
  open: number;
  /** 0 asleep, 1 awake. For the flower: how far it is open. */
  stir: number;
  /** Seconds since it has woken up. */
  age: number;
  /** Seconds that it stays awake. */
  left: number;
  /** Seconds in which somebody has been there as it likes it. */
  company: number;
  /** Seconds until that counts again. */
  rest: number;
  /** Where it is in a slow round: how far the star has turned, or the breath of the ground. In radians. */
  turn: number;
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export class Finds {
  readonly all: readonly Find[];
  /** Those that are free, by name. */
  readonly known = new Set<FindName>();
  /** One of them is free for the first time. */
  onFound: (find: Find) => void = () => {};
  /** One of them wakes up, or answers in another way. */
  onAnswer: (find: Find, why: Why) => void = () => {};
  private idle = 0;

  constructor(height: (x: number, z: number) => number) {
    this.all = FINDS.map((name) => { const [x, z, r] = F.at[name]; return { name, title: FIND_TITLES[name], x, z, r, y: height(x, z), open: 0, stir: 0, age: 0, left: 0, company: 0, rest: 0, turn: 0 }; });
  }

  /** Those that nobody but the young grazer knows. */
  get left(): Find[] { return this.all.filter((f) => !this.known.has(f.name)); }

  of(name: string): Find | undefined { return this.all.find((f) => f.name === name); }

  /** What an earlier visit has left free, and nothing else. */
  restore(names: readonly string[]): void {
    this.known.clear();
    for (const f of this.all) {
      const free = names.includes(f.name);
      if (free) this.known.add(f.name);
      Object.assign(f, { open: free ? 1 : 0, stir: 0, age: 0, left: 0, company: 0, rest: 0 });
    }
  }

  /** The young grazer scrapes. `share`: how far it has come, 0..1. */
  scrape(name: string, share: number): void {
    const f = this.of(name);
    if (!f || this.known.has(f.name)) return;
    this.idle = 0;
    f.open = Math.max(f.open, Math.min(1, share));
    if (f.open === 1) this.free(f);
  }

  private free(f: Find): void {
    f.open = 1;
    this.known.add(f.name);
    this.onFound(f);
    if (f.name !== 'flower') this.wake(f, 'open');
  }

  private wake(f: Find, why: Why): void {
    // Whoever is awake already only stays so for longer.
    if (f.left <= 0 || f.stir < 0.5) f.age = 0;
    f.left = F.awake[f.name];
    this.onAnswer(f, why);
  }

  /** A hand on one of them. */
  touch(f: Find): void {
    if (f.name !== 'flower') return this.wake(f, 'hand');
    if (f.stir < 0.4) return this.onAnswer(f, 'shut');
    f.rest = F.pair.shy;
    this.onAnswer(f, 'shy');
  }

  /** Somebody hums. */
  hear(at: Visitor): void {
    if (at.level !== 'land') return;
    for (const f of this.all) if (f.name !== 'flower' && this.known.has(f.name) && apart(f, at) < F.hears) this.wake(f, 'hum');
  }

  /** The one that a hand would touch on a look along `ahead`, and how far away it is. `solid`: distance to the first solid thing there. */
  find(eye: Place, ahead: Place, solid: number): { find: Find; far: number } | null {
    for (const f of this.all) {
      if (!this.known.has(f.name)) continue;
      const dx = f.x - eye.x, dz = f.z - eye.z, high = F.high[f.name];
      if (Math.hypot(dx, dz) > F.reach + f.r) continue;
      if (f.name === 'flower') {
        const dy = f.y + high - eye.y, along = dx * ahead.x + dy * ahead.y + dz * ahead.z;
        if (along > 0.2 && along < F.reach && along < solid + 0.5 && dx * dx + dy * dy + dz * dz - along * along < 0.3 ** 2) return { find: f, far: along };
        continue;
      }
      // The others lie flat: where the look meets the ground, or a little above it.
      if (ahead.y > -0.08) continue;
      const far = (f.y + high * 0.5 - eye.y) / ahead.y;
      if (far > 0.3 && far < F.reach + 0.6 && far < solid + 0.4 && Math.hypot(eye.x + ahead.x * far - f.x, eye.z + ahead.z * far - f.z) < f.r * 0.85) return { find: f, far };
    }
    return null;
  }

  /** Whether something is hidden, or lies open, so close that nothing should be planted there. */
  covers(at: Spot): boolean { return this.all.some((f) => apart(f, at) < f.r + F.keep); }

  /** `friend`: the young grazer, if it is one. */
  update(dt: number, visitor: Visitor, friend: Spot | null): void {
    this.idle += dt;
    for (const f of this.all) {
      // Once begun, the moss gives way by itself.
      if (f.open > 0 && f.open < 1 && this.idle > 1.2) { f.open = Math.min(1, f.open + dt / 2); if (f.open === 1) this.free(f); }
      if (!this.known.has(f.name)) continue;
      const away = visitor.level === 'land' ? apart(f, visitor) : Infinity;
      f.rest -= dt;
      f.age += dt;
      if (f.name === 'flower') this.pair(f, dt, visitor, away, friend);
      else {
        if (f.name === 'bed') this.sat(f, dt, visitor, away);
        f.left -= dt;
        f.stir = f.left > 0 ? Math.min(1, f.stir + dt / F.wakes) : Math.max(0, f.stir - dt / F.sleeps);
      }
      if (f.name === 'breath') f.turn = (f.turn + (dt * 6.2832) / (F.breath.seconds + (F.breath.awake - F.breath.seconds) * f.stir)) % 6.2832;
      else f.turn = (f.turn + dt * f.stir * 0.9) % 6.2832;
    }
  }

  /** The flower opens for two, and only when nobody is in a hurry. */
  private pair(f: Find, dt: number, visitor: Visitor, away: number, friend: Spot | null): void {
    const P = F.pair, close = friend ? apart(f, friend) : Infinity, was = f.left > 0;
    if (f.rest > 0 || away > P.leaves || close > P.leaves) { f.left = 0; f.company = 0; }
    else if (away < P.player && close < P.friend && visitor.speed < 0.5) { if ((f.company += dt) > P.seconds) f.left = 1; }
    if (f.left > 0 && !was) { f.age = 0; this.onAnswer(f, 'two'); }
    f.stir = Math.min(1, Math.max(0, f.stir + (f.left > 0 ? dt / P.opens : -dt / (f.rest > 0 ? 1.2 : P.opens))));
  }

  private sat(f: Find, dt: number, visitor: Visitor, away: number): void {
    f.company = visitor.sitting && away < F.rest.within ? f.company + dt : 0;
    if (f.company < F.rest.seconds || f.rest > 0) return;
    f.rest = F.rest.again;
    this.wake(f, 'sit');
  }
}
