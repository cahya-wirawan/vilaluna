import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, harp, pad } from './instruments.ts';

const A = CONFIG.audio.wonders;

/** What rare days and nights sound like. All of it is quiet, and takes its notes from the hour like everything else. */
export class WonderSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
  }

  /** A star falls: a few high bells that sink and move along with it. A great one has a chord below them. */
  star(from: Place, to: Place, seconds: number, great: boolean): void {
    const { e, harmony } = this, t = e.now + 0.05, n = great ? 7 : 4, top = 21 + Math.floor(Math.random() * 4);
    let last = 99;
    for (let i = 0; i < n; i++) {
      const share = i / (n - 1), step = Math.min(last - 1, harmony.settle(top - Math.round(i * 2.3))), panner = e.place({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, z: from.z + (to.z - from.z) * share }, 30, 0);
      last = step;
      bell(e, panner, harmony.pitch(step), t + share * seconds * 0.7 + Math.random() * 0.08, A.star * (great ? 1.5 : 1) * (1 - share * 0.55), 3.4, 0.22, [panner]);
      panner.connect(e.bus.nature);
    }
    if (great) harmony.chord.slice(1).forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c + 7), t + i * 0.4, A.swell, 7, 0.5));
  }

  /** The planet takes the light away: one low chord comes up. */
  shade(): void {
    const { e, harmony } = this, t = e.now + 0.05;
    harmony.chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c - 7), t + i * 0.9, A.swell * (i ? 1 : 1.5), 15, 0.18));
    bell(e, e.bus.music, harmony.pitch(harmony.chord[0]), t + 2.4, A.swell, 7, 0.15);
  }

  /** The sun comes back: a run of strings climbs up, and a bright chord with it. */
  light(): void {
    const { e, harmony } = this, t = e.now + 0.05;
    let last = -99;
    for (let i = 0; i < 11; i++) {
      const step = Math.max(last + 1, harmony.settle(-5 + Math.round(i * 2.1)));
      last = step;
      harp(e, e.bus.music, harmony.pitch(step), t + i * 0.24, A.light * (0.55 + 0.045 * i), 3.6);
    }
    harmony.chord.slice(1).forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c + 7), t + 1.2 + i * 0.4, A.swell, 8, 0.85));
  }
}
