// What the seasons sound like: the four voices of the tree of the year, and the moment in which the year turns.
import { CONFIG } from '../config.ts';
import type { Season } from '../world/seasons.ts';
import type { YearWhy } from '../world/yearTree.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.seasons, any = (from: number, to: number): number => from + Math.random() * (to - from);

export class SeasonSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  /** The notes of the chord, from low to high: number `i` above `from`. */
  private rung(i: number, from: number): number {
    const steps = [...new Set(this.harmony.chord.map((c) => ((c % 7) + 7) % 7))].sort((a, b) => a - b);
    return this.harmony.pitch(from + 7 * Math.floor(i / steps.length) + steps[i % steps.length]);
  }

  /** The tree wakes. Its drops, pods and chimes follow with voices of their own. */
  wakes(at: Place, season: Season, why: YearWhy): void {
    const { e } = this, out = e.place(at, 4, 0.8), t = e.now + 0.03, loud = why === 'company' ? 0.6 : 1;
    if (season === 'frost') bowl(e, out, this.rung(0, 0), t, A.wakes * 0.8 * loud, 6);
    else reed(e, out, this.rung(0, season === 'seeds' ? -7 : 0), t, A.wakes * 0.6 * loud, 3.6);
    // Blossoms open upward, like a hand on a harp.
    if (season === 'buds') for (let i = 0; i < 9; i++) harp(e, out, this.rung(2 + i, 0), t + 0.12 + i * 0.13 * any(0.9, 1.12), A.wakes * (1 - i * 0.06) * loud, 2.6);
    out.connect(e.bus.nature);
  }

  /** One of the things that hang in the tree. */
  note(season: Season, index: number, at: Place, loud: number): void {
    const { e } = this, t = e.now + any(0.01, 0.05), out = e.place(at, 3, 0.9);
    switch (season) {
      // A drop of light: its note slides up a little, as if it fell into water.
      case 'green': {
        const f = this.rung((index * 5) % 9, 7), amp = e.envelope(t, A.drop * loud, 0.006, 0.5), o = e.tone('sine', f, t, 1.4, [amp]);
        o.frequency.setValueAtTime(f * 0.84, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
        o.connect(amp).connect(out);
        bell(e, out, f * 2, t + 0.05, A.drop * 0.22 * loud, 1.8, 0.2);
        break;
      }
      // A pod springs open: a dry little knock, then the down in it.
      case 'seeds': {
        const knock = e.burst('white', t, 0.09), tone = e.filter('bandpass', any(900, 1500), 5), amp = e.envelope(t, A.pod * 1.4 * loud, 0.002, 0.03);
        knock.connect(tone).connect(amp).connect(out);
        if (loud > 0.5) harp(e, out, this.rung(1 + (index * 3) % 7, 0), t + 0.05, A.pod * loud, 2.4);
        break;
      }
      case 'frost': crystal(e, out, this.rung((index * 4) % 10, 14), t, A.chime * loud * any(0.7, 1), 3.4, 0.5); break;
      case 'buds': if (index % 2 === 0) harp(e, out, this.rung(4 + index % 6, 7), t, A.drop * 0.5 * loud, 2);
    }
    out.connect(e.bus.nature);
  }

  /** The year turns: a slow chord from everywhere, and the new season's own instrument above it. */
  turns(at: Place, next: Season): void {
    const { e, harmony } = this, t = e.now + 0.05, out = e.place(at, 12, 0.5);
    harmony.chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c - 7), t + i * 1.3, A.turns, 13, 0.4));
    for (let i = 0; i < 10; i++) {
      const f = this.rung(i, 0), when = t + 0.4 + i * 0.26;
      if (next === 'frost') crystal(e, out, f * 2, when, A.wakes * 0.6, 5, 0.5);
      else if (next === 'green') bell(e, out, f, when, A.wakes * 0.6, 3, 0.25);
      else harp(e, out, f, when, A.wakes, 3.4);
    }
    out.connect(e.bus.nature);
  }
}
