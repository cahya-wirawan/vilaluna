// What the great bud sounds like: a slow heart that one hears only close by, its answer to a hand, and the morning on which it opens.
import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.bud, any = (from: number, to: number): number => from + Math.random() * (to - from);

export class CradleSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  /** Two soft knocks from inside, the second one lower. `ripe`: 0..1. */
  beat(at: Place, ripe: number): void {
    const { e } = this, out = e.place(at, 1.6, 1.5);
    [0, 0.34].forEach((after, i) => {
      const t = e.now + 0.03 + after, f = 58 - i * 9 + ripe * 8, amp = e.envelope(t, A.beat * (0.55 + 0.45 * ripe) * (i ? 0.6 : 1), 0.02, 0.22), o = e.tone('sine', f, t, 1, [amp]);
      o.frequency.setValueAtTime(f * 1.25, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
      o.connect(amp).connect(out);
      const skin = e.burst('brown', t, 0.3), low = e.filter('lowpass', 190, 0.7), soft = e.envelope(t, A.beat * 0.5 * (i ? 0.5 : 1), 0.015, 0.12);
      skin.connect(low).connect(soft).connect(out);
    });
    out.connect(e.bus.nature);
  }

  /** Something in it turns over. To a hum it answers with a note of its own. */
  answers(at: Place, why: 'hand' | 'hum'): void {
    const { e, harmony } = this, out = e.place(at, 3, 1), t = e.now + 0.05, chord = harmony.chord;
    if (why === 'hum') reed(e, out, harmony.pitch(chord[0] + 7), t + 0.5, A.answers * 0.8, 3.4);
    for (let i = 0; i < 3; i++) harp(e, out, harmony.pitch(chord[i % chord.length] + 7), t + 0.1 + i * 0.22 * any(0.9, 1.15), A.answers * (1 - i * 0.2), 2.4);
    const rub = e.burst('pink', t, 0.9), tone = e.filter('bandpass', 420, 0.8), amp = e.envelope(t, A.answers * 0.6, 0.25, 0.4);
    rub.connect(tone).connect(amp).connect(out);
    out.connect(e.bus.nature);
  }

  /** It comes up out of the moss. */
  sprouts(at: Place): void {
    const { e, harmony } = this, out = e.place(at, 6, 0.8), t = e.now + 0.05;
    harmony.chord.forEach((c, i) => reed(e, out, harmony.pitch(c), t + i * 0.7, A.answers * 0.7, 4));
    out.connect(e.bus.nature);
  }

  /** Petal by petal, with the light of the morning. `seconds`: how long that takes. */
  opens(at: Place, seconds: number): void {
    const { e, harmony } = this, out = e.place(at, 9, 0.6), t = e.now + 0.1, { chord } = harmony;
    bowl(e, out, harmony.pitch(chord[0] - 7), t, A.opens, 9);
    chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c), t + i * 1.1, A.opens * 0.45, seconds + 3, 0.35));
    for (let i = 0; i < 12; i++) {
      const when = t + 0.6 + (i / 12) * seconds * any(0.94, 1.06), f = harmony.pitch(chord[i % chord.length] + 7 * Math.floor(i / chord.length / 1.4));
      if (i % 4 === 3) bell(e, out, f * 2, when, A.opens * 0.5, 3.6, 0.3); else harp(e, out, f, when, A.opens * 0.9, 3.4);
      const rustle = e.burst('pink', when, 0.5), tone = e.filter('bandpass', any(700, 1300), 1.2), amp = e.envelope(when, A.opens * 0.35, 0.12, 0.2);
      rustle.connect(tone).connect(amp).connect(out);
    }
    out.connect(e.bus.nature);
  }
}
