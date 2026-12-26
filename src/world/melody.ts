// A small tune that somebody has hummed, as a plant remembers it. Plain sums, so that they can be tested.
import { CONFIG } from '../config.ts';

const T = CONFIG.gift.tune, V = CONFIG.gift.voice, [LOW, HIGH] = T.steps;

/** `step`: of the scale, as in audio/harmony.ts. `long`, and `rest` for the silence after it: in beats. */
export interface Note { readonly step: number; readonly long: number; readonly rest: number }
export type Melody = readonly Note[];

const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** Takes over a stored tune if all of it is sound. Otherwise there is none. */
export const recallMelody = (v: unknown): Melody =>
  Array.isArray(v) && v.length <= T.notes && v.every((n) => whole(n?.step, LOW, HIGH) && whole(n?.long, 1, T.long) && whole(n?.rest, 0, T.rest)) ? v.map(({ step, long, rest }) => ({ step, long, rest })) : [];

/** Seconds until its last note has ended. */
export const secondsOf = (melody: Melody): number => (melody.reduce((sum, n) => sum + n.long + n.rest, 0) - (melody.at(-1)?.rest ?? 0)) * T.beat;

/** When each note begins, in seconds. */
export const startsOf = (melody: Melody): number[] => { let at = 0; return melody.map((n) => { const from = at; at += (n.long + n.rest) * T.beat; return from; }); };

/**
 * The note for somebody who looks so many degrees up: always the same one for the same height. `now`: what they hum already. They stay
 * on it until another one is clearly closer.
 */
export const noteAt = (up: number, now: number | null = null): number => {
  const top = V.notes.length - 1, wish = Math.min(top, Math.max(0, top / 2 + up / V.deg));
  return now !== null && Math.abs(wish - V.notes.indexOf(now)) < V.hold ? now : V.notes[Math.round(wish)];
};

/** Listens to somebody who hums, and makes a tune of it. */
export class Ear {
  private readonly heard: { step: number; from: number; to: number; open: boolean }[] = [];
  private clock = 0;

  /** `step`: what they hum just now, or null while they are silent. */
  hear(step: number | null, dt: number): void {
    const { heard } = this, last = heard.at(-1), from = this.clock;
    this.clock += dt;
    if (step === null) { if (last) last.open = false; return; }
    const note = Math.min(HIGH, Math.max(LOW, step));
    if (last?.open) {
      last.to = from;
      if (last.step === note) { last.to = this.clock; return; }
      // On the way to another note the voice slides over those in between. They don't count.
      if (last.to - last.from < T.shortest) {
        const before = heard.at(-2);
        if (before && before.step === note && before.to === last.from) { heard.pop(); before.to = this.clock; before.open = true; return; }
        Object.assign(last, { step: note, to: this.clock });
        return;
      }
    }
    if (heard.length < T.notes) heard.push({ step: note, from, to: this.clock, open: true });
    else if (last) last.open = false;
  }

  get begun(): boolean { return this.heard.length > 0; }

  /** They have been silent for a while, or there is no room for more. */
  get done(): boolean {
    const last = this.heard.at(-1);
    return last !== undefined && (this.clock - last.to > T.ends || this.clock - this.heard[0].from > T.seconds || (this.heard.length === T.notes && !last.open));
  }

  get melody(): Melody {
    const { heard } = this, first = heard[0]?.from ?? 0, beat = (t: number) => Math.round((t - first) / T.beat);
    return heard.map(({ step, from, to }, i) => {
      const next = heard[i + 1], start = beat(from), room = next ? Math.max(1, beat(next.from) - start) : Infinity, long = Math.min(T.long, room, Math.max(1, beat(to) - start));
      return { step, long, rest: next ? Math.min(T.rest, room - long) : 0 };
    });
  }
}
