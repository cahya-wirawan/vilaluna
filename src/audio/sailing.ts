// The voices of the wandering leaf and of the ripple lilies.
import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, harp, reed } from './instruments.ts';

const V = CONFIG.boat.voice;
/** comes: somebody has called it. here: it lies beside them already. on, off: a foot on it. shore: it touches one. deep: something answers from the well below. */
export type SailingSound = 'comes' | 'here' | 'on' | 'off' | 'shore' | 'deep';

export class SailingSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  /** The water that runs along the leaf. */
  private readonly run: { panner: PannerNode; low: GainNode; high: GainNode; tone: BiquadFilterNode };
  private lap = 2;

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
    const panner = e.place({ x: 0, y: 0, z: 0 }, 2.6, 1.2), low = e.gain(0), high = e.gain(0), tone = e.filter('bandpass', 520, 0.6);
    e.hiss('brown', 0.9).connect(e.filter('lowpass', 420, 0.4)).connect(low).connect(panner);
    e.hiss('pink', 0.8).connect(tone).connect(high).connect(panner);
    panner.connect(e.bus.nature);
    this.run = { panner, low, high, tone };
  }

  private note(step: number): number { return this.harmony.pitch(this.harmony.settle(step)); }

  /** `pace`: metres per second through the water. `ear`: where somebody listens. */
  tick(dt: number, at: Place, pace: number, ear: Place): void {
    const { e, run } = this, near = Math.hypot(at.x - ear.x, at.z - ear.z) < 40, k = near ? Math.min(1.3, Math.abs(pace)) : 0;
    e.move(run.panner, at);
    e.to(run.low.gain, V.water * 1.5 * k * k * 0.5, 0.5);
    e.to(run.high.gain, V.water * 0.34 * k * k, 0.5);
    e.to(run.tone.frequency, 460 + k * 260, 0.6);
    // Now and then a small wave laps against it, also while it lies still.
    if (!near || (this.lap -= dt * (0.5 + k)) > 0) return;
    this.lap = 1.4 + Math.random() * 2.6;
    const t = e.now + 0.03, amp = e.envelope(t, V.water * (0.3 + 0.35 * k), 0.09, 0.5), body = e.filter('bandpass', 260 + Math.random() * 240, 1.8);
    body.frequency.setValueAtTime(240 + Math.random() * 120, t);
    body.frequency.linearRampToValueAtTime(520 + Math.random() * 260, t + 0.22);
    e.burst('pink', t, 0.8, [amp, body]).connect(body).connect(amp).connect(run.panner);
  }

  play(what: SailingSound, at: Place, hard = 1): void {
    const { e } = this, t = e.now + 0.03, out = e.place(at, what === 'deep' ? 9 : 5, 0.8);
    if (what === 'on') { bowl(e, out, this.note(-10), t, V.step, 4); [0, 4, 7, 9].forEach((s, i) => harp(e, out, this.note(s), t + 0.3 + i * 0.22, V.step * 0.42, 3)); reed(e, out, this.note(-7), t + 0.2, V.step * 0.16, 5); }
    else if (what === 'off') { bowl(e, out, this.note(-7), t, V.step * 0.7, 3); harp(e, out, this.note(4), t + 0.2, V.step * 0.34, 2.4); harp(e, out, this.note(0), t + 0.45, V.step * 0.3, 2.6); }
    else if (what === 'comes') [-3, 0, 4].forEach((s, i) => { reed(e, out, this.note(s), t + 0.5 + i * 0.55, V.step * 0.22, 4); harp(e, out, this.note(s + 7), t + 0.6 + i * 0.55, V.step * 0.16, 3); });
    else if (what === 'here') { reed(e, out, this.note(0), t + 0.2, V.step * 0.16, 3); harp(e, out, this.note(7), t + 0.35, V.step * 0.22, 2.6); }
    else if (what === 'shore') bowl(e, out, this.note(-14), t, V.step * (0.16 + 0.3 * hard), 1.6);
    else [-17, -14, -10, -12].forEach((s, i) => { reed(e, out, this.note(s), t + 1.6 + i * 1.5, V.step * 0.42, 6); bowl(e, out, this.note(s) / 2, t + 1.6 + i * 1.5, V.step * 0.24, 5); });
    out.connect(e.bus.nature);
  }

  /** A lily opens. `step`: how many of its group are open already. Each group begins somewhere else. */
  lily(at: Place, step: number, group: number): void {
    const { e } = this, t = e.now + 0.02, out = e.place(at, 4, 0.9), n = [0, 2, 4, 7, 9, 11, 14][step % 7] + [0, 2, -3, 4, 0, -5, 2][group % 7];
    bell(e, out, this.note(n + 7), t, V.lily * 0.6, 3.4, 0.35);
    harp(e, out, this.note(n), t + 0.03, V.lily, 3);
    out.connect(e.bus.music);
  }

  /** All of them are open. `whole`: and nobody sleeps any more, on the whole lake. */
  chord(at: Place, whole: boolean, again: boolean): void {
    const { e } = this, t = e.now + 0.7, out = e.place(at, 9, 0.7), loud = V.chord * (again ? 0.55 : 1);
    [-7, 0, 4, 7, 11, ...(whole ? [14, 16] : [])].forEach((s, i) => { reed(e, out, this.note(s), t + i * 0.13, loud * 0.5 * (1 - i * 0.06), whole ? 9 : 6); harp(e, out, this.note(s + 7), t + 0.5 + i * 0.2, loud * 0.9, 3.6); });
    if (whole) [18, 21, 23, 25, 28].forEach((s, i) => bell(e, out, this.note(s), t + 2 + i * 0.24, loud * 0.4, 4, 0.3));
    out.connect(e.bus.music);
  }
}
