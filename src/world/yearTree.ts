// The tree of the year. It answers a hand, a hum and quiet company in another way in each season, and whoever has seen all four
// of its faces may turn the year on. No browser code, so tools/test-seasons.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from '../wildlife/calm.ts';
import { isSeason, SEASONS, type Season } from './seasons.ts';

const T = CONFIG.seasons.tree;
type Place = { x: number; y: number; z: number };
export type YearWhy = 'hand' | 'hum' | 'company';

export class YearTree {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** What it carries in each season, in the order in which their turn comes. */
  readonly items: Readonly<Record<Season, readonly Place[]>>;
  /** Seasons in which somebody has woken it. */
  readonly known = new Set<Season>();
  /** 0 asleep, 1 awake, and seconds since it woke up. */
  stir = 0;
  age = 1e3;
  /** The face that it shows. */
  season: Season = 'green';
  /** It wakes in a season in which nobody has woken it before. */
  onFound: (season: Season) => void = () => {};
  /** It wakes. */
  onAnswer: (season: Season, why: YearWhy) => void = () => {};
  /** The turn of one of the things that hang in it has come. `loud`: 1 for those that somebody has woken, less for a breath of wind. */
  onNote: (season: Season, index: number, at: Place, loud: number) => void = () => {};
  /** Somebody who knows all four of its faces keeps a hand on it. */
  onTurn: () => void = () => {};
  private left = 0;
  private company = 0;
  private rested = 0;
  private idle: number = T.breath[1];
  private next = Infinity;

  constructor(y: number, items: Record<Season, readonly (readonly [number, number, number])[]>) {
    [this.x, this.z] = T.at;
    this.y = y;
    const placed = (list: readonly (readonly [number, number, number])[]) => list.map(([x, up, z]) => ({ x: this.x + x, y: y + up, z: this.z + z }));
    this.items = { green: placed(items.green), seeds: placed(items.seeds), frost: placed(items.frost), buds: placed(items.buds) };
  }

  /** Somebody knows all four of its faces. */
  get whole(): boolean { return SEASONS.every((s) => this.known.has(s)); }

  /** A hand on it now turns the year on. */
  get ready(): boolean { return this.whole && this.left > 0 && this.age > T.turnAfter; }

  restore(names: readonly string[]): void {
    this.known.clear();
    for (const n of names) if (isSeason(n)) this.known.add(n);
    this.left = this.stir = this.company = this.rested = 0;
    this.age = 1e3;
    this.next = Infinity;
  }

  private wake(why: YearWhy): void {
    // Whoever is awake already only stays so for longer.
    if (this.left <= 0 || this.age > T.round[this.season]) { this.age = 0; this.next = 0; }
    this.left = T.awake;
    const first = !this.known.has(this.season);
    this.known.add(this.season);
    this.onAnswer(this.season, why);
    if (first) this.onFound(this.season);
  }

  /** A hand on it. */
  touch(): void {
    if (this.ready) { this.left = 0; this.next = Infinity; this.onTurn(); }
    else this.wake('hand');
  }

  /** Somebody hums. */
  hear(at: Visitor): void {
    if (at.level === 'land' && Math.hypot(at.x - this.x, at.z - this.z) < T.hears) this.wake('hum');
  }

  /** How far away a hand would touch it on a look along `ahead`, or null. `solid`: distance to the first solid thing there. */
  find(eye: Place, ahead: Place, solid: number): number | null {
    const dx = this.x + T.lean - eye.x, dz = this.z - eye.z;
    if (Math.hypot(dx, dz) > T.reach + T.wide) return null;
    // The trunk, the crown above it, and all that hangs from it.
    const flat = Math.hypot(ahead.x, ahead.z);
    if (flat < 0.05) return null;
    const along = (dx * ahead.x + dz * ahead.z) / (flat * flat), off = Math.abs(dx * ahead.z - dz * ahead.x) / flat, up = eye.y + ahead.y * along - this.y, wide = up < 0.9 ? 0.3 : T.wide;
    if (along < 0.1 || off > wide || up < 0.05 || up > T.high) return null;
    const far = Math.max(0.3, along - Math.sqrt(Math.max(0, wide * wide - off * off)) / flat);
    return far < T.reach && far < solid + 0.5 ? far : null;
  }

  /** `season`: the one that there is most of. `gust`: how hard the wind blows here, 0..1. */
  update(dt: number, visitor: Visitor, season: Season, gust: number): void {
    if (season !== this.season) { this.season = season; this.left = 0; this.next = Infinity; }
    const away = visitor.level === 'land' ? Math.hypot(visitor.x - this.x, visitor.z - this.z) : Infinity, items = this.items[season], round = T.round[season];
    // Somebody who sits down below it, or stands there without a move, wakes it as well.
    this.rested -= dt;
    this.company = away < T.company.within && visitor.calm > 0.9 ? this.company + dt : 0;
    if (this.company > T.company.seconds && this.rested <= 0 && this.left <= 0) { this.rested = T.company.again; this.wake('company'); }
    this.age += dt;
    this.left -= dt;
    this.stir = this.left > 0 ? Math.min(1, this.stir + dt / T.wakes) : Math.max(0, this.stir - dt / T.sleeps);
    while (this.next < items.length && this.age >= (this.next / items.length) * round) { this.onNote(season, this.next, items[this.next], 1); this.next++; }
    // A breath of wind lets one of them sound now and then. It can be heard before the tree can be seen.
    if (away > T.heard || this.left > 0 || season === 'buds') return;
    if ((this.idle -= dt * (0.5 + gust)) > 0) return;
    const i = Math.floor(this.rnd() * items.length);
    this.idle = T.breath[0] + (T.breath[1] - T.breath[0]) * this.rnd();
    this.onNote(season, i, items[i], 0.25 + 0.2 * gust);
  }

  private seed = 7;
  private rnd(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
}
