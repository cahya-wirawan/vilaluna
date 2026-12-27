// Voices from the crown of the great fan tree: quick, bright trills of the sailkins and their wings, and the round of the noddlings.
import { CONFIG } from '../config.ts';
import type { Noddling, NoddlingSound } from '../wildlife/noddlings.ts';
import type { NestlingSound } from '../wildlife/nestlings.ts';
import type { SailkinSound } from '../wildlife/sailkins.ts';
import type { Treetop as Life } from '../wildlife/treetop.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';

const K = CONFIG.wildlife.sailkins.voice, N = CONFIG.wildlife.noddlings.voice, any = (from: number, to: number) => from + Math.random() * (to - from);

export class Treetop {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly carried: { panner: PannerNode; at: Place; until: number }[] = [];
  private ear: Place = { x: 0, y: 0, z: 0 };

  constructor(e: Engine, harmony: Harmony, life: Life) {
    this.e = e; this.harmony = harmony;
    for (const s of life.sailkins.all) s.onSound = (what) => this.sailkin(s, what);
    life.nestlings.onSound = (who, what) => (what === 'wings' || what === 'purr' ? this.sailkin(who, what) : this.peep(who, what));
    for (const n of life.noddlings.all) n.onSound = (what, step) => this.noddling(n, what, step);
  }

  private away(p: Place): number { return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z); }

  /** A sound that stays with whoever makes it. */
  private carry(at: Place, near: number, seconds: number): PannerNode {
    const panner = this.e.place(at, near, 1.1, true);
    panner.connect(this.e.bus.animals);
    this.carried.push({ panner, at, until: this.e.now + seconds });
    return panner;
  }

  /** Young ones have thin, high voices that slide up. If somebody hums, they try to sing the same note. */
  private peep(s: Place & { size: number }, what: NestlingSound): void {
    const { e, harmony } = this, loud = CONFIG.audio.skyRocks.peep;
    if (this.away(s) > 26) return;
    const out = this.carry(s, 1.8, 2), many = what === 'answer' ? 1 : Math.random() < 0.5 ? 2 : 3, base = 24 + Math.round((0.6 - s.size) * 40);
    for (let i = 0; i < many; i++) {
      const at = e.now + 0.02 + (what === 'answer' ? Math.random() * 0.5 : i * any(0.13, 0.19)), f = harmony.pitch(harmony.settle(base + (what === 'answer' ? 2 : i))), long = what === 'answer' ? 0.42 : 0.07, amp = e.envelope(at, loud * (0.7 + 0.3 * Math.random()), 0.01, long), o = e.tone('sine', f, at, long * 3 + 0.2), over = e.gain(0.1), high = e.tone('triangle', f * 2, at, long * 2 + 0.1);
      o.frequency.setValueAtTime(f * 0.86, at);
      o.frequency.exponentialRampToValueAtTime(f, at + 0.05);
      o.connect(amp); high.connect(over).connect(amp); amp.connect(out);
    }
  }

  private sailkin(s: Place & { size: number }, what: SailkinSound): void {
    const { e, harmony } = this;
    if (this.away(s) > 45) return;
    const t = e.now + 0.02, top = 18 + Math.round((1.2 - s.size) * 16);
    if (what === 'wings') {
      // A leaf that is shaken open.
      const out = this.carry(s, 1.6, 1.2), amp = e.gain(0), tone = e.filter('bandpass', any(1300, 1900), 0.7);
      amp.gain.setValueAtTime(0, t);
      for (let i = 0; i < 3; i++) { amp.gain.linearRampToValueAtTime(K.wings * (1 - i * 0.25), t + i * 0.09 + 0.03); amp.gain.linearRampToValueAtTime(K.wings * 0.1, t + i * 0.09 + 0.085); }
      amp.gain.linearRampToValueAtTime(0, t + 0.5);
      e.burst('pink', t, 0.6, [amp, tone]).connect(tone).connect(amp).connect(out);
      return;
    }
    if (what === 'purr') { this.purr(s, harmony.pitch(harmony.settle(4)), K.trill * 1.1, 4.4); return; }
    // Three or four quick steps up, the last one held.
    const steps = what === 'trill' ? [0, 2, 4, 7] : [0, 3], out = this.carry(s, 2.2, 2.2);
    steps.forEach((n, i) => {
      const last = i === steps.length - 1, f = harmony.pitch(harmony.settle(top + n - 4)), at = t + i * 0.105, amp = e.envelope(at, K.trill * (last ? 1 : 0.7), 0.012, last ? 0.55 : 0.13), o = e.tone('sine', f, at, last ? 1.2 : 0.4), over = e.gain(0.14), high = e.tone('triangle', f * 2, at, last ? 0.8 : 0.3);
      o.frequency.setValueAtTime(f * 0.93, at);
      o.frequency.linearRampToValueAtTime(f, at + 0.05);
      if (last) o.frequency.linearRampToValueAtTime(f * 1.03, at + 0.5);
      o.connect(amp); high.connect(over).connect(amp); amp.connect(out);
    });
  }

  private noddling(n: Noddling, what: NoddlingSound, step: number): void {
    const { e, harmony } = this;
    if (this.away(n) > 40) return;
    if (what === 'purr') { this.purr(n, harmony.pitch(harmony.settle(0)), N.purr, 4.4); return; }
    // A round, hollow "hoo" with a little breath. Startled ones only peep.
    const t = e.now + 0.02, f = what === 'peep' ? harmony.pitch(harmony.settle(16)) : harmony.pitch(harmony.settle(5 + step)), long = what === 'peep' ? 0.12 : 0.62, out = this.carry(n, 2.4, long + 2), amp = e.gain(0), o = e.tone('sine', f, t, long + 0.9), over = e.gain(0.1), third = e.tone('sine', f * 3, t, long + 0.4), breath = e.gain(0.22), pipe = e.filter('bandpass', f * 2, 6);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(N.note * (what === 'peep' ? 0.5 : 1), t + 0.07);
    amp.gain.setTargetAtTime(0, t + long * 0.45, long * 0.32);
    o.frequency.setValueAtTime(f * 0.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    o.frequency.linearRampToValueAtTime(f * 0.985, t + long);
    e.burst('pink', t, long, [breath, pipe]).connect(pipe).connect(breath).connect(amp);
    o.connect(amp); third.connect(over).connect(amp); amp.connect(out);
  }

  private purr(who: Place, f: number, loud: number, seconds: number): void {
    const { e } = this, t = e.now + 0.02, out = this.carry(who, 1.1, seconds + 1), amp = e.gain(0), roll = e.gain(0.55), depth = e.gain(0.45), soft = e.filter('lowpass', 620, 0.4), beat = e.tone('sine', any(17, 21), t, seconds + 0.6, [depth]), low = e.tone('triangle', f / 4, t, seconds + 0.6, [roll, soft]), mid = e.tone('sine', f / 2, t, seconds + 0.6);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud, t + 0.6);
    amp.gain.setValueAtTime(loud, t + seconds - 1.2);
    amp.gain.linearRampToValueAtTime(0, t + seconds);
    beat.connect(depth).connect(roll.gain);
    low.connect(roll); mid.connect(roll); roll.connect(soft).connect(amp).connect(out);
  }

  /** Runs ten times per second. */
  tick(ear: Place): void {
    this.ear = ear;
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const s = this.carried[i];
      if (this.e.now > s.until) { s.panner.disconnect(); this.carried.splice(i, 1); } else this.e.move(s.panner, s.at, 0.1);
    }
  }
}
