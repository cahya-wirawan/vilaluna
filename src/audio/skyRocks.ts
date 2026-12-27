import { CONFIG } from '../config.ts';
import type { SkySecret, SkyWhy } from '../world/skyRocks.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.skyRocks, any = (from: number, to: number): number => from + Math.random() * (to - from);

/** The voices of what waits on the floating rocks. */
export class SkyRockSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  private note(step: number): number { return this.harmony.pitch(this.harmony.settle(step)); }

  /** The notes of the chord, from low to high: number `i` above `from`. Side by side they never clash, and no two are the same. */
  private rung(i: number, from: number): number {
    const steps = [...new Set(this.harmony.chord.map((c) => ((c % 7) + 7) % 7))].sort((a, b) => a - b);
    return this.harmony.pitch(from + 7 * Math.floor(i / steps.length) + steps[i % steps.length]);
  }

  /** Notes one after another, each from a place of its own around `at`. */
  private run(at: Place, count: number, every: number, wide: number, play: (out: AudioNode, t: number, i: number) => void): void {
    const { e } = this;
    for (let i = 0; i < count; i++) {
      const out = e.place({ x: at.x + any(-0.5, 0.5) * wide, y: at.y + any(0, 0.4) * wide, z: at.z + any(-0.5, 0.5) * wide }, 4, 0.7);
      play(out, e.now + 0.04 + i * every * any(0.85, 1.15), i);
      out.connect(e.bus.nature);
    }
  }

  /** A string of the great harp. The first one is the shortest, and the highest. */
  string(index: number, at: Place, loud: number): void {
    const { e } = this, { strings } = CONFIG.skyRocks.harp, t = e.now + 0.02, out = e.place(at, 5, 0.8), f = this.rung(strings - 1 - index, -7);
    harp(e, out, f, t, (loud > 0.7 ? A.string : A.wind) * (0.45 + 0.55 * loud), 3 + index * 0.16);
    // Its wood sings along, very softly.
    if (loud > 0.5) reed(e, out, f, t + 0.05, A.wind * 0.12, 3.4);
    out.connect(e.bus.nature);
  }

  /** A cup tips and its water runs into the next one, or it only rings. The lower, the larger it is, and the deeper. */
  cup(index: number, at: Place, tips: boolean): void {
    const { e } = this, { count } = CONFIG.skyRocks.cups, t = e.now + 0.02, out = e.place(at, 3, 0.9), f = this.rung(count - 1 - index, 7);
    bell(e, out, f, t, A.cup * (tips ? 1 : 0.6), 2.4, 0.4);
    if (tips) {
      const water = e.burst('white', t + 0.15, 0.9), tone = e.filter('bandpass', 1700 - index * 120, 1.6), amp = e.envelope(t + 0.15, A.tip, 0.18, 0.6);
      tone.frequency.setValueAtTime(1900 - index * 120, t + 0.15);
      tone.frequency.linearRampToValueAtTime(900 - index * 40, t + 0.95);
      water.connect(tone).connect(amp).connect(out);
      for (let i = 0; i < 3; i++) this.drop(out, f * 2, t + 0.45 + i * any(0.09, 0.17), A.tip * 0.7);
    }
    out.connect(e.bus.nature);
  }

  /** A drop that falls into water: its note slides up. */
  private drop(out: AudioNode, f: number, t: number, level: number): void {
    const { e } = this, amp = e.envelope(t, level, 0.004, 0.11), o = e.tone('sine', f, t, 0.3, [amp]);
    o.frequency.setValueAtTime(f * 0.7, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.25, t + 0.07);
    o.connect(amp).connect(out);
  }

  /** A foot on the water of the stars. */
  step(at: Place): void {
    const { e } = this, t = e.now + 0.01, out = e.place(at, 3, 1), f = this.note(14 + Math.floor(any(0, 9)));
    crystal(e, out, f, t, A.step, 2.8, 0.4);
    out.connect(e.bus.nature);
  }

  /** The ground breathes out. */
  breath(at: Place, deep: boolean): void {
    const { e } = this, t = e.now + 0.03, out = e.place(at, 4, 0.9), long = deep ? 4.6 : 3, air = e.burst('brown', t, Math.min(4.5, long)), low = e.filter('bandpass', 170, 0.7), amp = e.gain(0), loud = deep ? A.breath : A.puff;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud * 3, t + long * 0.35);
    amp.gain.linearRampToValueAtTime(0, t + long);
    low.frequency.setValueAtTime(130, t);
    low.frequency.linearRampToValueAtTime(deep ? 420 : 260, t + long * 0.4);
    low.frequency.linearRampToValueAtTime(140, t + long);
    air.connect(low).connect(amp).connect(out);
    reed(e, out, this.note(-14), t, loud * 0.8, long * 1.2);
    if (deep) [-7, -3, 0].forEach((s, i) => reed(e, out, this.note(s), t + 0.5 + i * 0.35, loud * 0.4, long));
    out.connect(e.bus.nature);
  }

  /** One of them wakes up. Strings, cups and breaths have a voice of their own. */
  answer(secret: SkySecret, why: SkyWhy): void {
    const { e, harmony } = this, at = { x: secret.x, y: secret.y + CONFIG.skyRocks.high[secret.name], z: secret.z };
    switch (secret.name) {
      // Stars that come together to a picture.
      case 'pool': return this.run(at, 6, 0.42, 1.6, (out, t, i) => crystal(e, out, this.rung(i, 7), t, A.star * (1 - i * 0.09), 5, 0.6));
      // Wings, a few of them or all.
      case 'sleepers': return this.run(at, why === 'hum' ? 16 : 6, 0.13, 3, (out, t, i) => bell(e, out, this.rung(4 + ((i * 3) % 8), 7), t, A.moths * (1 - i * 0.035), 1.5, 0.22));
      case 'lily': return this.run(at, 7, 0.24, 2.4, (out, t, i) => harp(e, out, this.rung(2 + i, 0), t, A.star, 3));
      // The clouds rise like a very slow chord, which comes from everywhere.
      case 'seat': if (why === 'sit') harmony.chord.forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c - 7), e.now + 0.3 + i * 1.7, A.sea, 15, 0.35)); return;
      default:
    }
  }

  /** Somebody gets to one of them for the first time. */
  found(secret: SkySecret): void {
    const { e } = this;
    this.run({ x: secret.x, y: secret.y + 1.2, z: secret.z }, 4, 0.3, 0.6, (out, t, i) => { harp(e, out, this.rung(1 + i * 2, 0), t, A.star, 3); if (i === 3) crystal(e, out, this.rung(8, 0), t + 0.2, A.star * 0.7, 6, 0.3); });
  }

  /** At night, light goes from rock to rock. Each has its note, and all of them make a chord. */
  round(secret: SkySecret, index: number): void {
    const { e } = this, out = e.place(secret, 30, 0.7);
    bowl(e, out, this.rung(index, -7), e.now + 0.03, A.round, 5);
    out.connect(e.bus.nature);
  }
}
