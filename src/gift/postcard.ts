// A postcard: a view from photo mode that fits into a link. It holds where the camera stood and how it looked, the hour, the season and the
// weather. Whoever opens it sees the same view in their own canyon, and can step into it. Nothing in it says who has sent it.
// No browser code, so tools/test-postcard.ts can run it.
import { CONFIG } from '../config.ts';
import type { DayClock } from '../world/day.ts';
import { SEASONS, type Season, type Seasons } from '../world/seasons.ts';
import type { Weather, WeatherMode } from '../world/weather.ts';
import { WONDERS, type Wonder, type Wonders } from '../world/wonders.ts';
import { codeIn, lettersFor, linkTo, pack, unpack, type Flaw } from './code.ts';

const P = CONFIG.postcard, FOV = CONFIG.photo.fov, TAU = Math.PI * 2;
type Place = { x: number; y: number; z: number };

/** Their places in these lists go into the link. */
const SKIES = ['clear', 'rain', 'mist', 'wind', 'storm'] as const, LEVELS = ['land', 'aloft', 'below'] as const;
export type CardSky = (typeof SKIES)[number];
/** Where its sender stood: on the land, somewhere above it, or in the cave. Whoever was flying or in the water counts as on the land. */
export type CardLevel = (typeof LEVELS)[number];

/** Angles are in radians. `shape`: width by height. `light`: 0 as it is, up to 2 brighter or darker. `focus`: metres, or null for whatever is in the middle. */
export interface View { eye: Place; yaw: number; pitch: number; roll: number; fov: number; shape: number; light: number; blur: number; focus: number | null }
export interface Postcard extends View { hour: number; season: Season; sky: CardSky; wonder: Wonder | null; feet: Place; level: CardLevel }
export type OpenedCard = { card: Postcard } | Flaw;

/** One number of the card: how many bits it has, and the values that the lowest and the highest step stand for. */
interface Field { bits: number; from: number; to: number; /** How many steps there are, if not all that fit in. */ steps?: number }
const span = (bits: number, [from, to]: readonly number[], steps?: number): Field => ({ bits, from, to, steps });
const last = (f: Field) => (f.steps ?? 2 ** f.bits) - 1;
const write = (f: Field, v: number): readonly [number, number] => [Math.round(Math.min(1, Math.max(0, (v - f.from) / (f.to - f.from))) * last(f)), f.bits];
/** Null for a step that `write` never makes. */
const read = (f: Field, n: number): number | null => (n > last(f) ? null : f.from + (n / last(f)) * (f.to - f.from));

const VERSION = 1, list = (all: readonly unknown[], bits: number): Field => span(bits, [0, all.length - 1], all.length), off = [-P.reach, P.reach] as const;
/** The order in which they stand in the link. An odd number of steps has zero in the middle. */
const FIELDS = {
  x: span(14, P.room.x), y: span(13, P.room.y), z: span(14, P.room.z),
  yaw: span(12, [0, TAU * (1 - 1 / 4096)]), pitch: span(11, [-1.5, 1.5], 2047), roll: span(7, [-30, 30], 121), fov: span(8, FOV), shape: span(5, P.shape.map(Math.log)),
  light: span(7, [-2, 2], 81), blur: span(7, [0, 4], 81), focus: span(7, [0, 127]),
  hour: span(11, [0, 24 * (1 - 1 / 2048)]), season: list(SEASONS, 2), sky: list(SKIES, 3), wonder: list([null, ...WONDERS], 2), level: list(LEVELS, 2),
  fx: span(9, off, 511), fy: span(9, off, 511), fz: span(9, off, 511),
} satisfies Record<string, Field>;
type Name = keyof typeof FIELDS;
const NAMES = Object.keys(FIELDS) as Name[], HEAD = 3, LENGTH = lettersFor(HEAD + NAMES.reduce((sum, n) => sum + FIELDS[n].bits, 0));
/** Distances feel even when they are spaced by their logarithm. Step 0 is for no distance at all. */
const [NEAR, FAR] = P.focus.map(Math.log);

export const encodeCard = (c: Postcard): string => {
  const turned = ((c.yaw % TAU) + TAU) % TAU, values: Record<Name, number> = {
    ...c.eye, yaw: turned < TAU * (1 - 1 / 8192) ? turned : 0, pitch: c.pitch, roll: (c.roll * 180) / Math.PI, fov: c.fov, shape: Math.log(Math.max(1e-3, c.shape)), light: c.light, blur: c.blur,
    focus: c.focus === null ? 0 : 1 + Math.min(1, Math.max(0, (Math.log(Math.max(1e-3, c.focus)) - NEAR) / (FAR - NEAR))) * 126,
    hour: c.hour, season: SEASONS.indexOf(c.season), sky: SKIES.indexOf(c.sky), wonder: c.wonder ? 1 + WONDERS.indexOf(c.wonder) : 0, level: LEVELS.indexOf(c.level),
    fx: c.feet.x - c.eye.x, fy: c.feet.y - c.eye.y, fz: c.feet.z - c.eye.z,
  };
  return pack([[VERSION, HEAD], ...NAMES.map((n) => write(FIELDS[n], values[n]))]);
};

/** Reads what `encodeCard` has written. Whatever else it is given, it says so and does no harm. */
export const decodeCard = (text: string): OpenedCard => {
  const packed = unpack(text, 1);
  if (!packed) return { why: 'broken' };
  if (packed.take(HEAD) !== VERSION) return { why: 'newer' };
  if (packed.letters !== LENGTH) return { why: 'broken' };
  const v = {} as Record<Name, number>;
  for (const n of NAMES) { const at = read(FIELDS[n], packed.take(FIELDS[n].bits)); if (at === null) return { why: 'broken' }; v[n] = at; }
  const eye = { x: v.x, y: v.y, z: v.z }, pick = (n: Name) => Math.round(v[n]);
  return {
    card: {
      eye, yaw: v.yaw, pitch: v.pitch, roll: (v.roll * Math.PI) / 180, fov: v.fov, shape: Math.exp(v.shape), light: v.light, blur: v.blur, focus: pick('focus') === 0 ? null : Math.exp(NEAR + ((v.focus - 1) / 126) * (FAR - NEAR)),
      hour: v.hour, season: SEASONS[pick('season')], sky: SKIES[pick('sky')], wonder: [null, ...WONDERS][pick('wonder')], level: LEVELS[pick('level')],
      feet: { x: eye.x + v.fx, y: eye.y + v.fy, z: eye.z + v.fz },
    },
  };
};

/** `page`: address of the game. */
export const cardLink = (card: Postcard, page: string): string => linkTo(page, 'card', encodeCard(card));
/** The postcard in an address, or null if it holds none. */
export const openCard = (address: string): OpenedCard | null => { const code = codeIn(address, 'card'); return code === null ? null : decodeCard(code); };

const WHEN: readonly (readonly [until: number, words: string])[] = [[4.6, 'at night'], [6.6, 'at dawn'], [10.5, 'in the morning'], [14.5, 'at midday'], [17.6, 'in the afternoon'], [20.3, 'at dusk'], [24, 'at night']];
const RARE: Record<Wonder, string> = { eclipse: 'while the planet hid the sun', stars: 'while stars were falling', bloom: 'while every flower was open' };
const SKY: Record<CardSky, string> = { clear: '', rain: 'in the rain', mist: 'in the mist', wind: 'in a warm wind', storm: 'while a storm passed far away' };
const YEAR: Record<Season, string> = { green: '', seeds: 'in the time of seeds', frost: 'in the time of frost', buds: 'in the time of buds' };
/** When it was, in words: “at dusk, in the rain”. */
export const momentOf = ({ hour, sky, season, wonder }: Pick<Postcard, 'hour' | 'sky' | 'season' | 'wonder'>): string => [WHEN.find(([until]) => hour < until)![1], wonder ? RARE[wonder] : SKY[sky] || YEAR[season]].filter(Boolean).join(', ');

/** What the sky is like just now, as a card says it. */
export const skyOf = ({ rain, storm, mist, wind }: Pick<Weather, 'rain' | 'storm' | 'mist' | 'wind'>): CardSky => (rain > 0.4 ? 'rain' : storm > 0.4 ? 'storm' : mist > 0.35 ? 'mist' : wind > 0.4 ? 'wind' : 'clear');

/** What `footing` needs to know about the land. */
export interface Footing {
  free(x: number, z: number): boolean;
  nearest(p: { x: number; z: number }, home: { x: number; z: number }, reach: number): { x: number; z: number } | null;
  /** The first ground below a height. `aloft`: also in the garden and in the crown. */
  ground(x: number, z: number, from: number, aloft: boolean): number | null;
  /** Whether this player can be there, above the land or in the cave. */
  open(at: Place, level: 'aloft' | 'below'): boolean;
}
/** `there`: this is where the sender stood, or right beside it. */
export interface Foothold { x: number; z: number; aloft: boolean; from: number; there: boolean }
/**
 * Where somebody stands who steps into the picture. If they can't get to where its sender was, it is the land below, or the nearest shore.
 * Null far away from all of it. A card can be made up, so nothing in it is trusted.
 */
export const footing = ({ feet, level }: Pick<Postcard, 'feet' | 'level'>, land: Footing): Foothold | null => {
  if (level !== 'land') {
    const from = feet.y + 0.9, y = land.ground(feet.x, feet.z, from, level === 'aloft');
    if (y !== null && Math.abs(y - feet.y) < P.step && land.open({ x: feet.x, y, z: feet.z }, level)) return { x: feet.x, z: feet.z, aloft: level === 'aloft', from, there: true };
  }
  const beside = land.free(feet.x, feet.z) ? feet : land.nearest(feet, feet, P.aside), spot = beside ?? land.nearest(feet, feet, P.shore);
  return spot && { x: spot.x, z: spot.z, aloft: false, from: 80, there: level === 'land' && beside !== null };
};

/** The mornings that have come so far. */
const mornings = ({ day, hour }: Pick<DayClock, 'day' | 'hour'>): number => day + (hour >= P.morning ? 1 : 0);

/** The day of a friend, lent to this canyon: their hour, season, weather and rare day. In the next morning the canyon goes on with its own. */
export class LentDay {
  private readonly of: { clock: DayClock; seasons: Seasons; weather: Weather; wonders: Wonders };
  private until: number | null = null;
  /** The card is still being looked at: time stands still, and the weather stays as it is. */
  private was: { held: boolean; hour: number; day: number; rain: number; wet: number } | null = null;
  constructor(of: LentDay['of']) { this.of = of; }

  /** Something of it is still here. */
  get active(): boolean { return this.until !== null; }
  /** Nobody has stepped into the picture yet. */
  get waits(): boolean { return this.was !== null; }

  lend({ hour, season, sky, wonder }: Postcard): void {
    const { clock, seasons, weather, wonders } = this.of;
    this.was ??= { held: clock.held, hour: clock.hour, day: clock.day, rain: weather.rain, wet: weather.wet };
    clock.set(hour);
    clock.held = true;
    seasons.only = season;
    seasons.settle(clock.hour, clock.day, sky === 'rain' ? 1 : 0);
    wonders.only = wonder ?? 'none';
    wonders.update();
    weather.set(sky === 'rain');
    weather.mode = sky === 'clear' ? 'dry' : sky;
    weather.settle();
    this.until = mornings(clock) + 1;
  }

  /** Somebody steps into the picture, and time goes on. `mode`: the weather that they have chosen for themselves. */
  begin(mode: WeatherMode): void {
    if (!this.was) return;
    const { clock, weather } = this.of, rains = weather.mode === 'rain';
    clock.held = this.was.held;
    this.was = null;
    weather.mode = mode;
    // A shower goes on for a while by itself. All other weather leaves as slowly as it always does.
    if (rains && mode === 'natural') weather.set(true);
  }

  /** Nobody steps into it, and everything is as it was before. */
  giveBack(mode: WeatherMode): void {
    const { was } = this, { clock, weather, seasons } = this.of;
    if (!was) return;
    this.begin(mode);
    this.end();
    clock.set(was.hour);
    clock.day = was.day;
    weather.set(was.rain > 0.5);
    Object.assign(weather, { mode, rain: was.rain, wet: was.wet });
    seasons.settle(clock.hour, clock.day, was.rain);
  }

  /** Runs every frame. */
  update(): void {
    if (this.until === null || this.was || mornings(this.of.clock) < this.until) return;
    this.end();
  }

  /** The canyon goes on with its own calendar. */
  end(): void {
    if (this.until === null) return;
    this.until = null;
    this.of.seasons.only = this.of.wonders.only = null;
  }
}
