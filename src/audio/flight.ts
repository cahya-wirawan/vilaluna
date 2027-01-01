import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, harp, reed } from './instruments.ts';

const A = CONFIG.glide.voices;
/**
 * taken: somebody takes a parasol leaf. opens: it carries them. lands: they stand on their feet again.
 * star: the seed of such a leaf answers. shy: it flees. found: it comes along. sown: it is in the ground. shoot: it has heard a voice, and
 * grows. unfolds: a leaf opens. painted: a pattern on it is whole. rustles: a hand on one that is rolled up.
 */
export type FlightSound = 'taken' | 'opens' | 'lands' | 'star' | 'shy' | 'found' | 'sown' | 'shoot' | 'unfolds' | 'painted' | 'rustles';

/** The voices of the way up into the great fan tree, and of the leaf that carries people through the air. */
export class FlightSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  private note(step: number): number { return this.harmony.pitch(this.harmony.settle(step)); }

  /** A foot on a leaf. The further up, the higher its note. Only every third leaf has one, the others just give way. */
  step(at: Place, share: number, index: number): void {
    const { e } = this, t = e.now + 0.02, out = e.place(at, 4, 1);
    if (index % 3 === 0) {
      harp(e, out, this.note(Math.round(-7 + share * 24)), t, A.step, 2.6);
      bell(e, out, this.note(Math.round(-7 + share * 24)) * 2, t + 0.04, A.step * 0.25, 2, 0.25);
    } else bowl(e, out, this.note(-10 + Math.round(share * 7)), t, A.step * 0.3, 1.1);
    out.connect(e.bus.nature);
  }

  /** Air goes through something thin. */
  private breath(out: AudioNode, t: number, level: number, pitch: number, long = 0.7): void {
    const { e } = this, air = e.hiss('pink'), tone = e.filter('bandpass', pitch, 0.9);
    tone.frequency.setValueAtTime(pitch * 0.6, t);
    tone.frequency.linearRampToValueAtTime(pitch * 1.3, t + long * 0.4);
    tone.frequency.linearRampToValueAtTime(pitch * 0.7, t + long);
    air.connect(tone).connect(e.envelope(t, A.opens * 1.3 * level, long * 0.35, long * 0.8)).connect(out);
    air.stop(t + long * 1.5 + 0.4);
  }

  play(what: FlightSound, at: Place): void {
    const { e } = this, t = e.now + 0.03, out = e.place(at, 6, 0.6);
    if (what === 'taken') [2, 4, 7, 9, 11].forEach((step, i) => harp(e, out, this.note(step), t + i * 0.16, A.step * 1.1, 2.6));
    else if (what === 'star') [14, 18, 21].forEach((step, i) => bell(e, out, this.note(step), t + i * 0.34, A.step * 0.62, 3.6, 0.5));
    else if (what === 'found') [4, 7, 11, 14, 18].forEach((step, i) => { harp(e, out, this.note(step), t + i * 0.13, A.step * 0.74, 2.6); if (i > 2) bell(e, out, this.note(step) * 2, t + i * 0.13 + 0.05, A.step * 0.2, 2.4, 0.3); });
    else if (what === 'sown') { bowl(e, out, this.note(-10), t, A.opens * 0.8, 3.6); [7, 4, 0].forEach((step, i) => harp(e, out, this.note(step), t + 0.1 + i * 0.2, A.step * 0.8, 2.6)); }
    else if (what === 'shoot') { [-7, 0].forEach((step, i) => reed(e, out, this.note(step), t + i * 0.5, A.chord * 0.9, 5)); [0, 4, 7, 11].forEach((step, i) => harp(e, out, this.note(step), t + 0.4 + i * 0.42, A.step * 0.7, 3)); }
    else if (what === 'painted') [0, 7, 4, 11, 9, 16].forEach((step, i) => harp(e, out, this.note(step), t + i * 0.19, A.step * 0.95, 3.2));
    else if (what === 'shy' || what === 'rustles') this.breath(out, t, what === 'shy' ? 1 : 0.6, what === 'shy' ? 1500 : 620);
    else if (what === 'unfolds') {
      this.breath(out, t, 1.2, 700, 2.4);
      [-7, 0, 7].forEach((step, i) => reed(e, out, this.note(step), t + 0.3 + i * 0.5, A.chord * 0.85, 6));
      [4, 9, 11, 16].forEach((step, i) => harp(e, out, this.note(step), t + 0.9 + i * 0.4, A.step * 0.9, 3.4));
    }
    else if (what === 'lands') { bowl(e, out, this.note(-7), t, A.opens * 0.7, 3); harp(e, out, this.note(4), t + 0.12, A.step * 0.8, 2.2); harp(e, out, this.note(0), t + 0.3, A.step * 0.7, 2.4); }
    else {
      // The leaf fills with air: a breath, and a wide chord that stays behind.
      const air = e.hiss('pink'), tone = e.filter('bandpass', 420, 0.8), amp = e.envelope(t, A.opens * 2.4, 0.35, 1.1);
      tone.frequency.setValueAtTime(260, t);
      tone.frequency.linearRampToValueAtTime(1150, t + 0.5);
      tone.frequency.linearRampToValueAtTime(480, t + 1.6);
      air.connect(tone).connect(amp).connect(out);
      air.stop(t + 2.6);
      [-7, 0, 4, 9].forEach((step, i) => reed(e, out, this.note(step), t + 0.12 + i * 0.14, A.chord * (1 - i * 0.12), 5));
      [7, 11, 14].forEach((step, i) => harp(e, out, this.note(step), t + 0.35 + i * 0.19, A.step * 0.9, 3));
    }
    out.connect(e.bus.nature);
  }
}
