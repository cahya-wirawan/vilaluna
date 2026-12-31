import { CONFIG } from '../config.ts';
import type { Grazer } from '../wildlife/grazer.ts';
import type { Wildlife } from '../wildlife/wildlife.ts';
import { YoungGrazer } from '../wildlife/youngGrazer.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { MigrantSounds } from './migrants.ts';
import { Newcomers } from './newcomers.ts';
import { Treetop } from './treetop.ts';

const A = CONFIG.audio.animals;

/** Voices of the animals: the long hum of the grazers, their steps and chewing, and the glassy wings of the moths. */
export class Creatures {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly life: Wildlife;
  private readonly singing: { who: Grazer; panner: PannerNode; until: number }[] = [];
  private readonly newcomers: Newcomers;
  private readonly treetop: Treetop;
  private readonly migrants: MigrantSounds;
  private readonly wings: { panner: PannerNode; level: GainNode };

  /** `motif`: the notes that the player has hummed. The young grazer picks them up. */
  constructor(e: Engine, harmony: Harmony, life: Wildlife, motif: readonly number[] = []) {
    this.e = e; this.harmony = harmony; this.life = life;
    this.newcomers = new Newcomers(e, harmony, life.newcomers, life.company.lodgers.bloomtail);
    this.treetop = new Treetop(e, harmony, life.treetop);
    this.migrants = new MigrantSounds(e, harmony, life.migrants);
    for (const g of life.herd.cast) {
      g.onHum = (seconds, answer) => (g instanceof YoungGrazer && !(g === life.young && g.grownUp) ? this.sing(g, seconds, motif.at(-1)) : this.hum(g, seconds, answer));
      g.onBite = () => this.bite(this.mouth(g));
      g.walker.onStep = (foot) => this.thud(foot, g.size);
      g.onBreath = (out) => this.breathe(this.mouth(g), g.size, out);
      g.onShake = () => this.shake(g);
    }
    life.herd.onDrip = (at, strength) => this.newcomers.drip(at, strength);
    // Three pairs of wings, one after the other: a soft purr.
    const level = e.gain(0), beat = e.gain(0.5), panner = e.place({ x: 0, y: 0, z: 0 }, 1.1, 1.5, true), lfo = new OscillatorNode(e.ctx, { type: 'triangle', frequency: CONFIG.wildlife.moths.beat * 3 }), depth = e.gain(0.5);
    lfo.connect(depth).connect(beat.gain);
    lfo.start();
    e.hiss('pink').connect(e.filter('bandpass', 760, 0.9)).connect(beat).connect(level).connect(panner).connect(e.bus.animals);
    this.wings = { panner, level };
  }

  private mouth(g: Grazer): Place {
    const p = g.pose.at[8];
    return { x: p.x, y: p.y, z: p.z };
  }

  /** Deep, closed-mouthed and slow. The answer comes a little higher and falls where the call has risen. */
  private hum(g: Grazer, seconds: number, answer: boolean): void {
    const { e, harmony } = this, t = e.now + 0.95, end = t + seconds, base = harmony.settle((g.bold ? -7 : g === this.life.young ? -2 : -4) + (answer ? 1 : 0)), far = harmony.settle(base + (answer ? -2 : 3) + Math.floor(Math.random() * 2));
    const f0 = harmony.pitch(base), f1 = harmony.pitch(far), panner = e.place(this.mouth(g), 5.5, 1.05, true), amp = e.gain(0), chain: AudioNode[] = [amp];
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(A.hum * 0.8, t + 0.9);
    amp.gain.linearRampToValueAtTime(A.hum, t + seconds * 0.6);
    amp.gain.setTargetAtTime(0, end - 0.9, 0.42);
    const mouth = e.filter('lowpass', 900, 0.5), chest = e.filter('bandpass', 210, 1.1), nose = e.filter('bandpass', 430, 3.2), body = e.gain(1.5), colour = e.gain(0.9), floor = e.gain(0.5);
    chain.push(mouth, chest, nose, body, colour, floor);
    nose.frequency.setValueAtTime(400, t);
    nose.frequency.linearRampToValueAtTime(690, t + seconds * 0.5);
    nose.frequency.linearRampToValueAtTime(380, end);
    const glide = (o: OscillatorNode, k: number) => {
      o.frequency.setValueAtTime(f0 * k * 0.965, t);
      o.frequency.linearRampToValueAtTime(f0 * k, t + 0.7);
      o.frequency.setValueAtTime(f0 * k, t + seconds * 0.38);
      o.frequency.linearRampToValueAtTime(f1 * k, t + seconds * 0.62);
      o.frequency.setTargetAtTime(f1 * k * 0.975, end - 0.9, 0.5);
    };
    const tail = seconds + 2.5, a = e.tone('sawtooth', f0, t, tail, chain), b = e.tone('sawtooth', f0, t, tail), sub = e.tone('sine', f0, t, tail), waver = e.tone('sine', 3.7 + Math.random(), t, tail), sway = e.gain(f0 * 0.006);
    b.detune.value = 9;
    for (const o of [a, b, sub]) { glide(o, 1); waver.connect(sway).connect(o.frequency); }
    a.connect(chest); b.connect(chest); a.connect(nose);
    chest.connect(body).connect(mouth); nose.connect(colour).connect(mouth); sub.connect(floor).connect(mouth);
    mouth.connect(amp).connect(panner).connect(e.bus.animals);
    this.singing.push({ who: g, panner, until: end + 2.5 });
  }

  /**
   * The young one: a small, breathy voice an octave above the player. It repeats the last note it has heard, then slips up or down to the next.
   * The larger it gets, the lower its voice, which breaks now and then before it has grown up. The little one sings higher than anybody.
   */
  private sing(g: Grazer, seconds: number, heard: number | undefined): void {
    const { e, harmony } = this, t = e.now + 0.03, end = t + seconds, half = g === this.life.young ? Math.min(1, Math.max(0, this.life.young.age - 1)) : 0, tiny = g === this.life.herd.little, deep = 1 - 0.35 * half + (tiny ? 0.35 : 0), loud = A.young * (tiny ? 0.7 : 1), breaks = half > 0.25 && Math.random() < 0.55, note = harmony.settle((heard ?? 1 + Math.floor(Math.random() * 4)) + (tiny ? 11 : Math.round(7 - 6 * half))), next = harmony.settle(note + [2, -1, 1, 3][Math.floor(Math.random() * 4)]);
    const f0 = harmony.pitch(note), f1 = harmony.pitch(next), panner = e.place(this.mouth(g), 3.6, 1.1, true), amp = e.gain(0), mouth = e.filter('lowpass', 1900, 0.5), nose = e.filter('bandpass', 760, 1.6), throat = e.filter('bandpass', 1250, 3), body = e.gain(1.2), shine = e.gain(0.5), breath = e.gain(0.035), chain: AudioNode[] = [amp, mouth, nose, throat, body, shine, breath];
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud, t + 0.16);
    amp.gain.linearRampToValueAtTime(loud * 0.72, t + seconds * 0.55);
    amp.gain.linearRampToValueAtTime(loud * 0.95, t + seconds * 0.75);
    amp.gain.setTargetAtTime(0, end - 0.25, 0.16);
    throat.frequency.setValueAtTime(980 * deep, t);
    throat.frequency.linearRampToValueAtTime(1500 * deep, t + seconds * 0.6);
    throat.frequency.linearRampToValueAtTime(1050 * deep, end);
    const tail = seconds + 1.2, waver = e.tone('sine', 5.6 + Math.random(), t, tail, chain), sway = e.gain(0);
    chain.push(sway);
    sway.gain.setValueAtTime(0, t + 0.2);
    sway.gain.linearRampToValueAtTime(f0 * 0.012, t + seconds * 0.5);
    waver.connect(sway);
    for (const [type, share] of [['triangle', 0.8], ['sawtooth', 0.22], ['sine', 0.4]] as const) {
      const o = e.tone(type, f0, t, tail), g = e.gain(share);
      chain.push(g);
      o.frequency.setValueAtTime(f0 * 0.93, t);
      o.frequency.exponentialRampToValueAtTime(f0, t + 0.14);
      // For a moment it slips up into the voice that it had as a child.
      if (breaks) { o.frequency.setValueAtTime(f0, t + seconds * 0.3); o.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + seconds * 0.3 + 0.05); o.frequency.setValueAtTime(f0 * 1.9, t + seconds * 0.3 + 0.14); o.frequency.exponentialRampToValueAtTime(f0, t + seconds * 0.3 + 0.22); }
      o.frequency.setValueAtTime(f0, t + seconds * 0.5);
      o.frequency.exponentialRampToValueAtTime(f1, t + seconds * 0.64);
      o.frequency.setTargetAtTime(f1 * 0.97, end - 0.3, 0.2);
      sway.connect(o.frequency);
      o.connect(g);
      g.connect(nose); g.connect(throat);
    }
    e.burst('pink', t, tail, []).connect(breath).connect(nose);
    nose.connect(body).connect(mouth); throat.connect(shine).connect(mouth);
    mouth.connect(amp).connect(panner).connect(e.bus.animals);
    this.singing.push({ who: g, panner, until: end + 1.4 });
  }

  private bite(at: Place): void {
    const { e } = this;
    if (this.away(at) > 13) return;
    const panner = e.place(at, 1.3, 1.4);
    for (let i = 0; i < 3; i++) {
      const t = e.now + i * (0.05 + 0.05 * Math.random()), amp = e.envelope(t, A.bite * (0.5 + 0.5 * Math.random()), 0.006, 0.05), tone = e.filter('bandpass', 1300 + 1300 * Math.random(), 1.6);
      e.burst('white', t, 0.2, i === 2 ? [amp, tone, panner] : [amp, tone]).connect(tone).connect(amp).connect(panner);
    }
    panner.connect(e.bus.animals);
  }

  private thud(foot: Place, size: number): void {
    const { e } = this;
    if (this.away(foot) > 16) return;
    const t = e.now, panner = e.place(foot, 1.8, 1.3), amp = e.envelope(t, A.step * Math.min(1, size * size * 1.4), 0.012, 0.16), low = e.filter('lowpass', 150 / size, 0.8);
    e.burst('brown', t, 0.5, [amp, low, panner]).connect(low).connect(amp).connect(panner).connect(e.bus.animals);
  }

  /** Someone sleeps. The way in is higher and shorter than the way out. */
  private breathe(at: Place, size: number, out: boolean): void {
    const { e } = this, seconds = 0.5 / CONFIG.wildlife.daily.sleep.breath;
    if (this.away(at) > 9) return;
    const t = e.now + 0.05, panner = e.place(at, 1.2, 1.5), tone = e.filter('bandpass', (out ? 330 : 520) / Math.sqrt(size), 0.9), amp = e.gain(0), loud = A.breath * (out ? 1 : 0.55) * (0.6 + 0.4 * size);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(loud, t + seconds * (out ? 0.22 : 0.45));
    amp.gain.setTargetAtTime(0, t + seconds * (out ? 0.3 : 0.5), seconds * 0.16);
    e.burst('pink', t, seconds, [amp, tone, panner]).connect(tone).connect(amp).connect(panner).connect(e.bus.animals);
  }

  /** Wet moss and loose skin flap from side to side, slower and slower. */
  private shake(g: Grazer): void {
    const { e } = this, { seconds, pace } = CONFIG.wildlife.daily.shake, beats = Math.floor(seconds * pace * 2);
    if (this.away(this.mouth(g)) > 24) return;
    const panner = e.place({ x: g.x, y: g.y + g.size, z: g.z }, 2.2, 1.2);
    for (let i = 0; i < beats; i++) {
      const t = e.now + 0.04 + (i / (pace * 2)) * (1 + 0.012 * i), fall = Math.sin((Math.PI * (i + 1)) / (beats + 1)), amp = e.envelope(t, A.shake * fall * (0.7 + 0.3 * Math.random()), 0.02, 0.07), tone = e.filter('bandpass', (i % 2 ? 420 : 560) / g.size, 0.7);
      e.burst(i % 3 ? 'pink' : 'brown', t, 0.3, i === beats - 1 ? [amp, tone, panner] : [amp, tone]).connect(tone).connect(amp).connect(panner);
    }
    panner.connect(e.bus.animals);
  }

  private ear: Place = { x: 0, y: 0, z: 0 };
  private away(p: Place): number {
    return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z);
  }

  /** Runs ten times per second. */
  tick(ear: Place): void {
    const { e } = this;
    this.ear = ear;
    this.newcomers.tick(ear);
    this.treetop.tick(ear);
    this.migrants.tick(ear);
    for (let i = this.singing.length - 1; i >= 0; i--) {
      const s = this.singing[i];
      if (e.now > s.until) { s.panner.disconnect(); this.singing.splice(i, 1); }
      else e.move(s.panner, this.mouth(s.who), 0.1);
    }
    // The nearest moths are heard as a whole flock, plus a little glass now and then.
    let near = 1e9, best = this.life.moths.flocks[0];
    for (const f of this.life.moths.flocks) {
      const d = Math.max(0.4, Math.hypot(f.x - ear.x, f.y - ear.y, f.z - ear.z) - f.w * 0.5);
      if (d < near) { near = d; best = f; }
      if (d < 16 && Math.random() < 0.05 * (1 - d / 16)) this.chime({ x: f.x + (Math.random() - 0.5) * f.w, y: f.y + (Math.random() - 0.5), z: f.z + (Math.random() - 0.5) * f.w });
    }
    e.move(this.wings.panner, best, 0.4);
    e.to(this.wings.level.gain, near < 14 ? A.wings * (0.75 + 0.25 * Math.random()) : 0, 0.3);
  }

  /** Two wings touch: a tiny piece of glass, in tune with the music. */
  private chime(at: Place): void {
    const { e, harmony } = this, f = harmony.pitch(harmony.settle(21 + Math.floor(Math.random() * 7))), t = e.now + Math.random() * 0.1, panner = e.place(at, 2.2, 1.2), amp = e.envelope(t, A.chime * (0.4 + 0.6 * Math.random()), 0.003, 0.9), over = e.gain(0.3);
    e.tone('sine', f, t, 1.4, [amp, over, panner]).connect(amp);
    e.tone('sine', f * 2.76, t, 0.5).connect(over).connect(amp);
    amp.connect(panner).connect(e.bus.animals);
  }
}
