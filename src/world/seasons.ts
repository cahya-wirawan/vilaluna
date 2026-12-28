// The four seasons of the canyon: which one it is, how far one has turned into the next, and the frost of the cold mornings.
// Everything follows from the day and the hour, so that time can be turned ahead and back. Nothing here draws anything;
// tools/test-seasons.ts runs it without a browser.
import { CONFIG } from '../config.ts';

const S = CONFIG.seasons;
export type Season = 'green' | 'seeds' | 'frost' | 'buds';
/** In the order in which they come. The first one is how a new visitor finds the canyon. */
export const SEASONS: readonly Season[] = ['green', 'seeds', 'frost', 'buds'];
export const isSeason = (v: unknown): v is Season => SEASONS.includes(v as Season);
export const SEASON_NAMES: Record<Season, string> = { green: 'The time of deep green', seeds: 'The time of seeds', frost: 'The time of frost', buds: 'The time of buds' };
/** As the calendar says, or always the same one. */
export type SeasonMode = 'natural' | Season;
export const isSeasonMode = (v: unknown): v is SeasonMode => v === 'natural' || isSeason(v);
export type Shares = Record<Season, number>;

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const YEAR = SEASONS.length;
/** The one after `by` others. */
export const seasonAfter = (season: Season, by = 1): Season => SEASONS[(((SEASONS.indexOf(season) + by) % YEAR) + YEAR) % YEAR];
/** What the calendar says for a day, if somebody has turned the year ahead by so many seasons. */
export const seasonOn = (day: number, turned = 0): Season => seasonAfter('green', Math.floor(day / S.days) + turned);

/** 0..1..0 over the hours of a night and the morning after it. */
const overnight = (hour: number, [from, full, going, gone]: readonly number[]): number => { const h = hour < 14 ? hour + 24 : hour; return smooth(from, full, h) * smooth(gone, going, h); };

export class Seasons {
  /** What the player has chosen in the settings. */
  mode: SeasonMode = 'natural';
  /** It is this one, whatever else is said. For the guided walk and for tests. */
  only: Season | null = null;
  /** By how many seasons somebody has turned the year ahead. */
  turned = 0;
  /** How much there is of each. Together they are 1. */
  readonly share: Shares = { green: 1, seeds: 0, frost: 0, buds: 0 };
  /** Frost on leaves, moss and grass, and the thin ice at the shores: 0..1. */
  rime = 0;
  ice = 0;
  /** What the visitor has lived through. */
  readonly seen = new Set<Season>();
  /** Most of another one is here now. */
  onTurn: (season: Season) => void = () => {};
  /** The one that there is most of. */
  now: Season = 'green';
  private settled = false;

  /** How much of each there should be at an hour. One turns into the next overnight. */
  goal(hour: number, day: number): Shares {
    const all: Shares = { green: 0, seeds: 0, frost: 0, buds: 0 }, always = this.only ?? (this.mode === 'natural' ? null : this.mode);
    if (always) { all[always] = 1; return all; }
    const t = day + hour / 24, at = Math.floor(day / S.days), into = t - at * S.days, [early, late] = S.turn, here = seasonOn(day, this.turned);
    // Nothing came before the first morning.
    const past = at > 0 ? 1 - smooth(-early, late, into) : 0, next = smooth(-early, late, into - S.days);
    all[here] = 1 - past - next;
    all[seasonAfter(here, -1)] = past;
    all[seasonAfter(here)] = next;
    return all;
  }

  /** `hour` and `day`: from the clock. `rain` washes the frost away. */
  update(dt: number, hour: number, day: number, rain = 0): void {
    const goal = this.goal(hour, day), far = SEASONS.reduce((most, s) => Math.max(most, Math.abs(goal[s] - this.share[s])), 0);
    // It never jumps, also when the player turns the time or picks another one. All shares move together, so their sum stays 1.
    const step = this.settled ? Math.min(1, dt / S.seconds / Math.max(far, 1e-6)) : 1;
    for (const s of SEASONS) this.share[s] += (goal[s] - this.share[s]) * step;
    const R = S.rime, dry = 1 - R.rain * rain, rime = this.share.frost * (R.least + (1 - R.least) * overnight(hour, R.hours)) * dry, ice = this.share.frost * overnight(hour, R.ice) * dry, most = this.settled ? dt / R.seconds : 1;
    this.rime += Math.max(-most, Math.min(most, rime - this.rime));
    this.ice += Math.max(-most, Math.min(most, ice - this.ice));
    this.settled = true;
    const now = SEASONS.reduce((best, s) => (this.share[s] > this.share[best] + 0.02 ? s : best), this.now);
    if (now !== this.now) { this.now = now; this.onTurn(now); }
  }

  /** At once what the day asks for, without a word about it. */
  settle(hour: number, day: number, rain = 0): void {
    const { onTurn } = this;
    this.settled = false;
    this.onTurn = () => {};
    this.update(0, hour, day, rain);
    this.onTurn = onTurn;
  }

  /** Somebody turns the year on to the next season. Returns which one that is. */
  turn(): Season {
    const next = seasonAfter(this.now);
    this.turned = (this.turned + 1) % YEAR;
    return next;
  }
}
