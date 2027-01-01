import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, harp, reed } from './instruments.ts';

const A = CONFIG.glide.voices;
/** comes: it rises from the canyon. rests: here is something to learn. glad: somebody has learnt it. leads: it flies ahead. calls: somebody looks the other way. greets: a hand or a voice. leaves: it flies home. home: it is there. */
export type SparkSound = 'comes' | 'rests' | 'glad' | 'leads' | 'calls' | 'greets' | 'leaves' | 'home';

/** Steps above the ground note, seconds from one to the next, and how loud. */
const TUNES: Record<Exclude<SparkSound, 'home'>, readonly [steps: readonly number[], every: number, level: number]> = {
  comes: [[4, 11, 9, 16], 0.5, 0.55], rests: [[14, 11], 0.42, 0.45], glad: [[7, 11, 14, 18, 21], 0.15, 0.48], leads: [[11, 14, 16], 0.24, 0.5], calls: [[18, 14], 0.36, 0.5], greets: [[16, 18, 21, 18], 0.11, 0.42], leaves: [[4, 7, 11, 14, 18, 21], 0.52, 0.55],
};

/** The voice of the small light that meets those who have never been here. */
export class SparkSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  play(what: SparkSound, at: Place): void {
    const { e, harmony } = this, t = e.now + 0.03, out = e.place(at, 7, 0.5), note = (step: number) => harmony.pitch(harmony.settle(step));
    if (what === 'home') {
      bowl(e, out, note(-7), t, A.opens * 0.8, 4);
      [0, 7].forEach((step, i) => reed(e, out, note(step), t + 0.2 + i * 0.5, A.chord * 0.8, 5));
      [11, 14, 18].forEach((step, i) => harp(e, out, note(step), t + 0.5 + i * 0.3, A.step * 0.7, 3));
    } else {
      const [steps, every, level] = TUNES[what];
      steps.forEach((step, i) => {
        bell(e, out, note(step), t + i * every, A.step * level, 3.2, 0.5);
        if (what === 'glad' || what === 'leaves') harp(e, out, note(step - 7), t + i * every, A.step * level * 0.7, 2.6);
      });
    }
    out.connect(e.bus.nature);
  }
}
