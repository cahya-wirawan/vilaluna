// The grazers together: where they live, the calls that pass between them, and the young one.
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { Banks, Beds, type Canopy } from './beds.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Rhythm, type Sky } from './daily.ts';
import { apart } from './easing.ts';
import { Grazer } from './grazer.ts';
import type { Paths, Spot } from './paths.ts';
import { LittleGrazer } from './littleGrazer.ts';
import type { WaterLevel } from './range.ts';
import { YoungGrazer } from './youngGrazer.ts';

const G = CONFIG.wildlife.grazers;

/** What they need to live by the hours of the day: trees to be under, plants that are in the way there, and water. */
export interface Habitat { trees: Canopy[]; bushes: readonly Spot[]; level: WaterLevel }

export class Herd {
  /** The two grown ones, the bold one first. */
  readonly all: [Grazer, Grazer];
  /** Child of the bold one. */
  readonly young: YoungGrazer | null = null;
  /** The next child, which comes when the young one has grown up. It is there from the start, but nobody sees it before `here`. */
  readonly little: LittleGrazer | null = null;
  /** What they do at which hour. Without a habitat every hour is like any other. */
  readonly rhythm: Rhythm | null = null;
  /** Lips touch the water, or drops fall from them. Strength 0..1. */
  onRipple: (x: number, z: number, strength: number) => void = () => {};
  onDrip: (at: { x: number; y: number; z: number }, strength: number) => void = () => {};
  /** Drops fly off somebody's back, that far above the ground. */
  onSpray: (at: { x: number; y: number; z: number }, high: number) => void = () => {};
  private readonly rnd = random(CONFIG.world.seed + 17);
  /** The middle of the ground they like best at the moment. */
  private readonly home = { x: G.home.x, z: G.home.z };
  private next = G.humEvery[0] * 0.5;
  /** Seconds until the little one tries what it has just heard. */
  private echo = Infinity;
  /** Who still has to answer, and when. */
  private answer: { from: Grazer; after: number } | null = null;

  /** `everywhere`: ways for someone small, all over the land. Without them there is no young one. */
  constructor(land: Land, paths: Paths, everywhere?: Paths, habitat?: Habitat) {
    this.all = G.start.map((s, i) => {
      const at = paths.nearest(s, G.home, 14) ?? s;
      return new Grazer(land, paths, { ...at, yaw: (s.yawDeg * Math.PI) / 180 }, G.size[i], i === 0, this.rnd);
    }) as [Grazer, Grazer];
    if (!everywhere) return;
    const m = this.all[0], at = everywhere.nearest({ x: m.x + 2.4, z: m.z + 1.6 }, m, 8) ?? m;
    this.young = new YoungGrazer(land, everywhere, { x: at.x, z: at.z, yaw: m.walker.yaw }, random(CONFIG.world.seed + 23));
    this.little = new LittleGrazer(land, everywhere, { x: at.x, z: at.z, yaw: m.walker.yaw }, random(CONFIG.world.seed + 53));
    if (habitat) this.rhythm = new Rhythm({ beds: new Beds(land, paths, habitat.trees, habitat.bushes), banks: new Banks(land, habitat.level) }, paths, everywhere, this.all, this.young, this.little, random(CONFIG.world.seed + 29));
    for (const g of this.cast) {
      g.onSip = (at, strength) => { this.onRipple(at.x, at.z, strength); this.onDrip(at, strength); };
      g.onSpray = (at, high) => this.onSpray(at, high);
    }
  }

  /** All of them, the smallest last. */
  get everyone(): readonly Grazer[] { return this.little?.here ? this.cast : this.cast.slice(0, 3); }
  /** And whoever is still to be born. */
  get cast(): readonly Grazer[] { return this.young && this.little ? [...this.all, this.young, this.little] : this.all; }

  /** `friend`: the player as the young one sees them, who also knows when they are up on the bridge. `flyer`: somebody large in the air. */
  update(dt: number, visitor: Visitor, friend = visitor, sky: Sky | null = null, flyer: { x: number; y: number; z: number } | null = null): void {
    const [a, b] = this.all;
    if (sky) this.rhythm?.update(dt, sky, visitor);
    if (flyer) this.rhythm?.passing(dt, flyer);
    const drift = 1 - Math.exp(-dt / G.home.driftSeconds);
    this.home.x += (visitor.x - this.home.x) * drift;
    this.home.z += (visitor.z - this.home.z) * drift;
    const { young } = this, little = this.little?.here ? this.little : null, small = [young, little].filter((g) => g !== null);
    a.update(dt, visitor, b, this.home, small);
    b.update(dt, visitor, a, this.home, small);
    young?.live(dt, friend, a, this.all, null, little ? [little] : []);
    if (young && little) little.accompany(dt, friend, young, [a, b, young]);
    if (young && (this.echo -= dt) < 0) { this.echo = Infinity; if (little?.atEase && apart(young, little) < 14) little.sing1(0, 1 + this.rnd() * 0.6); }
    // Asleep, at the water and on the way to somewhere they are silent, unless somebody hums to them.
    if (this.all.some((g) => g.errand && !(g.there && g.mood === 'shelter'))) this.next = Math.max(this.next, 14); else this.next -= dt;
    if (this.answer) {
      this.answer.after -= dt;
      if (this.answer.after > 0) return;
      if (this.answer.from.atEase) { this.answer.from.hum(true); this.joinIn(); }
      else if (this.answer.after > -4) return; // still busy: wait a moment, then let it go
      this.answer = null;
      return;
    }
    if (this.next > 0) return;
    this.call(this.rnd() < 0.5 ? a : b);
  }

  /** Once the young one has grown up it has a voice in the calls of the grown ones. And somebody small tries to do the same. */
  private joinIn(): void {
    const { young } = this;
    if (!young?.grownUp || young.humming || apart(young, this.all[0]) > 45) return;
    const wait = 3.4 + this.rnd() * 1.5, seconds = 3 + this.rnd();
    young.sing1(wait, seconds);
    this.echo = wait + seconds + 0.8;
  }

  /** The grown one that is closest to the player, and free to sing. Or any, if nobody is. */
  singer(visitor: Visitor): Grazer {
    const far = (g: Grazer) => Math.hypot(g.x - visitor.x, g.z - visitor.z) + (g.atEase ? 0 : 100), [a, b] = this.all;
    return far(a) <= far(b) ? a : b;
  }

  /** Someone sings the song of the forest for so many seconds. `together`: and the others with them. Nobody calls in between. */
  recite(who: Grazer, seconds: number, together: boolean): void {
    who.hum(false, seconds, true);
    if (together) {
      for (const g of this.all) if (g !== who && g.atEase) g.hum(false, seconds, true);
      this.young?.join(seconds);
      if (this.little?.here && this.little.awakening === null) this.little.join(seconds);
    }
    this.answer = null;
    this.next = Math.max(this.next, seconds + 40);
  }

  /** The player hums. Whoever is near enough, and not busy, hums back. `hushed`: they sing something that everybody listens to. */
  hear(visitor: Visitor, friend = visitor, hushed = false): void {
    this.young?.hear(friend, hushed);
    if (this.little?.here) { this.little.turnTo(friend); this.little.hear(friend, hushed); }
    if (hushed) return;
    const near = this.all.filter((g) => g.atEase && Math.hypot(g.x - visitor.x, g.z - visitor.z) < G.hears * (g.drowsy > 0.5 ? 0.5 : 1)).sort((a, b) => Math.hypot(a.x - visitor.x, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.z - visitor.z));
    if (!near.length || this.answer) return;
    this.answer = { from: near[0], after: 2.2 + this.rnd() * 1.4 };
    this.next = Math.max(this.next, 18);
  }

  /** Somebody sits where one of them used to sleep. Wherever they are now, they call, and the other one answers. */
  remember(): void {
    if (!this.answer) this.next = Math.min(this.next, 3);
  }

  /** The player puts out a hand. Someone welcome is answered with a hum, and the other one joins in. */
  touch(who: Grazer, visitor: Visitor): boolean {
    if (who === this.young) return this.young.touched(visitor);
    if (who === this.little) { this.little.turnTo(visitor); return this.little.touched(visitor); }
    const other = who === this.all[0] ? this.all[1] : this.all[0];
    if (!who.touched(visitor, other)) return false;
    this.answer = { from: other, after: 6.5 + this.rnd() };
    this.next = Math.max(this.next, 20);
    return true;
  }

  /** One of them hums, and the other will answer. */
  call(who: Grazer): boolean {
    if (!who.atEase) { this.next = 3; return false; }
    const seconds = 5 + this.rnd() * 2, [from, to] = G.humEvery;
    who.hum(false, seconds);
    this.answer = { from: who === this.all[0] ? this.all[1] : this.all[0], after: seconds + 1.9 + this.rnd() * 1.2 };
    this.next = from + this.rnd() * (to - from);
    return true;
  }
}
