// The calendar of rare days and nights, and how far each of them has got. Everything follows from the day and the hour alone, so
// that time can be turned ahead and back. Nothing here draws anything; tools/test-wonders.ts runs it without a browser.
import { Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { sunAt, type DayClock } from './day.ts';
import { random } from './noise.ts';
import { onPlanet } from './planet.ts';

const W = CONFIG.wonders, ROUND = W.first.length;
export type Wonder = 'eclipse' | 'stars' | 'bloom';
export const WONDERS: readonly Wonder[] = ['eclipse', 'stars', 'bloom'];
export const isWonder = (v: unknown): v is Wonder => WONDERS.includes(v as Wonder);

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The order of the three in one round of days. */
const order = (round: number): Wonder[] => {
  const rnd = random(CONFIG.world.seed + 101 * round + 7), left = [...WONDERS];
  return WONDERS.map(() => left.splice(Math.floor(rnd() * left.length), 1)[0]);
};

/** What a day brings, or the night after it. The days of a round go in pairs, and one day of each pair is a rare one. */
export const wonderOn = (day: number): Wonder | null => {
  if (day < 0) return null;
  if (day < ROUND) return W.first[day];
  const round = Math.floor(day / ROUND), at = day % ROUND, pair = at >> 1, kinds = order(round), late = random(CONFIG.world.seed + 31 * (day >> 1) + 3)() < 0.5;
  // Never the same one twice in a row, also from one round to the next.
  const last = round > 1 ? order(round - 1)[2] : W.first.findLast((k) => k !== null);
  if (kinds[0] === last) kinds.push(...kinds.splice(0, 2).reverse(), kinds.shift()!);
  return (at & 1) === (late ? 1 : 0) ? kinds[pair] : null;
};

/** 0..1..0 over hours that may lie past midnight. */
const during = (hour: number, [from, to]: readonly number[], soft: number): number => { const h = hour < 12 ? hour + 24 : hour; return smooth(from, from + soft, h) * smooth(to, to - soft, h); };

export class Wonders {
  /** Always this one, or none at all. Null: as the calendar says. */
  only: Wonder | 'none' | null = null;
  /** 1 on days when the sun takes the low path, in between during the nights before and after. */
  low = 0;
  /** How much sunlight gets past the planet, and how dark the sky has become because of it. */
  sunlight = 1;
  dark = 0;
  /** How thickly the stars fall. */
  shower = 0;
  /** How many of the flowers have opened. */
  bloom = 0;
  /** Kinds that the visitor has seen before. */
  readonly seen = new Set<Wonder>();
  /** One of them has begun, and can be seen by now. */
  onBegin: (kind: Wonder) => void = () => {};
  /** It is over. */
  onEnd: (kind: Wonder) => void = () => {};
  /** The one that is going on. */
  now: Wonder | null = null;
  private readonly clock: DayClock;
  private readonly sun = new Vector3();

  constructor(clock: DayClock) {
    this.clock = clock;
    this.update();
  }

  /** What a day brings. */
  on(day: number): Wonder | null {
    return this.only === 'none' ? null : this.only ?? wonderOn(day);
  }

  /** The night that an hour belongs to began on this day. */
  private get evening(): number {
    return this.clock.day - (this.clock.hour < 12 ? 1 : 0);
  }

  /** Rain would hide what is coming, so natural showers keep away for a while. */
  get fair(): boolean {
    const { hour, day } = this.clock, tonight = this.on(this.evening);
    return (this.on(day) === 'eclipse' && hour > 9.5 && hour < 14) || ((tonight === 'stars' || tonight === 'bloom') && (hour > 19.5 || hour < 5));
  }

  /** The day on which the next visit begins, in the morning. What someone has not seen to its end comes again. */
  get next(): number {
    const { day, hour } = this.clock;
    if (hour < CONFIG.day.startHour) return day;
    const kind = this.on(day);
    return kind && hour < (kind === 'eclipse' ? 14 : 23) ? day : day + 1;
  }

  /** Works everything out for the hour on the clock. */
  update(): void {
    const { day, hour } = this.clock, [from, to] = W.eclipse.turn, late = smooth(from, to, hour < 12 ? hour + 24 : hour), low = (d: number) => (this.on(d) === 'eclipse' ? 1 : 0);
    // Before noon the sun still changes over from yesterday's path, in the evening already to that of tomorrow.
    this.low = hour < 12 ? low(day - 1) + (low(day) - low(day - 1)) * late : low(day) + (low(day + 1) - low(day)) * late;
    this.sunlight = 1;
    this.dark = 0;
    if (this.low === 1 && low(day) && hour > 8 && hour < 17) {
      const { globe, ring } = onPlanet(sunAt(hour, this.sun, 1)), { sunlight, sky, rings } = W.eclipse, { ringInner, ringOuter } = CONFIG.sky.planet;
      // Dense and thin bands of the rings take turns.
      const x = (ring - ringInner) / (ringOuter - ringInner), bands = x > 0 && x < 1 ? smooth(0, 0.4, x) * smooth(1, 0.45, x) * (0.82 + 0.18 * Math.sin(x * 15)) : 0;
      this.sunlight = smooth(sunlight[1], sunlight[0], globe) * (1 - rings * bands);
      this.dark = 1 - smooth(sky[1], sky[0], globe);
    }
    const tonight = this.on(this.evening), [open, all, closing, closed] = W.bloom.hours, h = hour < 12 ? hour + 24 : hour;
    this.shower = tonight === 'stars' ? during(hour, W.stars.hours, W.stars.soft) : 0;
    this.bloom = tonight === 'bloom' ? clamp((h - open) / (all - open)) * clamp((closed - h) / (closed - closing)) : 0;
    this.tell();
  }

  private tell(): void {
    const now: Wonder | null = this.dark > 0.6 ? 'eclipse' : this.shower > 0.3 ? 'stars' : this.bloom > 0.3 ? 'bloom' : null, before = this.now;
    if (now === before) return;
    this.now = now;
    if (before) this.onEnd(before);
    if (now) this.onBegin(now);
  }
}
