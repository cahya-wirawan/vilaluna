import { CONFIG } from '../config.ts';
import type { Deep } from '../world/deep.ts';
import type { DeepReach } from '../world/deepAnswers.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, crystal, harp } from './instruments.ts';

const A = CONFIG.audio.deep;

/** What there is to hear below the surface: the water itself, bubbles, bells, the beat of the lanterns, and the song of the moonwhale. */
export class Depths {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly deep: Deep;
  /** What the player has hummed last. */
  private readonly motif: readonly number[];
  private readonly body: GainNode;
  private readonly rush: GainNode;
  private readonly tone: BiquadFilterNode;
  private wait = 2;

  constructor(e: Engine, harmony: Harmony, deep: Deep, motif: readonly number[]) {
    this.e = e; this.harmony = harmony; this.deep = deep; this.motif = motif;
    // A low, slow hush that is felt more than heard, and above it the water that runs past the ears of a swimmer.
    this.body = e.gain(0);
    e.hiss('brown', 0.6).connect(e.filter('lowpass', 210, 0.5)).connect(this.body).connect(e.bus.cave);
    this.rush = e.gain(0);
    this.tone = e.filter('bandpass', 340, 0.8);
    e.hiss('pink', 0.7).connect(this.tone).connect(this.rush).connect(e.bus.cave);
  }

  /** Runs ten times per second. `under`: 1 below the surface. `far`: how far down, 0..1. */
  tick(under: number, far: number, speed: number): void {
    const { e, deep } = this, quick = Math.min(1, speed / CONFIG.diving.briskSpeed);
    e.to(this.body.gain, under * A.body * (0.7 + 0.5 * far), under ? 0.25 : 0.06);
    e.to(this.rush.gain, under * A.rush * (0.06 + quick ** 1.4), under ? 0.35 : 0.06);
    e.to(this.tone.frequency, 260 + 330 * quick, 0.4);
    if (!under || !deep.inside || (this.wait -= 0.1) > 0) return;
    // Now and then one hears the columns of bubbles.
    this.wait = 0.8 + Math.random() * 2.6;
    const { vents } = deep.plan, [x, y, z] = vents[Math.floor(Math.random() * vents.length)];
    this.bubbles({ x, y: y + 0.6, z }, 3 + Math.floor(Math.random() * 4), 0.7);
  }

  /** Round little voices that climb, each as its bubble gets free. */
  bubbles(at: Place, count: number, loud = 1): void {
    const { e } = this, out = e.place(at, 2, 1, true);
    let t = e.now + 0.01;
    for (let i = 0; i < count; i++) {
      const f = 260 + 620 * Math.random() ** 1.6, long = 0.05 + 0.07 * Math.random(), amp = e.envelope(t, A.bubble * loud * (0.4 + 0.6 * Math.random()), 0.006, long), o = e.tone('sine', f, t, 0.4, i === count - 1 ? [amp, out] : [amp]);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (1.5 + 0.5 * Math.random()), t + long * 1.4);
      o.connect(amp).connect(out);
      t += 0.04 + 0.13 * Math.random();
    }
    out.connect(e.bus.cave);
  }

  /** The surface closes above someone, or opens again. */
  through(at: Place, down: boolean): void {
    const { e } = this, t = e.now + 0.01, out = e.place(at, 3, 1), long = down ? 0.9 : 0.5, soft = e.filter('lowpass', 900, 0.7), amp = e.envelope(t, A.through * (down ? 1 : 0.7), down ? 0.03 : 0.012, long);
    soft.frequency.setValueAtTime(down ? 1500 : 500, t);
    soft.frequency.exponentialRampToValueAtTime(down ? 160 : 3800, t + long * 0.6);
    e.burst('pink', t, long * 1.6, [soft, amp, out]).connect(soft).connect(amp).connect(out).connect(e.bus.cave);
    this.bubbles(at, down ? 9 : 4, down ? 1.1 : 0.7);
  }

  /** A water bell. The first ones know the notes of the songs. */
  bell(at: Place, which: number, strength: number): void {
    const { e, harmony, deep } = this, out = e.place(at, 6, 0.75), t = e.now + 0.02;
    out.connect(e.bus.voice);
    if (which >= deep.plan.voices) return bell(e, out, harmony.pitch(harmony.settle(10 + (which % 9))), t, A.bell * 0.5 * strength, 2.6, 0.2);
    const f = (which < 8 ? harmony.note(which) : harmony.pitch([11, 14][which - 8] ?? 14)) * 2;
    crystal(e, out, f, t, A.bell * (0.35 + 0.65 * strength), 5.4 - which * 0.22, 0.45);
    // A soft low hum lies below each of them.
    const amp = e.envelope(t, A.bell * 0.5 * strength, 0.12, 2.4), low = e.tone('sine', f / 2, t, 4, [amp]);
    low.connect(amp).connect(out);
  }

  /** All lanterns close at once: a slow heart, very far down. */
  beat(at: Place, share: number): void {
    const { e, harmony } = this, t = e.now + 0.02, out = e.place(at, 7, 0.7), f = harmony.pitch(-7), amp = e.envelope(t, A.beat * share, 0.09, 1), o = e.tone('sine', f, t, 2.4, [amp, out]);
    o.frequency.setValueAtTime(f * 1.12, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.3);
    o.connect(amp).connect(out).connect(e.bus.deep);
  }

  /** What a hand wakes. Bells and the whale have voices of their own. */
  touch(kind: DeepReach['kind'] | 'surface', at: Place): void {
    const { e, harmony } = this;
    if (kind === 'waterbell' || kind === 'whale') return;
    if (kind === 'weed') return this.bubbles(at, 5, 0.8);
    const out = e.place(at, 2.6, 1), t = e.now + 0.02, note = (step: number) => harmony.pitch(harmony.settle(step));
    out.connect(e.bus.voice);
    if (kind === 'drifter') [4, 9, 12].forEach((step, i) => bell(e, out, note(step), t + i * 0.14, A.touch * (0.7 - i * 0.16), 3, 0.14));
    else if (kind === 'anemone') [4, 2, 0].forEach((step, i) => harp(e, out, note(step), t + i * 0.07, A.touch * 0.55, 1.4));
    else if (kind === 'shelf') [2, 6].forEach((step, i) => harp(e, out, note(step), t + i * 0.12, A.touch * 0.6, 2.2));
    else if (kind === 'sap') [-7, -3, 0, 4, 7].forEach((step, i) => harp(e, out, note(step), t + i * 0.17, A.touch * (0.9 - i * 0.1), 3.2));
    else if (kind === 'surface') bell(e, out, note(7), t, A.touch * 0.6, 3.4, 0.2);
    else {
      const puff = e.envelope(t, A.touch * 1.6, 0.03, 0.5), dull = e.filter('lowpass', 420, 0.5);
      e.burst('pink', t, 0.8, [puff, dull]).connect(dull).connect(puff).connect(out);
      this.bubbles(at, 4, 0.6);
    }
  }

  /** The moonwhale sings: long notes that glide into each other. It begins an octave below what it has heard. `at`: where it is now. */
  song(seconds: number, why: 'alone' | 'answer' | 'touch', at: () => Place): void {
    const { e, harmony } = this, heard = why === 'answer' ? this.motif.at(-1) : undefined, first = heard === undefined ? -4 : heard - 7, shapes = why === 'touch' ? [[0, 4, 2]] : [[0, -3, 2, -1], [0, 4, 1, -3], [0, 2, -2, 0]], shape = shapes[Math.floor(Math.random() * shapes.length)];
    const steps = shape.map((s) => harmony.settle(Math.max(-9, Math.min(5, first + s)))), t = e.now + 0.05, end = t + seconds, each = seconds / steps.length, loud = A.whale * (why === 'alone' ? 0.6 : 1);
    const out = e.place(at(), 9, 0.8), amp = e.gain(0), throat = e.filter('bandpass', 260, 0.7), chest = e.filter('lowpass', 700, 0.4), mix = e.gain(0.9), warm = e.gain(0.75);
    amp.gain.setValueAtTime(0, t);
    steps.forEach((_, i) => {
      const from = t + i * each;
      amp.gain.linearRampToValueAtTime(loud * (i ? 1 : 0.9), from + each * 0.42);
      amp.gain.linearRampToValueAtTime(loud * (i === steps.length - 1 ? 0 : 0.42), from + each);
    });
    const chain: AudioNode[] = [amp, throat, chest, mix, warm, out], voices: [OscillatorType, number, number][] = [['triangle', 1, 0.6], ['sine', 2.003, 0.34], ['sine', 3.001, 0.13], ['sawtooth', 1.002, 0.1]];
    const wave = e.tone('sine', 0.9, t, seconds + 1), depth = e.gain(harmony.pitch(steps[0]) * 0.012);
    wave.connect(depth);
    voices.forEach(([type, times, level], i) => {
      const o = e.tone(type, harmony.pitch(steps[0]) * times, t, seconds + 1, i ? [] : chain), g = e.gain(level);
      chain.push(g);
      // Into each note from below or above, slowly, like something very large that turns.
      o.frequency.setValueAtTime(harmony.pitch(steps[0]) * times * 0.8, t);
      steps.forEach((s, k) => o.frequency.setTargetAtTime(harmony.pitch(s) * times, t + k * each, k ? 0.34 : 0.22));
      o.frequency.setTargetAtTime(harmony.pitch(steps.at(-1)!) * times * 0.84, end - 0.5, 0.4);
      depth.connect(o.frequency);
      o.connect(g);
      g.connect(throat); g.connect(warm);
    });
    chain.push(depth);
    throat.frequency.setValueAtTime(200, t);
    throat.frequency.linearRampToValueAtTime(420, t + seconds * 0.55);
    throat.frequency.linearRampToValueAtTime(220, end);
    throat.connect(mix).connect(chest); warm.connect(chest);
    chest.connect(amp).connect(out).connect(e.bus.deep);
    this.singing = { out, at, until: end };
  }
  private singing: { out: PannerNode; at: () => Place; until: number } | null = null;

  /** The song comes from where the whale is. */
  follow(): void {
    const { singing: s, e } = this;
    if (!s) return;
    if (e.now > s.until) this.singing = null;
    else e.move(s.out, s.at());
  }
}
