// The great bud, and the mornings that everybody small needs to grow up. In the time of buds, once the young grazer is grown, a
// bud comes up in the meadow. The grazers sleep around it on its last night, and at dawn it opens. No browser code, so
// tools/test-growing.ts can run it.
import { CONFIG } from '../config.ts';
import type { Visitor } from './calm.ts';
import { ringAround } from './beds.ts';
import { ageOf, type KeptChildhood, type Stage } from './childhood.ts';
import type { Herd } from './grazers.ts';
import type { Paths, Spot } from './paths.ts';

const B = CONFIG.bud, V = B.vigil, clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
type Place = { x: number; y: number; z: number };

/** The clock, as far as growing up is concerned. */
export interface Morning { hour: number; day: number; /** It is the time of buds, or the player has chosen that the seasons stand still. */ buds: boolean }
/** none: nothing there. grows: closed. opens: it is opening, or lies open with somebody in it. flower: what is left of it. */
export type BudState = 'none' | 'grows' | 'opens' | 'flower';

export class Cradle {
  readonly at: Place = { x: 0, y: 0, z: 0 };
  state: BudState = 'none';
  /** Days since it sprouted. */
  days = 0;
  /** 0 closed, 1 open. */
  open = 0;
  /** How strongly it answers a hand or a hum, 0..1. */
  stir = 0;
  /** It swells and sinks like a very slow heart, 0..1, and faster the closer the morning is. */
  beat = 0;
  /** Somebody has found it. */
  seen = false;
  /** It has opened during this visit. */
  fresh = false;
  /** How many small places of the young one its friend knows. */
  shown = 0;
  /** Nothing has been planted near a place. */
  isFree: (at: Spot) => boolean = () => true;
  /** The young one is half grown, or grown up. */
  onStage: (stage: Stage) => void = () => {};
  onSprout: () => void = () => {};
  onSeen: () => void = () => {};
  /** The grazers lie down around it. */
  onVigil: () => void = () => {};
  onAnswer: (why: 'hand' | 'hum') => void = () => {};
  /** One beat begins. */
  onBeat: () => void = () => {};
  onOpen: () => void = () => {};
  /** The little one stands for the first time. */
  onFeet: () => void = () => {};
  private place = 0;
  private readonly herd: Herd;
  private readonly ways: readonly [Paths, Paths];
  private readonly height: (x: number, z: number) => number;
  /** Mornings that have passed by the clock, as far as they have been counted. */
  private counted: number | null = null;
  private then = 0;
  private left = 0;
  private look = 0;
  private phase = 0;
  private stage: Stage = 'child';
  private called = false;
  /** It opens at the next dawn, and the evening before has begun. */
  private last = false;
  /** What the paths of the animals lead around while it is closed. */
  private readonly block = { x: 0, z: 0, r: B.wide * 0.9 };
  private blocks = false;

  constructor(herd: Herd, ways: readonly [Paths, Paths], height: (x: number, z: number) => number) {
    this.herd = herd; this.ways = ways; this.height = height;
    this.put(0);
    herd.little!.onFeet = () => { this.onFeet(); if (herd.rhythm) herd.rhythm.watching = herd.rhythm.vigil = null; herd.all[0].hum(false, 4.5); };
  }

  get kept(): KeptChildhood {
    const { young, little } = this.herd;
    return { dawns: young!.dawns, bud: this.state === 'grows' ? { days: this.days, place: this.place, seen: this.seen } : null, little: little!.here ? little!.dawns : null };
  }

  /** Back to what was kept, checked. Only for moments when nobody looks. The young one is as old then as its visits and its mornings say. */
  restore(kept: KeptChildhood): void {
    const { young, little, rhythm } = this.herd;
    young!.dawns = kept.dawns;
    young!.grow(ageOf(young!.visits, this.shown, kept.dawns));
    little!.restore(kept.little, young!);
    this.shut();
    this.state = kept.little !== null ? 'flower' : kept.bud ? 'grows' : 'none';
    this.days = kept.bud?.days ?? 0;
    this.seen = kept.bud?.seen ?? kept.little !== null;
    this.open = this.state === 'flower' ? 1 : 0;
    this.stir = this.left = 0;
    this.counted = null;
    this.called = this.fresh = this.last = false;
    if (rhythm) rhythm.vigil = rhythm.watching = null;
    this.put(kept.bud?.place ?? this.place);
    this.stage = young!.stage;
  }

  /** How large it is, 0..1. */
  get size(): number {
    if (this.state === 'none') return 0;
    return this.state === 'grows' ? B.first + (1 - B.first) * smooth(-0.15, B.days * 0.95, this.days) : 1;
  }

  /** How near it is to opening, 0..1. */
  get ripe(): number { return this.state === 'grows' ? clamp(this.days / B.days) : this.state === 'none' ? 0 : 1; }

  /** Nobody can walk through it while it is closed. */
  get body(): { x: number; z: number; r: number } | null { return this.blocks ? { x: this.at.x, z: this.at.z, r: B.wide * 0.88 * this.size } : null; }

  /** The colour of its light: that of the flowers which somebody has put into the moss of the young one. */
  get colour(): string { return this.herd.young!.worn.at(-1)?.colour ?? B.colours.heart; }

  update(dt: number, { hour, day, buds }: Morning, visitor: Visitor): void {
    const { young, little } = this.herd, now = day + hour / 24, mornings = Math.floor(day + (hour - B.dawn) / 24), jumps = Math.abs(now - this.then) > 1.5 || this.counted === null;
    if (jumps) this.counted = mornings;
    else if (this.state === 'grows' && now > this.then) this.days += now - this.then;
    this.then = now;
    if (mornings > this.counted!) { this.counted = mornings; this.morning(buds); }
    young!.ripen(ageOf(young!.visits, this.shown, young!.dawns));
    if (young!.stage !== this.stage) { this.stage = young!.stage; if (young!.friend && this.stage !== 'child') this.onStage(this.stage); }
    this.left -= dt;
    if (this.state === 'grows') {
      // It swells quickly, and goes back slowly.
      const [slow, quick] = B.beats, p = (this.phase += (dt * (slow + (quick - slow) * this.ripe)) / 60);
      if (p >= 1) { this.phase = p % 1; this.onBeat(); }
      this.beat = p < 0.32 ? Math.sin((p / 0.32) * Math.PI * 0.5) ** 2 : Math.cos(((Math.min(1, p) - 0.32) / 0.68) * Math.PI * 0.5) ** 2;
    } else this.beat *= Math.exp(-dt / 2);
    this.stir += ((this.left > 0 ? 1 : 0) - this.stir) * (1 - Math.exp(-dt / 0.6));
    if (this.state === 'opens') {
      this.open = Math.min(1, this.open + dt / B.opens);
      if (this.open === 1) { this.shut(); if (little!.awakening === null) this.state = 'flower'; }
    }
    if (this.state !== 'grows') return;
    if (!this.seen && visitor.level === 'land' && Math.hypot(visitor.x - this.at.x, visitor.z - this.at.z) < B.seen) { this.seen = true; this.onSeen(); }
    this.watch(dt, hour, visitor);
  }

  /** Another day begins. */
  private morning(buds: boolean): void {
    const { young, little } = this.herd;
    if (!young!.friend) return;
    young!.dawns++;
    if (little!.here) little!.ripen(++little!.dawns);
    else if (this.state === 'grows') { if (this.days >= B.days) this.burst(); }
    else if (buds && young!.grownUp) this.sprout();
  }

  /** It comes up, in the first place where there is room for it. */
  private sprout(): void {
    const place = B.places.findIndex(([x, z]) => this.isFree({ x, z }));
    if (place < 0) return;
    this.put(place);
    this.state = 'grows';
    this.days = 0;
    this.seen = this.called = false;
    this.put(place);
    this.herd.young!.hurry();
    this.onSprout();
  }

  /** At the last evening they come to it, and before dawn they wake up. */
  private watch(dt: number, hour: number, visitor: Visitor): void {
    const { rhythm, all } = this.herd;
    if (!rhythm) return;
    // How many days old it will be when the next morning comes.
    const then = this.days + ((B.dawn - hour + 24) % 24) / 24, last = then >= B.days && (hour > 16 || hour < B.dawn), begins = last && !this.last;
    this.last = last;
    if (!last) { rhythm.vigil = rhythm.watching = null; return; }
    // Not where somebody stands or sits already.
    if (begins || (rhythm.phase !== 'sleep' && (this.look -= dt) < 0)) {
      this.look = 1.5;
      rhythm.vigil = this.ring(visitor.level === 'land' ? visitor : null);
    }
    if (!this.called && all.every((g) => g.bedded && g.errand!.at === rhythm.nest?.berths[all.indexOf(g)]) && rhythm.nest === rhythm.vigil && rhythm.vigil) { this.called = true; this.onVigil(); }
    rhythm.watching = hour > V.from && hour < B.dawn ? { x: this.at.x, y: this.at.y + 1.1, z: this.at.z } : null;
  }

  /** A place around it for each of them, but not where somebody stands. */
  private ring(visitor: Spot | null): ReturnType<typeof ringAround> {
    const { all, young } = this.herd;
    return ringAround({ ...this.at, r: B.wide }, [all[0], all[1], young!], ...this.ways, (p) => visitor !== null && Math.hypot(p.x - visitor.x, p.z - visitor.z) < V.room);
  }

  /** All of them lie around it already. Only for moments when nobody looks. `aside`: a place that they leave free. */
  gather(hour: number, aside: Spot): void {
    const { rhythm } = this.herd;
    if (!rhythm) return;
    rhythm.vigil = this.ring(aside);
    rhythm.settle({ hour, rain: 0 }, aside);
    this.called = true;
  }

  /** It opens, and somebody small lies in it. */
  private burst(): void {
    const { young, little, rhythm } = this.herd, yaw = Math.atan2(this.at.x - young!.x, this.at.z - young!.z), flower = young!.worn.at(-1);
    this.state = 'opens';
    this.open = 0;
    this.fresh = true;
    // Its head lies in front of it, so its body lies a little further back.
    little!.bear({ x: this.at.x + Math.sin(yaw) * 0.16, z: this.at.z + Math.cos(yaw) * 0.16, yaw });
    little!.worn.length = 0;
    if (flower) little!.worn.push({ ...flower, age: 1e5 });
    if (rhythm && rhythm.vigil && rhythm.nest === rhythm.vigil) rhythm.watching = { x: this.at.x, y: this.at.y + 0.7, z: this.at.z };
    this.onOpen();
  }

  /** A hand on it, or a hum near it. */
  touch(): void { this.left = B.answers; this.onAnswer('hand'); }
  hear(at: Visitor): void {
    if (this.state !== 'grows' || at.level !== 'land' || Math.hypot(at.x - this.at.x, at.z - this.at.z) > B.hears) return;
    this.left = B.answers;
    this.onAnswer('hum');
  }

  /** How far away a hand would touch it on a look along `ahead`, or null. `solid`: distance to the first solid thing there. */
  find(eye: Place, ahead: Place, solid: number): number | null {
    if (this.state !== 'grows') return null;
    const dx = this.at.x - eye.x, dz = this.at.z - eye.z, flat = Math.hypot(ahead.x, ahead.z), wide = B.wide * this.size;
    if (Math.hypot(dx, dz) > B.reach + wide || flat < 0.05) return null;
    const along = (dx * ahead.x + dz * ahead.z) / (flat * flat), off = Math.abs(dx * ahead.z - dz * ahead.x) / flat;
    if (along < 0.1 || off > wide) return null;
    const far = Math.max(0.3, along - Math.sqrt(Math.max(0, wide * wide - off * off)) / flat), up = eye.y + ahead.y * far - this.at.y;
    return up > -0.1 && up < B.tall * this.size + 0.15 && far < B.reach && far < solid + 0.5 ? far : null;
  }

  private put(place: number): void {
    const [x, z] = B.places[place] ?? B.places[0];
    this.place = B.places[place] ? place : 0;
    Object.assign(this.at, { x, y: this.height(x, z), z });
    if (this.state !== 'grows' || this.blocks) return;
    Object.assign(this.block, { x, z });
    for (const p of this.ways) p.block(this.block);
    this.blocks = true;
    for (const g of this.herd.everyone) g.reconsider();
  }

  private shut(): void {
    if (this.blocks) for (const p of this.ways) p.unblock(this.block);
    this.blocks = false;
  }
}
