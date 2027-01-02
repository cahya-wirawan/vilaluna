import { CONFIG } from '../config.ts';
import type { PipeWhy, WindPipes } from '../world/windPipes.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, pad } from './instruments.ts';

const A = CONFIG.audio.pipes, { rocks } = CONFIG.pipes;
/** Where the five notes of each rock begin: tall ones sing low. */
const LOW = [-5, -5, 0, 0, 5, 5, 5], ORDER = rocks.map((_, i) => i).sort((a, b) => rocks[b].high - rocks[a].high), REGISTER = rocks.map((_, i) => LOW[Math.min(LOW.length - 1, ORDER.indexOf(i))]);

/** The parts of a voice: multiples of its note, how loud each is in a high voice, and in a low one, which small speakers only carry by its overtones. */
const PARTS = [['sine', 1, 0.62, 0.5], ['triangle', 1.0015, 0.26, 0.3], ['sine', 2.002, 0.1, 0.44], ['sine', 3.004, 0.035, 0.2]] as const;
/** How low a note is, 0..1. */
const depthOf = (f: number): number => Math.min(1, Math.max(0, (330 - f) / 190));

interface Voice { air: BiquadFilterNode; breath: GainNode; body: GainNode; out: PannerNode; tones: OscillatorNode[]; hiss: AudioBufferSourceNode; f: number; quiet: number }

/** The wind in the hollow rocks: breath without a note in those that sleep, and long soft notes in the others. */
export class PipeSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly pipes: WindPipes;
  private readonly voices: (Voice | null)[];
  private valley: GainNode | null = null;

  constructor(e: Engine, harmony: Harmony, pipes: WindPipes) {
    this.e = e; this.harmony = harmony; this.pipes = pipes;
    this.voices = pipes.spots.map(() => null);
  }

  private pitch(index: number, note = this.pipes.notes[index]): number {
    return this.harmony.pitch(this.harmony.rung(REGISTER[index] + Math.max(0, note)));
  }

  private open(index: number): Voice {
    const { e } = this, { mouth } = this.pipes.spots[index], f = this.pitch(index), out = e.place(mouth, A.near, 0.9), body = e.gain(0), breath = e.gain(0), air = e.filter('bandpass', f, 9), hiss = e.hiss('pink', 0.9 + index * 0.03), soft = e.filter('lowpass', 1400, 0.4);
    hiss.connect(air).connect(breath).connect(out);
    // A wide open flute: the note, the octave, and the twelfth far behind.
    const tones = PARTS.map(([type, times, high, low]) => {
      const o = new OscillatorNode(e.ctx, { type, frequency: f * times }), g = e.gain(high + (low - high) * depthOf(f));
      o.connect(g).connect(soft);
      o.start();
      return o;
    });
    soft.connect(body).connect(out).connect(e.bus.nature);
    return { air, breath, body, out, tones, hiss, f, quiet: 0 };
  }

  private shut(index: number): void {
    const v = this.voices[index];
    if (!v) return;
    this.voices[index] = null;
    for (const o of v.tones) o.stop();
    v.hiss.stop();
    v.out.disconnect();
  }

  /** A few times per second. */
  tick(ears: Place, dt: number): void {
    const { e, pipes } = this;
    pipes.spots.forEach(({ mouth }, i) => {
      const awake = pipes.notes[i] >= 0, far = Math.hypot(mouth.x - ears.x, mouth.y - ears.y, mouth.z - ears.z), heard = far < (awake ? A.hears : A.hears * 0.4);
      let v = this.voices[i];
      if (!v) { if (!heard) return; v = this.voices[i] = this.open(i); }
      const breath = pipes.breath[i], share = pipes.awake[i], loud = heard ? 1 : 0;
      e.to(v.body.gain, loud * share * A.note * (0.12 + 0.88 * breath ** 1.5), 0.25);
      e.to(v.breath.gain, loud * A.air * (0.25 + 0.75 * breath) * (1.5 - 0.5 * share), 0.25);
      e.to(v.air.Q, 2.5 + 9 * share, 0.3);
      // The scale changes with the time of day, and the rocks follow it slowly.
      const f = awake ? this.pitch(i) : 170 + i * 23;
      if (Math.abs(f / v.f - 1) > 1e-3) { v.f = f; this.slide(v, f, 0.5); }
      v.quiet = heard ? 0 : v.quiet + dt;
      if (v.quiet > 2.5) this.shut(i);
    });
  }

  private slide(v: Voice, f: number, seconds: number): void {
    PARTS.forEach(([, times], k) => this.e.to(v.tones[k].frequency, f * times, seconds));
    this.e.to(v.air.frequency, f, seconds);
  }

  /** A hand or a voice has given one its note. */
  note(index: number, first: boolean, why: PipeWhy): void {
    const { e } = this, { mouth } = this.pipes.spots[index], f = this.pitch(index), t = e.now + 0.02, out = e.place(mouth, A.near, 0.8), v = this.voices[index];
    if (v) { v.f = f; this.slide(v, f, first ? 0.02 : 0.09); }
    bowl(e, out, f, t, A.touch * (why === 'hum' ? 0.6 : 1), first ? 5 : 3);
    const low = depthOf(f);
    if (first || low > 0) bell(e, out, f * 2, t + (first ? 0.12 : 0.03), A.touch * (first ? 0.5 + low * 0.4 : low * 0.5), 3.2, 0.3);
    out.connect(e.bus.nature);
  }

  /** The great gust reaches one. */
  wave(index: number): void {
    const { e } = this, out = e.place(this.pipes.spots[index].mouth, A.near * 2, 0.7);
    bell(e, out, this.pitch(index) * 2, e.now + 0.05, A.touch * 0.5, 3.6, 0.25);
    out.connect(e.bus.nature);
  }

  /** All of them play: a chord spreads below them, out of the valley. */
  play(seconds: number): void {
    const { e, harmony } = this, valley = (this.valley = e.gain(1));
    valley.connect(e.bus.music);
    for (let k = 0; k < 3; k++) [-7, -3, 0, 4].forEach((s, i) => pad(e, valley, harmony.pitch(harmony.settle(s)), e.now + 0.4 + (k * seconds) / 3 + i * 1.3, A.valley, seconds / 3 + 5, 0.3));
  }

  /** And fades early, if they are interrupted. */
  stop(): void {
    if (this.valley) this.e.to(this.valley.gain, 0, 0.8);
    this.valley = null;
  }
}
