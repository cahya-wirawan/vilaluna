import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp } from './instruments.ts';

const A = CONFIG.audio.lamps;
/** What can happen to a lamp. */
export type LampSound = 'wakes' | 'answers' | 'runs' | 'lights' | 'trades' | 'dips' | 'taken' | 'out' | 'away' | 'cold';

/** The voices of the lamps: small and warm, and never two of them at once. */
export class LampSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  /** `i`: which of them, while light runs from one to the next. */
  play(what: LampSound, at: Place, i = 0): void {
    const { e, harmony } = this, far = what === 'runs' ? 60 : 5, out = e.place(at, far, what === 'runs' ? 0.4 : 0.7), note = (step: number) => harmony.pitch(harmony.settle(step)), t = e.now + 0.03;
    switch (what) {
      // An old one takes a breath, and then two notes find each other.
      case 'wakes': case 'lights':
        bowl(e, out, note(-7), t, A.wakes * 1.2, 5);
        [0, 7, 11].forEach((step, k) => crystal(e, out, note(step), t + 0.5 + k * 0.62, A.wakes * (0.7 + k * 0.12), 4.2, 0.25));
        break;
      case 'answers': crystal(e, out, note(11), t, A.answers, 3.4, 0.3); break;
      case 'runs': bell(e, out, note(4 + i * 2), t, A.runs, 3.6, 0.3); break;
      // One light goes up while the other one comes down.
      case 'trades':
        [4, 7, 11].forEach((step, k) => harp(e, out, note(step), t + k * 0.24, A.trades, 2.2));
        [14, 9, 7].forEach((step, k) => crystal(e, out, note(step), t + 0.12 + k * 0.24, A.trades * 0.6, 3, 0.2));
        break;
      case 'dips': crystal(e, out, note(14), t, A.dips, 2.8, 0.5); harp(e, out, note(7), t + 0.12, A.dips * 0.8, 2); break;
      // The few notes of those who have made it.
      case 'taken':
        bowl(e, out, note(-7), t, A.taken, 7);
        [7, 11, 9, 14].forEach((step, k) => harp(e, out, note(step), t + 0.3 + k * 0.5, A.taken, 3.4));
        break;
      case 'out': harp(e, out, note(4), t, A.hand, 1.6); harp(e, out, note(9), t + 0.13, A.hand, 1.9); break;
      case 'away': harp(e, out, note(7), t, A.hand * 0.8, 1.5); harp(e, out, note(2), t + 0.13, A.hand * 0.7, 1.6); break;
      case 'cold': bowl(e, out, note(-10), t, A.cold, 1.4);
    }
    out.connect(e.bus.nature);
  }
}
