import { CONFIG } from '../config.ts';
import type { Engine } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { bell, harp, pad, reed } from './instruments.ts';
import type { Piece } from '../world/forestSong.ts';

const A = CONFIG.audio.music;
/** What the music listens to. Everything but the hour runs from 0 to 1. */
export interface Setting { hour: number; day: number; night: number; still: number; rain: number; /** How near the great tree, water, and an open view are. */ tree: number; water: number; open: number; /** The Windmoor and the Lowfen. */ moor: number; fen: number }

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * Music without a beginning or an end. Long chords breathe in and out; single phrases answer the
 * place: a harp below the great tree, glass bells near water, a reed where the view opens.
 */
export class Music {
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly motif: number[];
  private readonly drone: { level: GainNode; oscillators: OscillatorNode[] };
  private nextChord = 0;
  private nextPhrase = 0;
  private step = 7;
  /** Chords and phrases. They step back while somebody sings the song of the forest. */
  private readonly stage: GainNode;
  /** Pieces of the song that the player has sung. The canyon remembers them too. */
  private readonly known: () => readonly Piece[];

  constructor(e: Engine, harmony: Harmony, motif: number[], known: () => readonly Piece[] = () => []) {
    this.e = e; this.harmony = harmony; this.motif = motif; this.known = known;
    this.stage = e.gain(1);
    this.stage.connect(e.bus.music);
    this.nextPhrase = e.now + 9;
    const level = e.gain(0), low = e.filter('lowpass', 240, 0.5);
    // The keynote and its fifth, far below. They come up in stillness and at night.
    const oscillators = [[0.5, 0.5], [0.5015, 0.4], [0.75, 0.24], [1, 0.12]].map(([k, g]) => {
      const o = new OscillatorNode(e.ctx, { type: 'triangle', frequency: harmony.root * k });
      o.connect(e.gain(g)).connect(low);
      o.start();
      return o;
    });
    low.connect(level).connect(e.bus.music);
    this.drone = { level, oscillators };
  }

  /** Somebody sings, or has ended. The keynote below everything stays, for it fits every piece. */
  hush(on: boolean): void {
    if (this.harmony.settled === on) return;
    this.harmony.settled = on;
    this.e.to(this.stage.gain, on ? CONFIG.audio.song.hush : 1, on ? 0.5 : 1.6);
    if (!on) this.nextPhrase = Math.max(this.nextPhrase, this.e.now + 6);
  }

  /** Runs ten times per second, and plans a moment ahead. */
  tick(s: Setting): void {
    const { e, harmony } = this, t = e.now;
    e.to(this.drone.level.gain, A.drone * (0.12 + 0.88 * s.still) * (0.7 + 0.3 * s.night), 2.5);
    if (t > this.nextChord - 0.3) {
      const start = Math.max(t + 0.05, this.nextChord), seconds = (A.chord[0] + (A.chord[1] - A.chord[0]) * Math.random()) * (1 + 0.3 * s.still);
      harmony.advance(s.hour);
      const bright = 0.16 + 0.5 * s.day + 0.2 * s.open - 0.12 * s.rain - 0.12 * s.still;
      // High and thin on the moor, low and close in the fen.
      const shift = (i: number) => (i === 0 ? -7 : s.moor > 0.5 && i > 1 ? 7 : s.fen > 0.5 && i === 3 ? -7 : 0);
      harmony.chord.forEach((c, i) => pad(e, this.stage, harmony.pitch(c + shift(i)), start + i * 0.7 * Math.random(), A.pad * (i === 0 ? 1.15 : 0.85 - i * 0.08), seconds * 1.12, Math.max(0.05, bright)));
      this.nextChord = start + seconds;
    }
    if (t > this.nextPhrase && !harmony.settled) {
      this.phrase(s, t + 0.1);
      const [least, most] = A.phrase;
      this.nextPhrase = t + (least + (most - least) * Math.random()) * (1 + 0.45 * s.still + 0.25 * s.night);
    }
  }

  private phrase(s: Setting, t: number): void {
    const { e, harmony } = this, out = this.stage, songs = harmony.home ? this.known() : [];
    // Now and then it plays a piece of the old song, for those who have sung it.
    if (songs.length && Math.random() < 0.4) return this.recall(pick(songs), s, t);
    // Sometimes the canyon remembers what the player has hummed.
    const remembered = this.motif.length > 1 && Math.random() < 0.6;
    const steps = remembered ? this.motif.splice(0).map((m) => m + 7) : this.wander(2 + Math.floor(Math.random() * 4));
    const roll = Math.random() * (0.35 + s.tree * 1.5 + s.water * 1.2 + s.open * 1.1), kind = roll < s.tree * 1.5 + 0.1 ? 'harp' : roll < s.tree * 1.5 + s.water * 1.2 + 0.25 ? 'bell' : 'reed';
    let at = t;
    steps.forEach((step, i) => {
      const f = harmony.pitch(harmony.settle(step)), level = A.lead * (0.7 + 0.3 * Math.random());
      if (kind === 'harp') { harp(e, out, f, at, level, 3); if (i === 0) harp(e, out, f / 2, at, level * 0.8, 4); at += 0.28 + 0.34 * Math.random(); }
      else if (kind === 'bell') { bell(e, out, f * 2, at, level * 0.55, 3.6, 0.45 + 0.3 * s.day); at += 0.5 + 1.1 * Math.random() ** 2; }
      else if (i < 3) { reed(e, out, f, at, level * 0.6, 4.5 + 2 * Math.random()); at += 2.6 + 1.4 * Math.random(); }
    });
  }

  private recall(piece: Piece, s: Setting, t: number): void {
    const { e, harmony } = this, slow = 0.55 + 0.25 * Math.random(), glass = s.water > s.tree && s.water > 0.3;
    piece.notes.forEach((n, i) => {
      const f = harmony.note(n) * 2, at = t + piece.starts[i] * slow, level = A.lead * (0.62 + 0.2 * Math.random());
      if (glass) bell(e, this.stage, f * 2, at, level * 0.5, 3.6, 0.4);
      else { harp(e, this.stage, f, at, level, 3.2); if (i === 0) harp(e, this.stage, f / 2, at, level * 0.7, 4); }
    });
  }

  /** A few steps up or down from where the last phrase ended. */
  private wander(count: number): number[] {
    return Array.from({ length: count }, () => {
      this.step += pick([-3, -2, -1, 1, 2, 2, 4]);
      if (this.step < 3 || this.step > 15) this.step = 7 + Math.floor(Math.random() * 3);
      return this.step;
    });
  }

  /** At night: a wave of light sets out, and a chord rises with it. */
  swell(): void {
    const { e, harmony } = this, t = e.now + 0.3;
    harmony.chord.slice(1).forEach((c, i) => pad(e, e.bus.music, harmony.pitch(c + 7), t + i * 0.45, A.swell, 6.5, 0.75));
    bell(e, e.bus.music, harmony.pitch(harmony.chord[1] + 14), t + 1.6, A.swell * 0.7, 4, 0.3);
  }
}
