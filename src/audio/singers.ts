// The voices of the song of the forest. Animals sing a piece in one breath and slide from note to note; stones, crystals and
// the strings of the great tree ring once for each. All of them take their notes from the same eight.
import { CONFIG } from '../config.ts';
import type { Piece, Singer } from '../world/forestSong.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, bowl, crystal, harp, pad } from './instruments.ts';

const A = CONFIG.audio.song;
export type Voiced = 'grazers' | 'young' | 'striders' | 'ray';

interface Throat {
  /** Times the pitch that the player hums. */
  octave: number;
  /** Tones that are heard as they are, and tones that go through the throat: kind, times the pitch, how loud. */
  plain: [OscillatorType, number, number][];
  through: [OscillatorType, number, number][];
  /** What the throat lets through: times the pitch, how narrow, how loud. */
  shape: [number, number, number][];
  /** Share of air in it, seconds from one note to the next and to full voice, trembling per second and how deep, and where the highs end. */
  air: number; slide: number; rise: number; tremble: [number, number]; ends: number;
  /** Metres at which it is at full level. */
  near: number;
}
const THROATS: Record<Voiced, Throat> = {
  grazers: { octave: 0.5, plain: [['sine', 1, 0.5]], through: [['sawtooth', 1, 0.6], ['sawtooth', 1.006, 0.6]], shape: [[2, 1.2, 1.4], [4.6, 3, 1]], air: 0, slide: 0.12, rise: 0.5, tremble: [3.8, 0.006], ends: 1000, near: 9 },
  young: { octave: 2, plain: [['sine', 1, 0.25]], through: [['triangle', 1, 0.8], ['sawtooth', 1, 0.22]], shape: [[1.7, 1.6, 1.2], [3.2, 3, 0.5]], air: 0.05, slide: 0.05, rise: 0.16, tremble: [5.8, 0.012], ends: 2100, near: 6 },
  striders: { octave: 1, plain: [['sine', 1, 1], ['triangle', 3, 0.11]], through: [], shape: [[2, 7, 0.34]], air: 1, slide: 0.075, rise: 0.35, tremble: [4.6, 0.008], ends: 1600, near: 10 },
  ray: { octave: 0.5, plain: [['triangle', 1, 1]], through: [['sawtooth', 1, 1]], shape: [[2.4, 1.5, 1.1]], air: 0, slide: 0.13, rise: 0.8, tremble: [3, 0.01], ends: 1100, near: 12 },
};

export class Singers {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly carried: { panner: PannerNode; loud: GainNode; at: () => Place; until: number }[] = [];

  constructor(e: Engine, harmony: Harmony) {
    this.e = e; this.harmony = harmony;
  }

  /** A place that a voice comes from, for as long as it is needed. */
  private stand(at: () => Place, near: number, until: number, bus: AudioNode): PannerNode {
    const panner = this.e.place(at(), near, 0.9, true), loud = this.e.gain(1);
    panner.connect(loud).connect(bus);
    this.carried.push({ panner, loud, at, until });
    return panner;
  }

  /** Somebody sings a piece, `lead` seconds from now. `at`: where they are, also while they move. What it returns lets them fall silent before the end. */
  sing(who: Singer | 'young', piece: Piece, lead: number, at: () => Place, loud = 1): () => void {
    const first = this.carried.length;
    this.perform(who, piece, lead, at, loud);
    const mine = this.carried.slice(first);
    return () => { for (const s of mine) if (s.until > this.e.now + 1.5) { s.until = this.e.now + 1.5; this.e.to(s.loud.gain, 0, 0.18); } };
  }

  private perform(who: Singer | 'young', piece: Piece, lead: number, at: () => Place, loud: number): void {
    const { e, harmony } = this, t = e.now + lead;
    if (who === 'stones' || who === 'cave') {
      const out = this.stand(at, 9, t + piece.seconds + 8, e.bus.voice);
      piece.notes.forEach((n, i) => this.ring(who, out, n, t + piece.starts[i], loud));
      return;
    }
    const T = THROATS[who], level = A[who] * loud, end = t + piece.seconds, tail = piece.seconds + 3, last = piece.notes.length - 1, f = piece.notes.map((n) => harmony.note(n) * T.octave);
    const panner = this.stand(at, T.near, end + 3, e.bus.animals), amp = e.gain(0), soft = e.filter('lowpass', T.ends, 0.4), sway = e.gain(0), chain: AudioNode[] = [amp, soft, sway];
    // One breath: each note leans on the one before, and the last one is let go slowly.
    amp.gain.setValueAtTime(0, t);
    piece.starts.forEach((s, i) => {
      const from = t + s, rise = Math.min(T.rise, piece.lasts[i] * 0.45);
      if (i) { amp.gain.setTargetAtTime(level * 0.42, from - Math.min(0.14, rise), 0.05); amp.gain.setTargetAtTime(level, from + 0.02, rise * 0.4); }
      else amp.gain.linearRampToValueAtTime(level, from + rise);
    });
    amp.gain.setTargetAtTime(0, t + piece.starts[last] + piece.lasts[last] * 0.55, Math.max(0.3, piece.lasts[last] * 0.24));
    const waver = e.tone('sine', T.tremble[0] * (0.94 + 0.12 * Math.random()), t, tail, chain);
    sway.gain.setValueAtTime(0, t + 0.2);
    sway.gain.linearRampToValueAtTime(f[0] * T.tremble[1], t + piece.seconds * 0.5);
    waver.connect(sway);
    const follow = (p: AudioParam, k: number, under = 1) => f.forEach((v, i) => {
      if (i) p.setTargetAtTime(v * k, t + piece.starts[i] - T.slide * 0.6, T.slide);
      else { p.setValueAtTime(v * k * under, t); p.setTargetAtTime(v * k, t, T.slide); }
    });
    const tone = ([kind, k]: [OscillatorType, number, number]) => { const o = e.tone(kind, f[0] * k, t, tail); follow(o.frequency, k, 0.95); sway.connect(o.frequency); return o; };
    const shapes = T.shape.map(([k, q, g]) => { const b = e.filter('bandpass', f[0] * k, q), out = e.gain(g); follow(b.frequency, k); b.connect(out).connect(soft); chain.push(b, out); return b; });
    for (const row of T.plain) { const g = e.gain(row[2]); chain.push(g); tone(row).connect(g).connect(soft); }
    for (const row of T.through) { const g = e.gain(row[2]); chain.push(g); tone(row).connect(g); for (const b of shapes) g.connect(b); }
    if (T.air) { const g = e.gain(T.air); chain.push(g); e.burst('pink', t, Math.min(6, tail)).connect(g); for (const b of shapes) g.connect(b); }
    soft.connect(amp).connect(panner);
  }

  private ring(who: 'stones' | 'cave', out: AudioNode, note: number, t: number, loud: number): void {
    const f = this.harmony.note(note) * 2;
    // When a note has faded, it takes its way out apart. So every note has one of its own.
    const own = this.e.gain(1);
    own.connect(out);
    if (who === 'stones') bowl(this.e, own, f, t, CONFIG.audio.voice.stone * 1.25 * loud, 4.4);
    else crystal(this.e, own, f, t, CONFIG.audio.cave.crystal * loud, 4.2, 0.8);
  }

  /** The player has found a note: soft glass, from where its singer listens. */
  found(note: number, at: Place): void {
    const { e, harmony } = this, out = e.place(at, 14, 0.7);
    out.connect(e.bus.voice);
    bell(e, out, harmony.note(note) * 4, e.now + 0.02, A.found, 2.6, 0.22, [out]);
  }

  /** The great tree plucks a string. */
  string(note: number, at: Place, loud = 1): void {
    const { e, harmony } = this, out = this.stand(() => at, 12, e.now + 8, e.bus.voice), f = harmony.note(note) * 2;
    harp(e, out, f, e.now + 0.02, A.tree * loud, 3.6);
    harp(e, out, f / 2, e.now + 0.03, A.tree * 0.55 * loud, 4.4);
  }

  /** The ground that everybody stands on when they sing together. It grows with every singer. `last`: the end, with a high light on top. */
  chord(seconds: number, share: number, last: boolean): void {
    const { e, harmony } = this, t = e.now + 0.05;
    [0, 2, 3, 4, 5].forEach((n, i) => pad(e, e.bus.music, harmony.note(n), t + i * 0.06, A.chord * (0.5 + 0.5 * share) * (i ? 0.75 : 1.1), seconds, 0.2 + 0.5 * share));
    if (last) [3, 5, 6, 7].forEach((n, i) => bell(e, e.bus.music, harmony.note(n) * 4, t + 0.3 + i * 0.34, A.found * 1.1, 5, 0.3));
  }

  /** Runs ten times per second. */
  tick(): void {
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const s = this.carried[i];
      if (this.e.now > s.until) { s.panner.disconnect(); s.loud.disconnect(); this.carried.splice(i, 1); }
      else this.e.move(s.panner, s.at(), 0.1);
    }
  }
}
