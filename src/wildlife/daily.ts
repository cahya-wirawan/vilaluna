// What the hours of a day mean for the grazers: they sleep close together under a tree, go to drink in the morning, and wait
// under the leaves while it rains. No browser code, so tools/test-daily.ts can run it.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Banks, Beds, Berth, Canopy, Nest, Party } from './beds.ts';
import type { Visitor } from './calm.ts';
import { apart } from './easing.ts';
import type { Errand, Grazer } from './grazer.ts';
import type { Paths, Spot } from './paths.ts';
import type { LittleGrazer } from './littleGrazer.ts';
import type { YoungGrazer } from './youngGrazer.ts';

const D = CONFIG.wildlife.daily, G = CONFIG.wildlife.grazers;

/** What animals can tell about the sky. */
export interface Sky { hour: number; /** How hard it rains, 0..1. */ rain: number }

/** Whether an hour lies between two others, also around midnight. */
export const during = (hour: number, [from, to]: readonly number[]): boolean => (from < to ? hour >= from && hour < to : hour >= from || hour < to);
/** Hours from one time to another, the short way round. */
const between = (a: number, b: number) => Math.abs(((b - a + 36) % 24) - 12);

export class Rhythm {
  /** Where they sleep, or wait for the end of the rain. They like to come back to it. */
  nest: Nest | null = null;
  phase: 'roam' | 'sleep' | 'shelter' = 'roam';
  /** Where they spend the night when they have something to watch over. */
  vigil: Nest | null = null;
  /** What they watch over is about to happen: they stay where they lie, awake. */
  watching: { x: number; y: number; z: number } | null = null;
  private readonly beds: Beds;
  private readonly banks: Banks;
  private readonly paths: Paths;
  private readonly small: Paths;
  private readonly all: readonly [Grazer, Grazer];
  private readonly young: YoungGrazer;
  private readonly smallest: LittleGrazer;
  private readonly rnd: () => number;
  /** Where they always sleep. */
  private home: Nest | null = null;
  /** What happens in a moment. */
  private later: { after: number; run: () => void }[] = [];
  private thirsty = false;
  private banksAt: [Berth, Berth] | null = null;
  /** Who has not been to the water yet. */
  private mateDrinks = false;
  private childDrinks = false;
  private littleDrinks = false;
  private childAt: Berth | null = null;
  private wait = 0;
  private slow = 0;
  private flown = 0;
  private hour: number | null = null;

  constructor(places: { beds: Beds; banks: Banks }, paths: Paths, small: Paths, all: readonly [Grazer, Grazer], young: YoungGrazer, little: LittleGrazer, rnd: () => number) {
    this.beds = places.beds; this.banks = places.banks; this.paths = paths; this.small = small; this.all = all; this.young = young; this.smallest = little; this.rnd = rnd;
  }

  /** The little one, once it is there and on its feet. */
  private get little(): LittleGrazer | null { const l = this.smallest; return l.here && l.awakening === null ? l : null; }
  private get party(): Party { return { young: this.young.size, little: this.little?.size ?? 0 }; }
  /** Everybody, the smallest last. */
  private get folk(): Grazer[] { return [...this.all, this.young, ...(this.little ? [this.little] : [])]; }

  /** Both of the grown ones lie there and sleep. */
  get quiet(): boolean { return this.all.every((g) => g.bedded && g.low > 0.3); }

  update(dt: number, sky: Sky, visitor: Visitor): void {
    const [a, b] = this.all, { young } = this, night = during(sky.hour, D.night), before = this.hour;
    this.hour = sky.hour;
    // The first moment, or another hour all at once: they have been there for a while, unless somebody would see them jump.
    if (before === null || (between(before, sky.hour) > 0.6 && this.all.every((g) => apart(g, visitor) > 30))) return this.settle(sky, visitor);
    for (const l of [...this.later]) if ((l.after -= dt) <= 0) { this.later.splice(this.later.indexOf(l), 1); l.run(); }
    this.wait -= dt;
    this.slow += dt;
    for (const g of this.all) g.thirsty = this.thirsty && g.errand === null;
    if (this.phase === 'sleep') {
      if (this.watching && this.nest === this.vigil) { for (const g of this.folk) if (g.there) g.heed(this.watching, 3); return; }
      if (!night) return this.wake();
      this.unseen(visitor);
      if (!b.errand && this.nest === this.vigil && (a.there || this.slow > 240)) b.send(this.errand('sleep', 1));
      // The young one comes after them, and the little one last.
      if (!young.errand && a.low > 0.3 && (b.low > 0.3 || this.slow > 100)) young.send(this.errand('sleep', 2));
      else if (this.little && !this.little.errand && this.nest!.berths[3] && young.errand && (young.low > 0.3 || this.slow > 130)) this.little.send(this.errand('sleep', 3));
      return;
    }
    if (this.phase === 'shelter') {
      if (night) { this.phase = 'sleep'; this.slow = 0; a.send(this.errand('sleep', 0)); b.send(this.errand('sleep', 1)); if (young.errand) young.send(this.errand('sleep', 2)); if (this.little?.errand) this.little.send(this.errand('sleep', 3)); }
      else if (sky.rain < D.rain[1]) this.leave();
      else if (!young.errand && a.there && (b.there || this.slow > 60)) young.send(this.errand('shelter', 2));
      else if (this.little && !this.little.errand && this.nest!.berths[3] && young.errand && (young.there || this.slow > 80)) this.little.send(this.errand('shelter', 3));
      return;
    }
    if (this.wait > 0) return;
    if (night) this.gather('sleep', visitor);
    else if (sky.rain > D.rain[0] && this.all.every((g) => !g.errand && g.atEase)) this.gather('shelter', visitor);
    else if (this.thirsty) this.quench(sky.hour);
  }

  private errand(what: Errand['what'], who: number): Errand { return { what, at: this.nest!.berths[who] }; }

  /** One after the other goes to a place under a tree. */
  private gather(what: 'sleep' | 'shelter', visitor: Visitor): void {
    const [a, b] = this.all, near = this.paths.nearest(a, a, 5), watch = what === 'sleep' ? this.vigil : null, nest = watch ?? (near && this.beds.find(near, what === 'sleep' ? D.nest.reach : D.nest.shelter, what === 'sleep' ? this.home : this.nest, (p) => apart(p, visitor) < 4.5, this.party));
    if (!nest) { this.wait = 14; return; }
    this.nest = nest;
    if (what === 'sleep' && !watch) this.home = nest;
    this.phase = what;
    this.slow = 0;
    this.thirsty = false;
    // To something in the open they come from all sides, so one of them goes first, see `update`.
    this.later = watch ? [] : [{ after: what === 'sleep' ? 5 : 2.5, run: () => b.send(this.errand(what, 1)) }];
    a.send(this.errand(what, 0));
  }

  /** The young one is up first. Its mother looks after it, and gets up as well. */
  private wake(): void {
    const [a, b] = this.all, { young } = this, [first, second] = D.wakes;
    this.phase = 'roam';
    this.thirsty = this.childDrinks = this.littleDrinks = true;
    this.banksAt = this.childAt = null;
    this.wait = first + second + 4;
    if (young.there) a.heed(young, first);
    young.send(null);
    this.later = [{ after: 3, run: () => this.little?.send(null) }, { after: first, run: () => a.send(null) }, { after: first + second, run: () => b.send(null) }];
  }

  private leave(): void {
    const [a, b] = this.all;
    this.phase = 'roam';
    this.wait = 6;
    a.send(null);
    this.later = [{ after: 3.1, run: () => this.young.send(null) }, { after: 5.2, run: () => this.little?.send(null) }, { after: 9, run: () => b.send(null) }];
  }

  /** To the water. The bold one leads, the other one comes when it is ready, and the young one stays close to its mother. */
  private quench(hour: number): void {
    const [a, b] = this.all, { young } = this;
    if (!during(hour, [D.night[1], D.drinkUntil])) { this.thirsty = false; this.banksAt = null; return; }
    if (!this.banksAt) {
      if (!a.willing) return;
      const near = this.paths.nearest(a, a, 5);
      this.banksAt = near && this.banks.pair(near, G.size, this.paths);
      if (!this.banksAt) { this.thirsty = false; return; }
      this.mateDrinks = true;
      a.send({ what: 'drink', at: this.banksAt[0] });
      return;
    }
    if (this.mateDrinks) { if (b.willing) { this.mateDrinks = false; b.send({ what: 'drink', at: this.banksAt[1] }); } return; }
    const { little } = this;
    if (little && !this.childDrinks && this.littleDrinks && a.there && (!young.errand || young.there)) {
      this.littleDrinks = false;
      const at = apart(little, a) < D.drink.child ? this.banks.beside(this.banksAt[0], [...this.banksAt, ...(this.childAt ? [this.childAt] : [])], little.size, this.small) : null;
      if (at) little.send({ what: 'drink', at });
      return;
    }
    if (!a.there || !this.childDrinks) { if (!a.errand && !b.errand) this.thirsty = false; return; }
    this.childDrinks = false;
    // Not if it is far away with somebody else.
    const at = apart(young, a) < D.drink.child ? this.banks.beside(this.banksAt[0], this.banksAt, young.size, this.small) : null;
    if (at) young.send({ what: 'drink', at: (this.childAt = at) });
  }

  /** Far away from everybody nobody has to walk. */
  private unseen(visitor: Visitor): void {
    for (const g of this.all) if (g.errand && !g.there && apart(g, g.errand.at) > 12 && apart(g, visitor) > 80 && apart(g.errand.at, visitor) > 80 && this.folk.every((o) => o === g || apart(o, g.errand!.at) > 2.8)) g.appear(g.errand);
  }

  /** Puts everybody where they would be at this hour. Only while nobody looks. */
  settle(sky: Sky, visitor: Spot): void {
    const [a, b] = this.all, { young } = this, near = this.paths.nearest(a, a, 5);
    this.hour = sky.hour;
    this.later = [];
    this.wait = 0;
    this.banksAt = null;
    this.childAt = null;
    this.thirsty = this.childDrinks = this.littleDrinks = during(sky.hour, [D.night[1], D.night[1] + 2]);
    const { little } = this, nest = during(sky.hour, D.night) ? this.vigil ?? (near && this.beds.find(near, D.nest.reach, this.home, (p) => apart(p, visitor) < 4.5, this.party)) : null;
    if (!nest) {
      this.phase = 'roam';
      for (const g of this.folk) g.free();
      return;
    }
    this.nest = nest;
    if (nest !== this.vigil) this.home = nest;
    this.phase = 'sleep';
    this.slow = 0;
    a.appear(this.errand('sleep', 0));
    b.appear(this.errand('sleep', 1));
    if (young.doing === 'home' || young.doing === 'errand') young.appear(this.errand('sleep', 2)); else young.send(this.errand('sleep', 2));
    if (!little || !nest.berths[3]) return;
    if (young.there && (little.doing === 'home' || little.doing === 'errand' || little.doing === 'follow')) little.appear(this.errand('sleep', 3)); else little.send(this.errand('sleep', 3));
  }

  /** A tree has been planted, or is `gone`. Nobody lies where a trunk has grown, or under a tree that isn't there any more. */
  changed(tree: Canopy, gone: boolean): void {
    const { nest } = this;
    if (gone && this.home?.tree === tree) this.home = null;
    if (!nest || (gone ? nest.tree !== tree : nest.berths.every((b) => apart(b, tree) > tree.trunk + 2.6))) return;
    this.nest = null;
    if (this.phase === 'roam') return;
    this.phase = 'roam';
    this.wait = 12;
    this.later = [];
    for (const g of this.folk) g.send(null);
  }

  /** Something in the sky that they look at, each of them a moment later than the one before. */
  heed(at: { x: number; y: number; z: number }, seconds = D.heed.seconds): void {
    this.folk.forEach((g, i) => { if (this.rnd() < 0.85) this.later.push({ after: 0.15 + i * 0.35 + this.rnd() * 0.5, run: () => g.heed(at, seconds + this.rnd() * 2) }); });
  }

  /** Somebody large flies by. */
  passing(dt: number, flyer: { x: number; y: number; z: number }): void {
    if ((this.flown -= dt) > 0 || !this.all.some((g) => apart(g, flyer) < D.heed.within)) return;
    this.flown = D.heed.rests;
    this.heed(flyer, D.heed.seconds + 2);
  }
}

/** Now and then a moth sits down on the nose of somebody who sleeps, until the sleeper blinks and it flies on. */
export class NoseMoth {
  /** Whom it visits. */
  who: Grazer | null = null;
  private left = 0;
  private lands = false;
  private wait = 14;
  /** Its nose. */
  readonly at = new Vector3();
  private readonly rnd: () => number;

  constructor(rnd: () => number) { this.rnd = rnd; }

  private between([from, to]: readonly number[]): number { return from + this.rnd() * (to - from); }

  /** `sit`: tells the moths about the place. It gives the seconds until one of them gets there, or -1 if none is near. */
  update(dt: number, all: readonly Grazer[], visitor: Visitor, sit: (at: Vector3 | null, yaw?: number) => number): void {
    const V = CONFIG.wildlife.moths.visits;
    if (!this.who) {
      if ((this.wait -= dt) > 0) return;
      this.wait = 6;
      // The one that the player sees best.
      const asleep = all.filter((g) => g.bedded && g.drowsy > 0.9 && apart(g, visitor) < V.within);
      if (!asleep.length) return;
      this.who = asleep.reduce((a, b) => (apart(b.pose.at[7], visitor) < apart(a.pose.at[7], visitor) ? b : a));
      this.left = this.between(V.stays);
      this.lands = true;
    }
    const { who } = this, wakes = who.drowsy < 0.8 || (this.left -= dt) < 0;
    const flight = wakes ? -1 : sit(who.pose.nose(this.at), who.walker.yaw + Math.PI);
    if (flight >= 0) {
      if (this.lands) { this.lands = false; this.left += flight; }
      return;
    }
    sit(null);
    // It tickles.
    if (this.left < 0 && who.drowsy >= 0.8) who.heed({ x: this.at.x, y: this.at.y + 5, z: this.at.z }, 2.6);
    this.who = null;
    this.wait = this.lands ? 8 : this.between(V.every); // nobody was near enough
  }
}
