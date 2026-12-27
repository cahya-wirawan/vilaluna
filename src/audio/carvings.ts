import { CONFIG } from '../config.ts';
import type { CarvedStone } from '../world/carvedStones.ts';
import type { Engine } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, reed } from './instruments.ts';

const A = CONFIG.audio.carved;
/** All stones have the same few notes: those of somebody who isn't there any more. */
const THEIRS = [7, 11, 9, 14];

/** The voices of the carved stones. */
export class CarvingSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  private run(s: CarvedStone, steps: readonly number[], every: number, play: (out: AudioNode, f: number, t: number, i: number) => void, delay = 0): void {
    const { e, harmony } = this;
    steps.forEach((step, i) => {
      const out = e.place({ x: s.x + (Math.random() - 0.5) * s.side, y: s.y + s.mid, z: s.z + (Math.random() - 0.5) * s.side }, 5, 0.6);
      play(out, harmony.pitch(harmony.settle(step)), e.now + 0.05 + delay + i * every, i);
      out.connect(e.bus.nature);
    });
  }

  /** A picture begins to show. */
  show(s: CarvedStone): void {
    const { e } = this;
    // A star: one clear stroke, and then dust.
    if (s.name === 'arrival') { this.run(s, [18], 0, (out, f, t) => crystal(e, out, f, t, A.comes * 1.1, 6, 0.6)); return this.run(s, [25, 21, 23, 16, 18, 14, 11], 0.31, (out, f, t, i) => bell(e, out, f, t, A.comes * (0.55 - i * 0.05), 2.2, 0.25), 0.25); }
    // The song of the crystals goes on in the stone, from the ground up.
    if (s.name === 'tree') return this.run(s, [-7, 0, 4, 7, 9, 11, 14, 16], 0.72, (out, f, t) => crystal(e, out, f, t, A.comes * 0.8, 5, 0.3));
    // In the deep: soft and round, as if somebody were breathing.
    if (s.name === 'deep') return this.run(s, [-7, -3, 0, 4, 7], 1.35, (out, f, t) => bowl(e, out, f, t, A.comes * 1.2, 6));
    // The low sun: a wide, warm chord.
    if (s.name === 'farewell') { this.run(s, [-7, 0, 4], 0.5, (out, f, t) => reed(e, out, f, t, A.comes * 1.2, 8)); return this.run(s, [7, 11, 14, 18], 1.1, (out, f, t) => harp(e, out, f, t, A.comes * 1.2, 3.6), 1.4); }
    // Water runs down over the lines.
    if (s.name === 'rain') return this.run(s, [21, 18, 19, 16, 14, 11, 9, 7], 0.8, (out, f, t, i) => bell(e, out, f, t, A.comes * (1 - i * 0.07), 1.3, 0.35));
    if (s.name === 'mist') return this.run(s, [0, 4, 7], 1.9, (out, f, t) => reed(e, out, f, t, A.comes * 1.3, 6));
    // One string for each part that the light draws.
    this.run(s, [0, 4, 7, 9, 11, 14, 16, 18, 21], CONFIG.carved.hum.draws / 9, (out, f, t) => harp(e, out, f, t, A.comes * 1.4, 2.8));
  }

  /** The way up to the rim: its stones set out, one of them arrives, somebody steps on it, or a lamp lights up. */
  way(what: 'comes' | 'lands' | 'step' | 'lamp', at: { x: number; y: number; z: number }, i: number): void {
    const { e, harmony } = this, W = A.way, out = e.place(at, what === 'comes' ? 30 : 7, what === 'comes' ? 0.5 : 0.8), note = (step: number) => harmony.pitch(harmony.settle(step)), t = e.now + 0.04;
    if (what === 'comes') {
      // Their own few notes, very low, and something that opens far above.
      bowl(e, out, note(-14), t, W.comes * 1.4, 9);
      THEIRS.forEach((step, k) => reed(e, out, note(step - 7), t + 0.5 + k * 1.1, W.comes * 0.6, 5));
    } else if (what === 'lamp') crystal(e, out, note([0, 4, 7, 9, 11, 14, 16][i] ?? 7), t, W.lamp, 5.5, 0.4);
    // The further up, the higher. Only every other stone has a voice, or it would become a ladder of notes.
    else if (i % 2 === 0) {
      const step = note(-7 + Math.round(i * 0.42));
      if (what === 'lands') bell(e, out, step, t, W.lands, 3.4, 0.3);
      else harp(e, out, step, t, W.step, 2.8);
    } else if (what === 'step') bowl(e, out, note(-7), t, W.step * 0.35, 1.6);
    out.connect(e.bus.nature);
  }

  /** Somebody sees one for the first time. */
  seen(s: CarvedStone): void {
    const { e } = this;
    this.run(s, [-7], 0, (out, f, t) => bowl(e, out, f, t, A.seen * 1.3, 7));
    this.run(s, THEIRS, 0.62, (out, f, t, i) => crystal(e, out, f, t, A.seen * (i === 3 ? 1.1 : 0.85), 5, 0.4), 0.5);
  }
}
