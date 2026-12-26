// The weather: showers that come and go, and what some days bring besides them. Morning mist, the wind with the seeds and the
// storm far away follow from the day and the hour alone, so that time can be turned ahead and back. Nothing here draws
// anything; tools/test-weather.ts runs it without a browser.
import { CONFIG } from '../config.ts';
import { random } from './noise.ts';
import { wonderOn } from './wonders.ts';

const R = CONFIG.rain, W = CONFIG.weather, FIRST = W.first.length, SPAN = 3;
export type Sky = 'mist' | 'wind' | 'storm';
const SKIES: readonly Sky[] = ['mist', 'wind', 'storm'];
export const isSky = (v: unknown): v is Sky => SKIES.includes(v as Sky);
/** What somebody notices: one of the three, or the bow after a shower. */
export type Sight = Sky | 'rainbow';
export const isSight = (v: unknown): v is Sight => v === 'rainbow' || isSky(v);
export type WeatherMode = 'natural' | 'dry' | 'rain' | Sky;
export const isMode = (v: unknown): v is WeatherMode => v === 'natural' || v === 'dry' || v === 'rain' || isSky(v);

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const towards = (from: number, to: number, step: number) => from + Math.max(-step, Math.min(step, to - from));
/** 0..1..0 over four hours that may lie past midnight. */
const during = (hour: number, [from, full, going, gone]: readonly number[]): number => smooth(from, full, hour) * smooth(gone, going, hour);

/** Whether a day, or the night after it, brings this. Rare days and nights are left alone. */
export const brings = (day: number, sky: Sky): boolean => {
  if (day < 0) return false;
  if (day < FIRST) return W.first[day].includes(sky);
  // Once in every three days. The wind rather comes on another day than the mist.
  const start = day - (day % SPAN), rnd = random(CONFIG.world.seed + 53 * (start / SPAN) + 11), days = [start, start + 1, start + 2], open = (d: number, s: Sky) => { const rare = wonderOn(d); return s === 'storm' ? rare === null || rare === 'eclipse' : rare !== 'eclipse'; };
  const pick = (s: Sky, not?: number) => { const all = days.filter((d) => open(d, s)), good = all.filter((d) => d !== not), from = good.length ? good : all; return from[Math.floor(rnd() * from.length)]; };
  const mist = pick('mist'), wind = pick('wind', mist), storm = pick('storm');
  return day === { mist, wind, storm }[sky];
};

/** Soft showers that come and go, and the weather of the day. Surfaces get wet within a minute and take several to dry. */
export class Weather {
  mode: WeatherMode = 'natural';
  /** Every day brings this one, or none of them. Null: as the calendar says. */
  only: Sky | 'none' | null = null;
  /** Something in the sky is worth seeing: natural showers end, and none begins. */
  fair = false;
  /** How hard it rains, and how wet things are: 0..1. */
  rain = 0;
  wet = 0;
  /** How thick the mist is, and how far it has lifted. */
  mist = 0;
  lift = 0;
  /** How hard the wind with the seeds blows. */
  wind = 0;
  /** How much of the storm can be seen. */
  storm = 0;
  /** Drops that are left in the air after a shower, for the bow. */
  bow = 0;
  /** How far the mist has drawn back from somebody who hums. */
  parted = 0;
  /** What the visitor has seen before. */
  readonly seen = new Set<Sight>();
  /** Something has begun, and can be seen by now. */
  onBegin: (what: Sight) => void = () => {};
  private readonly going = new Set<Sight>();
  private hummed = Infinity;
  private drops = 0;
  private settled = false;
  private raining = false;
  /** The player has asked for this rain, so it stays. */
  private asked = false;
  private next: number;
  private readonly rnd = random(CONFIG.world.seed + 5);

  constructor() {
    this.next = this.between(R.drySeconds) * 0.6;
  }

  private between([a, b]: readonly number[]): number {
    return a + (b - a) * this.rnd();
  }

  /** What a day brings. */
  private on(day: number, sky: Sky): boolean {
    return this.only === 'none' ? false : this.only ? this.only === sky : brings(day, sky);
  }

  /** How much there should be of each at an hour. */
  goal(sky: Sky, hour: number, day: number): number {
    const { mode } = this;
    if (mode !== 'natural' && mode !== sky) return 0;
    const always = mode === sky;
    if (sky === 'mist') return always ? 0.85 : this.on(day, sky) ? during(hour, W.mist.hours) : 0;
    if (sky === 'wind') return always ? 1 : this.on(day, sky) ? during(hour, W.wind.hours) : 0;
    // The night that an hour belongs to began on the day before, if it is past midnight.
    return always || this.on(day - (hour < 12 ? 1 : 0), sky) ? during(hour < 12 ? hour + 24 : hour, W.storm.hours) : 0;
  }

  /** Mist, wind or a storm will be here before a shower that begins now has gone. */
  private brewing(hour: number, day: number): boolean {
    if (day < 0) return false;
    const h = hour + ((R.rainSeconds[1] + R.fadeSeconds) * 24) / (CONFIG.day.minutes * 60);
    return SKIES.some((s) => this.goal(s, h % 24, day + Math.floor(h / 24)) > 0.01);
  }

  /** `hour` and `day`: from the clock. Without them only the showers go on. */
  update(dt: number, hour = 12, day = -1): void {
    const goal = { mist: this.goal('mist', hour, day), wind: this.goal('wind', hour, day), storm: this.goal('storm', hour, day) };
    if (this.mode === 'natural') {
      this.next -= dt;
      if (this.fair && !this.asked && (this.raining || this.next < 0)) {
        this.raining = false;
        this.next = this.between(R.drySeconds) * 0.5;
      }
      // Other weather that comes sends a shower away. None begins until it has gone, or if it would come before the shower ends.
      const other = Math.max(goal.mist, goal.wind, goal.storm) > 0.01;
      if (this.next < 0 && !this.raining && (other || this.brewing(hour, day))) this.next = 6;
      if (this.next < 0 || (this.raining && !this.asked && other)) {
        this.raining = !this.raining;
        this.asked = false;
        this.next = this.between(this.raining ? R.rainSeconds : R.drySeconds);
      }
    }
    const pour = (this.mode === 'natural' ? this.raining : this.mode === 'rain') ? 1 : 0;
    this.rain = towards(this.rain, pour, dt / R.fadeSeconds);
    if (this.rain > 0.05) this.wet = Math.min(1, this.wet + (dt * this.rain) / R.wetSeconds);
    else this.wet = Math.max(0, this.wet - dt / R.drySurfaceSeconds);

    // It never jumps, also when the player turns the time.
    const step = (s: Sky) => (this.settled ? towards(this[s], goal[s], dt / W[s].seconds) : goal[s]);
    this.mist = step('mist'); this.wind = step('wind'); this.storm = step('storm');
    const lift = this.mode === 'mist' ? 0 : smooth(W.mist.hours[2], W.mist.hours[3], hour);
    this.lift = this.settled ? towards(this.lift, lift, dt / W.mist.seconds) : lift;
    this.settled = true;
    this.hummed += dt;
    const P = W.mist.part;
    this.parted = smooth(0, P.open, this.hummed) * smooth(P.open + P.stay + P.close, P.open + P.stay, this.hummed);
    // Drops hang in the air for a while. The bow stands in them as soon as the rain lets up, and not while it only begins.
    this.drops = this.rain > this.drops ? this.rain : Math.max(this.rain, this.drops - dt / W.bow.seconds);
    this.bow = smooth(0, 0.35, this.drops - this.rain) * smooth(0.75, 0.12, this.rain) * (this.mode === 'rain' ? 0 : 1);
    this.tell('mist', this.mist); this.tell('wind', this.wind); this.tell('storm', this.storm); this.tell('rainbow', this.bow);
  }

  private tell(what: Sight, amount: number): void {
    if (amount > 0.55 && !this.going.has(what)) { this.going.add(what); this.onBegin(what); }
    else if (amount < 0.2) this.going.delete(what);
  }

  /** What can be seen now, the rarest first. */
  get now(): Sight | null {
    return this.bow > 0.55 ? 'rainbow' : this.storm > 0.55 ? 'storm' : this.mist > 0.55 ? 'mist' : this.wind > 0.55 ? 'wind' : null;
  }

  /** Somebody hums, and the mist draws back from them for a while. If it is open already, it stays open for longer. */
  part(): void {
    const P = W.mist.part;
    if (this.hummed < P.open) return;
    if (this.hummed < P.open + P.stay) this.hummed = P.open;
    // It has begun to close: from there it opens again.
    else this.hummed = this.parted > 0.01 ? P.open * inverse(this.parted) : 0;
  }

  /** Mist, wind and storm are at once what the hour asks for. */
  settle(): void { this.settled = false; }

  /** Rain and wet ground at once, or a dry sky. Natural weather carries on from there. */
  set(on: boolean): void {
    this.mode = 'natural';
    this.raining = this.asked = on;
    this.rain = this.wet = this.drops = on ? 1 : 0;
    this.bow = 0;
    this.next = this.between(on ? R.rainSeconds : R.drySeconds);
    this.settle();
  }

  /** Starts or ends a shower now. Natural weather carries on from there. */
  toggle(): boolean {
    const on = this.mode === 'natural' ? !this.raining : this.mode !== 'rain';
    this.mode = 'natural';
    this.raining = this.asked = on;
    this.next = this.between(on ? R.rainSeconds : R.drySeconds);
    return on;
  }
}

/** Where a smooth step from 0 to 1 has this value. */
const inverse = (v: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * clamp(v)) / 3);
