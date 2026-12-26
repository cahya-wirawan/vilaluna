import { CONFIG } from '../config.ts';
import type { Find, Why } from '../world/finds.ts';
import type { Engine } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.finds;

/** The voices of what the young grazer shows. All of them are small: one hears them only from close by. */
export class FindSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
  }

  /** One of them wakes up, or answers. */
  answer(find: Find, why: Why): void {
    const { e, harmony } = this, t = e.now + 0.04, chance = Math.random, place = { x: find.x, y: find.y + CONFIG.finds.high[find.name], z: find.z };
    // Notes one after another, each on the next step of the chord. Every one has a place of its own.
    const run = (steps: number[], every: number, wide: number, play: (out: AudioNode, f: number, t: number, i: number) => void, delay = 0) => {
      let last = -99;
      steps.forEach((s, i) => {
        const step = harmony.settle(s) <= last && s > last ? last + 1 : harmony.settle(s), panner = e.place({ x: place.x + (chance() - 0.5) * wide, y: place.y + chance() * wide * 0.4, z: place.z + (chance() - 0.5) * wide }, 3.5, 0.6);
        last = step;
        play(panner, harmony.pitch(step), t + delay + i * every * (0.8 + 0.4 * chance()), i);
        panner.connect(e.bus.nature);
      });
    };
    switch (find.name) {
      // Wings, each as light as a grain of glass.
      case 'moths': return run([14, 16, 18, 21, 19, 23, 25, 22, 26, 28], 0.17, 2.4, (out, f, at, i) => bell(e, out, f, at, A.moths * (1 - i * 0.06), 1.5, 0.25));
      // A forest that is no higher than a hand has strings to match.
      case 'grove': return run([14, 16, 18, 21, 23, 21, 25, 28], 0.2, 0.9, (out, f, at, i) => harp(e, out, f, at, A.grove * (0.7 + 0.05 * i), 1.7));
      case 'star': return run([7, 14, 18, 25], 0.42, 0.3, (out, f, at, i) => crystal(e, out, f, at, A.star * (1 - i * 0.2), 5.5, 0.6));
      case 'flower':
        if (why === 'shut' || why === 'shy') return run(why === 'shut' ? [7] : [11, 7], 0.3, 0.1, (out, f, at) => bell(e, out, f, at, A.flower, 1.8, 0.15));
        run([4, 7, 9, 11, 14, 16, 18, 21], 0.3, 0.8, (out, f, at) => harp(e, out, f, at, A.flower * 1.3, 3));
        return run([0, 14], 1.9, 0.2, (out, f, at) => crystal(e, out, f, at, A.flower * 0.8, 6, 0.3), 0.6);
      // Somebody large has slept here. What is left of them is a very low and warm note.
      case 'bed':
        run([-7, -3], 0.7, 0.4, (out, f, at) => bowl(e, out, f, at, A.bed, 6));
        return why === 'sit' ? harmony.chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c - 7), t + 0.6 + i * 0.9, A.bed * 0.34, 11, 0.3)) : undefined;
      // Drops into still water, one for each toe.
      case 'print': return run([11, 14, 9, 16, 7], 0.36, 1.2, (out, f, at, i) => bell(e, out, f, at, A.print * (1 - i * 0.12), 0.9, 0.5));
      case 'breath':
        run([-7], 0, 0.1, (out, f, at) => reed(e, out, f, at, A.breath, 7));
        return run([-14, -10], 1.3, 0.3, (out, f, at) => pad(e, out, f, at, A.breath * 1.6, 6, 0.1), 0.4);
    }
  }
}
