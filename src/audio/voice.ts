import { CONFIG } from '../config.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { secondsOf, startsOf, type Melody } from '../world/melody.ts';
import { bell, bowl, harp, reed } from './instruments.ts';

const A = CONFIG.audio.voice, H = CONFIG.hum;
/** Where the nose resonates for a note. It follows the voice half of the way, so that low and high notes are about equally loud. */
const noseOf = (f: number) => 290 * Math.sqrt(f / 262);

/** What the player hums: one of the eight notes of a song, a step of the scale, or as high as they look, in degrees. */
export type Tone = { readonly note: number } | { readonly step: number } | { readonly up: number };

/** What a hand can lie on, apart from animals. */
export type Touched = 'tree' | 'lantern' | 'sail' | 'flower' | 'globe' | 'fern' | 'raft' | 'stone' | 'crystal' | 'water' | 'spring' | 'root' | 'ground' | 'sapling' | 'seed' | 'soil' | 'sprout' | 'back';

/** The player's own hum, the flowers that answer it, and the notes that come from a touch. */
export class Voice {
  /** Steps of the last few hums. The music likes to pick them up later. */
  readonly motif: number[] = [];
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private step = 2;
  private note: { amp: GainNode; oscillators: OscillatorNode[]; chain: AudioNode[]; depth: GainNode; nose: BiquadFilterNode; f: number; quick: boolean } | null = null;
  /** Where the look was when this hum began, and which note that was. */
  private from = { up: 0, step: 2 };

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
  }

  /**
   * Starts to hum. Someone who looks up hums higher than someone who looks down. Whoever looks where they looked before moves on
   * to a neighbouring note, so a few hums in a row make a small tune.
   */
  begin(tone: Tone = { up: this.from.up }): void {
    this.end();
    const { e } = this, t = e.now + 0.01, quick = 'step' in tone, f = 'note' in tone ? this.harmony.note(tone.note) : quick ? this.remember(tone.step) : this.choose(tone.up);
    this.build(f, t, quick);
  }

  private choose(up: number): number {
    const { harmony, from } = this, goal = 3 + Math.min(5, Math.max(-5, up / H.noteDeg)), moved = Math.abs(up - from.up) > H.noteDeg, leap = [2, -2, 1, 3, -1, -3][Math.floor(Math.random() * 6)];
    let next = harmony.settle(moved ? goal : this.step + leap);
    if (Math.abs(next - goal) > 3.5 || (!moved && next === this.step)) next = harmony.settle(goal);
    this.from = { up, step: next };
    return this.remember(next);
  }

  /** The look goes up or down while the player hums, and the voice slides to another note. */
  lean(tone: Tone): void {
    const { note, e } = this;
    if (!note) return;
    let f: number;
    if ('note' in tone) f = this.harmony.note(tone.note);
    else if ('step' in tone) { if (tone.step === this.step) return; f = this.remember(tone.step); }
    else {
      const wish = Math.min(9, Math.max(-3, this.from.step + (tone.up - this.from.up) / H.noteDeg)), next = this.harmony.settle(wish);
      // It holds on to a note until another one is clearly closer.
      if (next === this.step || Math.abs(wish - this.step) - Math.abs(wish - next) < H.hold) return;
      f = this.remember(next);
    }
    if (Math.abs(f / note.f - 1) < 1e-3) return;
    note.f = f;
    for (const o of note.oscillators.slice(0, 3)) { o.frequency.cancelScheduledValues(e.now); o.frequency.setTargetAtTime(f, e.now, 0.065); }
    e.to(note.nose.frequency, noseOf(f), 0.08);
    note.depth.gain.cancelScheduledValues(e.now);
    note.depth.gain.setTargetAtTime(f * 0.007, e.now, 0.3);
  }

  /**
   * A plant, or a seed, hums what it has been taught: softer than a person, with a grain of glass on each note. Notes without a
   * silence between them are sung in one breath. What it returns lets it fall silent.
   */
  recall(melody: Melody, at: Place, loud = 1, lead = 0.05): () => void {
    const { e, harmony } = this, t = e.now + lead, all = secondsOf(melody), starts = startsOf(melody), beat = CONFIG.gift.tune.beat, level = A.hum * loud * 2.1;
    if (!melody.length) return () => {};
    const out = e.place(at, 4, 0.9), whole = e.gain(1), amp = e.gain(0), soft = e.filter('lowpass', 1500, 0.5), nose = e.filter('bandpass', 420, 0.8), depth = e.gain(0), seconds = all + 2.6;
    const first = harmony.pitch(melody[0].step), voices = (['triangle', 'sine'] as const).map((type, i) => { const o = e.tone(type, first, t, seconds, i ? [] : [amp, soft, nose, depth, whole, out]), g = e.gain([0.55, 0.45][i]); o.detune.value = i ? -5 : 4; o.connect(g); g.connect(nose); g.connect(soft); return o; });
    const wave = e.tone('sine', 4.7, t, seconds);
    wave.connect(depth);
    for (const o of voices) depth.connect(o.frequency);
    nose.connect(soft).connect(amp).connect(whole).connect(out).connect(e.bus.voice);
    melody.forEach((n, i) => {
      const from = t + starts[i], to = from + n.long * beat, f = harmony.pitch(n.step), breath = i === 0 || melody[i - 1].rest > 0;
      for (const o of voices) if (breath) o.frequency.setValueAtTime(f, from); else o.frequency.setTargetAtTime(f, from, 0.05);
      depth.gain.setTargetAtTime(f * 0.006, from + 0.2, 0.3);
      if (breath) amp.gain.setTargetAtTime(level, from, 0.07);
      if (n.rest > 0 || i === melody.length - 1) amp.gain.setTargetAtTime(0, to - 0.04, 0.16);
      bell(e, whole, f * 2, from + 0.02, A.touch * loud * 0.22, 1.9, 0.2);
    });
    return () => { whole.gain.setTargetAtTime(0, e.now, 0.12); };
  }

  private remember(step: number): number {
    this.step = step;
    this.motif.push(step);
    if (this.motif.length > 5) this.motif.shift();
    return this.harmony.pitch(step);
  }

  /** `quick`: it is there at once and ends soon, for notes that follow each other. */
  private build(f: number, t: number, quick: boolean): void {
    const { e } = this, amp = e.gain(0), lips = e.filter('lowpass', 880, 0.6), nose = e.filter('bandpass', noseOf(f), 1.1), head = e.filter('bandpass', 1020, 5), body = e.gain(1.3), shine = e.gain(0.32), breath = e.gain(0.05);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(A.hum, t + (quick ? 0.08 : 0.28));
    const oscillators = (['sawtooth', 'triangle', 'sine'] as const).map((type, i) => {
      const o = new OscillatorNode(e.ctx, { type, frequency: f * 0.95 }), g = e.gain([0.4, 0.55, 0.3][i]);
      o.frequency.setValueAtTime(f * 0.95, t);
      o.frequency.setTargetAtTime(f, t, 0.07);
      o.detune.value = [4, -4, 0][i];
      o.connect(g);
      g.connect(nose); g.connect(head);
      o.start(t);
      return o;
    });
    const wave = new OscillatorNode(e.ctx, { frequency: 5.1 }), depth = e.gain(0);
    depth.gain.setValueAtTime(0, t + 0.5);
    depth.gain.linearRampToValueAtTime(f * 0.007, t + 1.5);
    wave.connect(depth);
    for (const o of oscillators) depth.connect(o.frequency);
    wave.start(t);
    const air = e.hiss('pink');
    air.connect(breath).connect(nose);
    nose.connect(body).connect(lips); head.connect(shine).connect(lips);
    lips.connect(amp).connect(e.bus.voice);
    this.note = { amp, oscillators: [...oscillators, wave, air as unknown as OscillatorNode], chain: [amp, lips, nose, head, body, shine, breath, depth], depth, nose, f, quick };
  }

  end(): void {
    const n = this.note, { e } = this;
    if (!n) return;
    this.note = null;
    n.amp.gain.cancelScheduledValues(e.now);
    n.amp.gain.setTargetAtTime(0, e.now, n.quick ? 0.09 : 0.24);
    n.oscillators.forEach((o) => o.stop(e.now + 1.8));
    n.oscillators[0].onended = () => n.chain.forEach((c) => c.disconnect());
  }

  /** What a hand wakes: a run of plucked notes that climbs a tree, a handful of bells from a flower, or one soft note. */
  touch(kind: Touched, at: Place, size: number): void {
    const { e, harmony } = this, t = e.now + 0.02;
    if (kind === 'stone' || kind === 'crystal' || kind === 'root') return; // these sing by themselves
    if (kind === 'raft') return this.pad(at, size);
    if (kind === 'sail') {
      // The sails fill, one after the other, and the gust carries their tone away.
      const out = e.place({ ...at, y: at.y + size * 0.6 }, 9, 0.8);
      [-7, -3, 0, 4].forEach((step, i) => reed(e, out, harmony.pitch(harmony.settle(step)), t + 0.1 + i * 0.32, A.touch * (0.62 - i * 0.09), 5.2));
      out.connect(e.bus.voice);
      return;
    }
    const height = size;
    if (kind === 'tree' || kind === 'lantern') {
      const n = Math.min(10, 5 + Math.round(height / 3)), climb = (height * 0.8) / CONFIG.touch.climb;
      let last = -99;
      for (let i = 0; i < n; i++) {
        const share = i / (n - 1), step = Math.max(last + 1, harmony.settle(-7 + Math.round(i * 2.2))), panner = e.place({ x: at.x, y: at.y + height * 0.7 * share, z: at.z }, 5, 1);
        last = step;
        harp(e, panner, harmony.pitch(step), t + 0.15 + share * climb, A.touch * (0.95 - 0.4 * share), 3.4);
        panner.connect(e.bus.voice);
      }
      return;
    }
    const panner = e.place(at, 2.6, 1);
    panner.connect(e.bus.voice);
    // A seed: up into the hand, down into the ground, a sprout that climbs out of it, and the same way back.
    const runs: Partial<Record<Touched, [steps: number[], apart: number, loud: number]>> = { seed: [[7, 11], 0.09, 0.5], soil: [[-3, -7], 0.16, 0.7], sprout: [[0, 2, 4, 7, 9, 11], 0.13, 0.5], back: [[11, 9, 7, 4, 2], 0.09, 0.45] }, run = runs[kind];
    if (run) {
      let last = -99;
      run[0].forEach((step, i) => {
        const note = harmony.settle(step), climbs = run[0][1] > run[0][0], next = i && climbs ? Math.max(last + 1, note) : note, f = harmony.pitch(next);
        last = next;
        harp(e, panner, f, t + i * run[1], A.touch * run[2], 2.2);
        if (kind === 'seed' || kind === 'sprout') bell(e, panner, f * 2, t + i * run[1] + 0.03, A.touch * run[2] * 0.3, 2.4, 0.3);
      });
      return;
    }
    if (kind === 'flower' || kind === 'globe') {
      let when = t;
      for (let i = 0; i < 7; i++) { bell(e, panner, harmony.pitch(harmony.settle(9 + Math.floor(Math.random() * 12))), when, A.touch * (i ? 0.34 : 0.7), i ? 1.6 : 3, 0.35); when += 0.09 + 0.16 * Math.random(); }
    } else if (kind === 'water' || kind === 'spring') bell(e, panner, harmony.pitch(harmony.settle(7)), t, A.touch * 0.55, 3.4, 0.2);
    else harp(e, panner, harmony.pitch(harmony.settle(kind === 'fern' || kind === 'sapling' ? 7 : 2) + 0), t, A.touch * 0.55, 1.8);
  }

  /** Something further away answers a hand. `share`: 0..1, how high up its note is. */
  answer(kind: 'lantern' | 'globe' | 'root' | 'spring', at: Place, share: number): void {
    const { e, harmony } = this, t = e.now + 0.02, far = kind === 'root' ? 6 : 9, out = e.place(at, far, 0.8);
    out.connect(e.bus.voice);
    if (kind === 'lantern') {
      // Deep glass, with its octave a moment later.
      const f = harmony.pitch(harmony.settle(Math.round(-6 + share * 13)));
      bell(e, out, f, t, A.touch * 0.95, 5, 0.22);
      bell(e, out, f * 2, t + 0.22, A.touch * 0.24, 3.4, 0.15);
    } else if (kind === 'root') harp(e, out, harmony.pitch(harmony.settle(Math.round(-5 + share * 19))), t, A.touch * 1.05, 3.6);
    else {
      const n = kind === 'spring' ? 9 : 3;
      for (let i = 0; i < n; i++) bell(e, out, harmony.pitch(harmony.settle(kind === 'spring' ? 16 - i * 2 : 11 + Math.floor(Math.random() * 9))), t + i * (kind === 'spring' ? 0.11 : 0.17) + 0.05 * Math.random(), A.touch * (kind === 'spring' ? 0.6 : 0.3), 2.6, 0.3);
    }
  }

  /** A singing stone. `first`: a hand has just woken it, so it rings a little louder. `note`: which one it is in a song. */
  stone(at: Place, step: number, first: boolean, note: number | null = null): void {
    const { e, harmony } = this, out = e.place(at, 6, 1);
    out.connect(e.bus.voice);
    bowl(e, out, note === null ? harmony.pitch(harmony.settle(step - 3)) : harmony.note(note) * 2, e.now + 0.02, A.stone * (first ? 1.5 : 1), 4.6);
  }

  /** A great pad gives way under a foot: a round, wet drum note that climbs along the row. */
  pad(at: Place, share: number): void {
    const { e, harmony } = this, t = e.now + 0.02, out = e.place(at, 4, 1), f = harmony.pitch(harmony.settle(Math.round(-7 + share * 16))), amp = e.envelope(t, A.touch * 1.25, 0.012, 1.1), tone = e.tone('sine', f, t, 2, [amp]);
    tone.frequency.setValueAtTime(f * 0.86, t);
    tone.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    tone.connect(amp).connect(out);
    harp(e, out, f * 2, t + 0.03, A.touch * 0.34, 1.7);
    out.connect(e.bus.voice);
  }

  /** A flower opens and gives one clear note. `index`: 0 for the nearest, rising with distance. */
  flower(at: Place, seconds: number, index: number): void {
    const { e, harmony } = this, panner = e.place(at, 3.2, 1.1), t = e.now + seconds, step = harmony.settle(harmony.chord[index % harmony.chord.length] + 7 + 7 * Math.floor(index / 4) % 14);
    bell(e, panner, harmony.pitch(step), t, A.flower, 2.6, 0.5, [panner]);
    panner.connect(e.bus.voice);
  }
}
