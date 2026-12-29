// What falling asleep, dreaming and waking up sound like. Nothing in here ever begins suddenly.
import { CONFIG } from '../config.ts';
import type { Dream } from '../world/dreams.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bowl, crystal, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.dreams, any = (from: number, to: number): number => from + Math.random() * (to - from);

export class DreamSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private next = 0;
  private round = 0;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  /** The chord, from low to high: number `i` above `from`. */
  private rung(i: number, from: number): number {
    const steps = [...new Set(this.harmony.chord.map((c) => ((c % 7) + 7) % 7))].sort((a, b) => a - b);
    return this.harmony.pitch(from + 7 * Math.floor(i / steps.length) + steps[i % steps.length]);
  }

  /** Their eyes grow heavy: three notes that sink. */
  drowsy(): void {
    const { e } = this, t = e.now + 0.1;
    [5, 3, 0].forEach((k, i) => reed(e, e.bus.music, this.rung(k, -7), t + i * 3.1, A.sinks * (1 - i * 0.15), 4.6));
  }

  /** The dream begins: a long run downward, and a chord that opens below it. */
  begin(): void {
    const { e, harmony } = this, t = e.now + 0.05;
    for (let i = 0; i < 12; i++) harp(e, e.bus.music, this.rung(13 - i, 0), t + i * 0.19 + i * i * 0.012, A.run * (0.5 + 0.5 * Math.sin((i / 11) * Math.PI)), 3.4);
    harmony.chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c - 7), t + 0.8 + i * 0.7, A.opens, 9, 0.35));
    this.next = 6;
  }

  /** While it lasts. `look`: which one, or null. */
  tick(look: Dream | null, dt: number): void {
    if (!look) return;
    if ((this.next -= dt) > 0) return;
    const { e, harmony } = this, t = e.now + 0.1, out = e.bus.music;
    harmony.advance(look === 'planet' ? 22 : look === 'sea' ? 19 : 6);
    this.next = any(8, 10.5);
    this.round++;
    // Wide and slow. Under water everything lies deeper, and for somebody very small it lies higher.
    const low = look === 'sea' ? -14 : look === 'small' ? 0 : -7;
    harmony.chord.forEach((c, i) => pad(e, out, harmony.pitch(c + low), t + i * any(0.5, 1.1), A.bed * (look === 'sea' ? 1.25 : 1), any(9, 12), look === 'small' ? 0.5 : 0.3));
    if (look === 'planet') bowl(e, out, this.rung(this.round % 3, -14), t + any(2, 5), A.bowl, 9);
    // Drops fall upward, too.
    else if (look === 'small') for (let i = 0; i < 4; i++) harp(e, out, this.rung(3 + i * 2 + (this.round % 2), 7), t + 2.5 + i * any(0.5, 0.8), A.drops * any(0.6, 1), 1.8);
    else crystal(e, out, this.rung(4 + this.round % 4, 0), t + any(3, 5), A.drops, 6, 0.2);
  }

  /** A hand on the planet. It rings like a bowl, and is much larger than any. */
  rings(from: Place, soft = false): void {
    const { e } = this, t = e.now + 0.02, loud = A.planet * (soft ? 0.45 : 1), out = e.place(from, 30, 0.2);
    bowl(e, out, this.rung(0, -14), t, loud, 14);
    bowl(e, out, this.rung(2, -7), t + 0.12, loud * 0.5, 10);
    [4, 6, 9].forEach((k, i) => crystal(e, out, this.rung(k, 0), t + 0.7 + i * 0.55, loud * 0.16, 7, 0.1));
    out.connect(e.bus.music);
  }

  /** Eyes open: the same run, upward and lighter. */
  wake(soft: boolean): void {
    const { e, harmony } = this, t = e.now + (soft ? 0.5 : 0.1);
    harmony.advance(6);
    for (let i = 0; i < 6; i++) harp(e, e.bus.music, this.rung(i, 0), t + i * 0.24, A.run * 0.75, 3);
    pad(e, e.bus.music, this.rung(0, -7), t, A.opens, 7, 0.45);
  }

  /** What they pick up in the morning still sounds like the dream it comes from. */
  keep(dream: Dream, at: Place): void {
    const { e } = this, t = e.now + 0.03, out = e.place(at, 3, 0.8);
    if (dream === 'planet') { bowl(e, out, this.rung(0, 7), t, A.keeps, 6); bowl(e, out, this.rung(2, 7), t + 0.5, A.keeps * 0.6, 5); }
    if (dream === 'small') for (let i = 0; i < 5; i++) crystal(e, out, this.rung(3 + i, 7), t + i * 0.3, A.keeps * 0.5 * (1 - i * 0.12), 3.2, 0.6);
    if (dream === 'sea') {
      // One hears the sea in it: two waves that come in and draw back.
      for (let i = 0; i < 2; i++) {
        const s = t + i * 2.7, wave = e.burst('pink', s, 4), tone = e.filter('bandpass', 420, 0.8), amp = e.gain(0);
        amp.gain.setValueAtTime(0, s);
        amp.gain.linearRampToValueAtTime(A.sea * (1 - i * 0.3), s + 1.3);
        amp.gain.setTargetAtTime(0, s + 1.4, 0.7);
        tone.frequency.setValueAtTime(320, s);
        tone.frequency.linearRampToValueAtTime(1150, s + 1.4);
        tone.frequency.setTargetAtTime(300, s + 1.5, 0.8);
        wave.connect(tone).connect(amp).connect(out);
      }
      reed(e, out, this.rung(0, -7), t + 0.6, A.keeps * 0.8, 5);
    }
    out.connect(e.bus.nature);
  }
}
