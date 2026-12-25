// What the crystals of the hidden cave sing. They answer a hum, play back what a hand has played, and know the last melody
// that the player heard from the singing stones. Knows nothing of graphics or sound, so that it can be tested by itself.
import { CONFIG } from '../config.ts';
import type { Tune } from './stoneCircle.ts';

const S = CONFIG.cave.song;
export type Why = 'touch' | 'hum' | 'song' | 'echo';

export class CaveSong {
  /** A crystal sings: which one, how strongly (0..1), and why. */
  onSing: (voice: number, strength: number, why: Why) => void = () => {};
  /** The whole song has been sung. */
  onWhole: () => void = () => {};
  /** The crystals have answered a hum, but they don't know any song yet. */
  onWaiting: () => void = () => {};
  /** The melody they remember. */
  tune: Tune | null = null;
  private readonly later: { after: number; run: () => void }[] = [];
  private played: { voice: number; at: number }[] = [];
  private clock = 0;
  private busy = 0;

  /** True while they sing a song, or an echo. */
  get singing(): boolean {
    return this.busy > 0;
  }

  /** A hand on a crystal. */
  touch(voice: number): void {
    this.onSing(voice, 1, 'touch');
    if (this.singing) return;
    this.played.push({ voice, at: this.clock });
    if (this.played.length > S.echoMost) this.played.shift();
  }

  /** A crystal sings its part of another song. */
  part(voice: number): void {
    this.played = [];
    this.onSing(voice, 0.95, 'song');
  }

  /** Someone hums. `after`: the seconds until each crystal hears it. */
  hum(after: readonly number[]): void {
    this.played = [];
    after.forEach((seconds, voice) => this.later.push({ after: seconds, run: () => this.onSing(voice, 0.5, 'hum') }));
    const quiet = Math.max(...after) + 1.3;
    if (this.singing) return;
    if (!this.tune) { this.busy = quiet; this.later.push({ after: quiet, run: () => this.onWaiting() }); return; }
    this.sing(this.tune, quiet);
  }

  private sing(tune: Tune, start: number): void {
    tune.forEach((voice, beat) => { if (voice !== null) this.later.push({ after: start + beat * S.beat, run: () => this.onSing(voice, 0.95, 'song') }); });
    this.busy = start + tune.length * S.beat + 0.8;
    this.later.push({ after: this.busy, run: () => this.onWhole() });
  }

  update(dt: number): void {
    this.clock += dt;
    this.busy = Math.max(0, this.busy - dt);
    // In the order in which they are due, also when a frame takes long.
    const due = this.later.filter((l) => (l.after -= dt) <= 0).sort((a, b) => a.after - b.after);
    for (const l of due) this.later.splice(this.later.indexOf(l), 1);
    for (const l of due) l.run();
    const last = this.played.at(-1);
    if (!last || this.clock - last.at < S.echoAfter) return;
    const notes = this.played, first = notes[0].at;
    this.played = [];
    if (notes.length < 2) return;
    for (const { voice, at } of notes) this.later.push({ after: at - first, run: () => this.onSing(voice, S.echo, 'echo') });
    this.busy = last.at - first + 0.4;
  }
}

/** Takes over a stored melody if it is sound. */
export const recallTune = (v: unknown): Tune | null =>
  Array.isArray(v) && v.length > 1 && v.length <= 40 && v.every((n) => n === null || (Number.isInteger(n) && n >= 0 && n < CONFIG.world.cave.voices.count)) && v.some((n) => n !== null) ? (v as Tune) : null;
