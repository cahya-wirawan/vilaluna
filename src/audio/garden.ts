// The voices of a garden that plays. Every kind of plant has one of its own, and so do the animals that live between them. All notes
// come from five steps of the scale that never clash, above chords that change with the time of day.
import { CONFIG } from '../config.ts';
import type { Why } from '../world/gardenSong.ts';
import type { Guest } from '../world/guests.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, pad, reed } from './instruments.ts';

const A = CONFIG.audio.garden;
type Play = (e: Engine, out: AudioNode, f: number, t: number, level: number, h: Harmony, rank: number) => number;
/** One note of a garden. `rank`: how high; for the heart, which chord it stands on. */
export interface GardenNote { readonly species: string; readonly rank: number; readonly why: Why | 'hand' | 'try'; readonly loud: number; readonly at: Place }

/** Round and woody, like a soft mallet on a hollow bar. */
const mallet = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 1.5): void => {
  const amp = e.envelope(t, level, 0.005, seconds), over = e.envelope(t, level * 0.3, 0.003, 0.22), knock = e.envelope(t, level * 0.5, 0.002, 0.05), wood = e.filter('bandpass', f * 2.4, 1.4);
  e.tone('sine', f, t, seconds * 1.7, [amp, over, knock, wood]).connect(amp).connect(out);
  e.tone('sine', f * 3.93, t, 0.9).connect(over).connect(out);
  e.burst('pink', t, 0.08).connect(wood).connect(knock).connect(out);
};

/** Moss: a low tone that swells and sinks again, with nothing hard about it. */
const moss = (e: Engine, out: AudioNode, f: number, t: number, level: number, seconds = 2.6): void => {
  const amp = e.gain(0), tone = e.filter('lowpass', f * 2.6, 0.5), quiet = e.gain(0.35);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + 0.16);
  amp.gain.setTargetAtTime(0, t + 0.34, seconds * 0.24);
  e.tone('triangle', f, t, seconds * 1.5, [amp, tone, quiet]).connect(tone);
  e.tone('sine', f * 2.004, t, seconds * 1.5).connect(quiet).connect(tone);
  tone.connect(amp).connect(out);
};

/** Each kind of plant: the octave it sings in, and how. What `play` returns: seconds until it is silent. */
const VOICES: Record<string, { octave: number; play: Play }> = {
  tree: { octave: 0, play: (e, o, f, t, v) => (harp(e, o, f, t, v * 1.15, 3.8), harp(e, o, f * 2, t + 0.02, v * 0.24, 2.6), 6.4) },
  blossom: { octave: 1, play: (e, o, f, t, v) => (harp(e, o, f, t, v * 0.95, 3), bell(e, o, f * 2, t + 0.09, v * 0.16, 2.4, 0.3), 5.2) },
  lantern: { octave: 0, play: (e, o, f, t, v) => (bell(e, o, f, t, v * 1.1, 4.4, 0.18), bell(e, o, f * 2, t + 0.14, v * 0.22, 3, 0.12), 7.2) },
  sail: { octave: 0, play: (e, o, f, t, v) => (reed(e, o, f, t, v * 0.9, 3.4), 5.4) },
  globe: { octave: 1, play: (e, o, f, t, v) => (mallet(e, o, f, t, v * 1.2), 2.8) },
  bell: { octave: 1, play: (e, o, f, t, v) => (bell(e, o, f, t, v * 0.8, 2.9, 0.42), 4.8) },
  fern: { octave: 1, play: (e, o, f, t, v) => (harp(e, o, f, t, v * 0.9, 1.5), 2.6) },
  reed: { octave: 1, play: (e, o, f, t, v) => (reed(e, o, f, t, v * 0.5, 1.9), 3.2) },
  cushion: { octave: 0, play: (e, o, f, t, v) => (moss(e, o, f, t, v), 4.1) },
  // Three seeds fall, each on a note of the garden.
  rush: { octave: 2, play: (e, o, _, t, v, h, rank) => { [0, 1, 2].forEach((k) => bell(e, o, h.pitch(h.rung(rank + k) + 14), t + k * 0.075, v * (0.34 - k * 0.06), 1.3, 0.2)); return 2.6; } },
  lily: { octave: 2, play: (e, o, f, t, v) => (crystal(e, o, f, t, v * 0.42, 3, 0.7), 5) },
};

export class GardenSounds {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly open: { readonly out: PannerNode; readonly until: number }[] = [];
  /** The step of the scale that the garden stands on just now. */
  private bass = 0;

  constructor(e: Engine, harmony: Harmony) { this.e = e; this.harmony = harmony; }

  /** A place that something sounds from. It is taken apart when it is silent. */
  private stand(at: Place, until: number, to: AudioNode): PannerNode {
    const out = this.e.place(at, A.near, 0.9);
    out.connect(to);
    this.open.push({ out, until });
    return out;
  }

  /** A plant sounds, `lead` seconds from now. `all`: no matter how many sound already. */
  note({ species, rank, why, loud, at }: GardenNote, lead: number, to: AudioNode = this.e.bus.voice, all = false): void {
    const { e, harmony: h } = this, t = e.now + 0.02 + lead;
    if (why === 'heart') return this.heart(species, rank, loud, at, t, to);
    // In a very full garden the last chord has more voices than anybody could tell apart.
    if (!all && this.open.length >= A.most) return;
    const voice = VOICES[species] ?? VOICES.fern, step = h.rung(rank), f = h.pitch((why === 'last' ? this.ends(step) : step) + 7 * voice.octave), out = this.stand(at, Infinity, to);
    const until = t + voice.play(e, out, f, t, (why === 'last' ? A.last : A.note) * loud, h, rank);
    this.open[this.open.length - 1] = { out, until };
  }

  /** In the end everybody meets on the chord of the key. */
  private ends(step: number): number {
    return [0, -1, 1, -2, 2].map((d) => step + d).find((s) => [0, 2, 4].includes(((s % 7) + 7) % 7))!;
  }

  /** The oldest plant gives the ground: its own voice, and a deep bowl below it. */
  private heart(species: string, ground: number, loud: number, at: Place, t: number, to: AudioNode): void {
    const { e, harmony: h } = this, bass = h.mode.grounds[ground % h.mode.grounds.length], f = h.pitch(bass), voice = VOICES[species] ?? VOICES.fern, out = this.stand(at, t + 9, to), deep = e.gain(1);
    deep.connect(out);
    bowl(e, deep, f, t, A.note * 0.8 * loud, 4.6);
    if (species !== 'rush') voice.play(e, out, h.pitch(bass + (voice.octave ? 7 : 0)), t, A.note * 0.5 * loud, h, 0);
  }

  /** The chord that a round stands on: its root, the fifth and the tenth, as soft as the light of the plants. */
  ground(ground: number, seconds: number, lead: number, to: AudioNode = this.e.bus.voice, loud = 1): void {
    const { e, harmony: h } = this, t = e.now + 0.02 + lead;
    this.bass = h.mode.grounds[ground % h.mode.grounds.length];
    [0, 4, 9].forEach((d, i) => pad(e, to, h.pitch(this.bass + d), t + i * 0.1, A.ground * [1, 0.7, 0.5][i] * loud, seconds, 0.24));
  }

  /** A light rises from the heart: a breath, and two notes that ask. */
  begin(at: Place): void {
    const { e, harmony: h } = this, t = e.now + 0.05, out = this.stand(at, t + 7, e.bus.voice);
    bell(e, out, h.pitch(7), t, A.note * 0.5, 3.4, 0.14);
    bell(e, out, h.pitch(11), t + 0.55, A.note * 0.6, 3.6, 0.14);
    pad(e, e.bus.voice, h.pitch(0), t, A.ground * 0.8, 2.4, 0.15);
  }

  /** One who lives here joins in. */
  guest(guest: Guest, ranks: readonly number[], at: Place, lead: number): void {
    const { e, harmony: h } = this, t = e.now + 0.02 + lead, note = (rank: number, octave: number) => h.pitch(h.rung(rank) + 7 * octave);
    if (guest === 'snail') {
      const out = this.stand(at, t + 9, e.bus.animals);
      crystal(e, out, note(ranks[0], 0), t, A.guest * 1.1, 5.2, 0.5);
    } else if (guest === 'tumbler') {
      // Paws on soft ground.
      const out = this.stand(at, t + 1.6, e.bus.animals), f = h.pitch(this.bass), amp = e.envelope(t, A.guest * 3, 0.006, 0.34), drum = e.tone('sine', f, t, 0.9, [amp]);
      drum.frequency.setValueAtTime(f * 1.5, t);
      drum.frequency.exponentialRampToValueAtTime(f, t + 0.07);
      drum.connect(amp).connect(out);
    } else if (guest === 'bloomtail') this.whistle(ranks.map((r) => note(r, 2)), at, t);
    else ranks.forEach((r, i) => { const out = this.stand({ x: at.x + Math.sin(i * 2.4) * 0.8, y: at.y + 0.3 + i * 0.1, z: at.z + Math.cos(i * 2.4) * 0.8 }, t + i * 0.16 + 3.4, e.bus.animals); bell(e, out, note(r, 2), t + i * 0.16, A.guest * 0.32, 2, 0.12); });
  }

  /** A few notes in one breath, each leaning on the one before. */
  private whistle(notes: readonly number[], at: Place, t: number): void {
    const { e } = this, every = CONFIG.gardenSong.beat, seconds = notes.length * every + 1.2, out = this.stand(at, t + seconds + 0.5, e.bus.animals), amp = e.gain(0), air = e.filter('bandpass', notes[0], 9), breath = e.gain(0.5), depth = e.gain(0);
    const o = e.tone('sine', notes[0] * 0.94, t, seconds, [amp, air, breath, depth]), wave = e.tone('sine', 6, t, seconds);
    notes.forEach((f, i) => {
      const from = t + i * every;
      o.frequency.setTargetAtTime(f, from, 0.035);
      air.frequency.setTargetAtTime(f, from, 0.05);
      amp.gain.setTargetAtTime(A.guest * 0.6, from, 0.05);
      amp.gain.setTargetAtTime(i === notes.length - 1 ? 0 : A.guest * 0.22, from + every * (i === notes.length - 1 ? 0.9 : 0.66), i === notes.length - 1 ? 0.14 : 0.06);
    });
    depth.gain.setValueAtTime(0, t + every);
    depth.gain.linearRampToValueAtTime(notes[0] * 0.012, t + seconds * 0.7);
    wave.connect(depth).connect(o.frequency);
    o.connect(amp);
    e.burst('white', t, Math.min(4, seconds)).connect(air).connect(breath).connect(amp);
    amp.connect(out);
  }

  /** Somewhere to play to that can be shut at once, for those who only read about it. */
  aside(): { out: GainNode; stop: () => void } {
    const { e } = this, out = e.gain(1);
    out.connect(e.bus.voice);
    return { out, stop: () => { e.to(out.gain, 0, 0.15); setTimeout(() => out.disconnect(), 1500); } };
  }

  /** Runs ten times per second. */
  tick(): void {
    const { open, e } = this;
    for (let i = open.length - 1; i >= 0; i--) if (e.now > open[i].until) { open[i].out.disconnect(); open.splice(i, 1); }
  }
}
