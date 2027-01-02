// The hollow rocks at the edge of the Windmoor. The wind always blows through them, and a hand or a voice lets one sing: from then
// on each gust plays its note. Once all of them are awake, the wind goes along the edge and plays them together. There is no wrong note.
import { CONFIG } from '../config.ts';
import type { PipeSpot } from './pipePlan.ts';

const P = CONFIG.pipes, S = P.song, clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
type Place = { x: number; y: number; z: number };
/** silent: one or more still sleep. ready: all are awake, and it begins soon. plays: the wind plays all of them together. rests: for a while afterwards. */
export type PipeStage = 'silent' | 'ready' | 'plays' | 'rests';
export type PipeWhy = 'hand' | 'hum';
export interface KeptPipes { /** The note of each rock, -1 for one that sleeps. */ notes: number[]; /** How often all of them have played together. */ heard: number }

/** What an older forest has kept. Nothing of it is trusted. */
export const recallPipes = (from: unknown, count = P.rocks.length): KeptPipes => {
  const { notes, heard } = (from && typeof from === 'object' ? from : {}) as { notes?: unknown; heard?: unknown };
  return {
    notes: Array.from({ length: count }, (_, i) => { const n = Array.isArray(notes) ? notes[i] : -1; return Number.isInteger(n) && n >= 0 && n < S.notes ? n as number : -1; }),
    heard: typeof heard === 'number' && Number.isFinite(heard) && heard > 0 ? Math.min(1e6, Math.floor(heard)) : 0,
  };
};

export class WindPipes {
  /** A rock has got a note, or another one. `first`: it has slept until now. */
  onNote: (index: number, first: boolean, why: PipeWhy) => void = () => {};
  /** All of them play together, for the first time or once more. */
  onPlay: (first: boolean) => void = () => {};
  /** The great gust reaches a rock. */
  onWave: (index: number, note: number) => void = () => {};
  /** The last chord has faded. */
  onEnd: (first: boolean) => void = () => {};
  /** They have been interrupted, because they are given other notes from outside. */
  onStop: () => void = () => {};
  /** How strong the wind is at a place, 0..1. */
  gust: (x: number, z: number) => number = () => 0.5;
  readonly spots: readonly PipeSpot[];
  readonly notes: number[];
  /** How strongly the wind sings in each of them, how bright it is in there, and how far it is awake: all 0..1. */
  readonly breath: number[];
  readonly light: number[];
  readonly awake: number[];
  /** Its note as the light shows it, which slides from one to the next. */
  readonly tone: number[];
  stage: PipeStage = 'silent';
  heard = 0;
  /** Seconds since this stage began. */
  time = 0;
  private readonly flash: number[];
  private wait = 0;
  private first = false;

  constructor(spots: readonly PipeSpot[]) {
    this.spots = spots;
    const row = (v: number) => spots.map(() => v);
    this.notes = row(-1); this.breath = row(0); this.light = row(0); this.awake = row(0); this.tone = row(0.5); this.flash = row(0);
  }

  get kept(): KeptPipes { return { notes: [...this.notes], heard: this.heard }; }

  restore(from: unknown): void {
    const { notes, heard } = recallPipes(from, this.spots.length);
    notes.forEach((n, i) => { this.notes[i] = n; this.awake[i] = n < 0 ? 0 : 1; this.tone[i] = n < 0 ? 0.5 : n / (S.notes - 1); this.flash[i] = 0; });
    this.heard = heard;
    if (this.playing) this.onStop();
    // Whoever comes back to a full choir hears it again as soon as they touch one of them.
    this.stage = this.full ? 'rests' : 'silent';
    this.time = this.full ? S.rest : 0;
  }

  get known(): number { return this.notes.filter((n) => n >= 0).length; }
  get full(): boolean { return this.notes.every((n) => n >= 0); }
  get playing(): boolean { return this.stage === 'plays'; }

  /** What a hand would reach: the rock itself, or the air in one of its hollows. */
  find(eye: Place, ahead: Place, solid: number): { index: number; at: Place } | null {
    const far = Math.min(solid, S.reach), on = (d: number): Place => ({ x: eye.x + ahead.x * d, y: eye.y + ahead.y * d, z: eye.z + ahead.z * d });
    for (const [index, s] of this.spots.entries()) {
      if (Math.hypot(s.x - eye.x, s.z - eye.z) > S.reach + 1.4) continue;
      const { wide, thick, high } = P.rocks[index], at = on(solid);
      if (solid <= S.reach && Math.hypot(at.x - s.x, at.z - s.z) < wide + thick + 0.25 && at.y > s.y + 0.16 && at.y < s.y + high + 0.3) return { index, at };
      const m = s.mouth, along = (m.x - eye.x) * ahead.x + (m.y - eye.y) * ahead.y + (m.z - eye.z) * ahead.z, p = on(along);
      if (along > 0.2 && along < far + 0.4 && Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z) < wide * 0.8) return { index, at: { ...m } };
    }
    return null;
  }

  /** A hand: it wakes, or it changes to the next note. */
  touch(index: number): void {
    const was = this.notes[index];
    this.set(index, was < 0 ? (index * 2 + 1) % S.notes : (was + 1) % S.notes, 'hand');
  }

  /** The nearest rock that hears a voice at this place, or -1. */
  near(at: Place): number {
    let best = -1, least: number = S.hears;
    this.spots.forEach((s, i) => { const d = Math.hypot(s.x - at.x, s.z - at.z); if (d < least && Math.abs(s.y - at.y) < 5) { least = d; best = i; } });
    return best;
  }

  /** Somebody hums beside one of them, and it takes over how high that is. `up`: how high they look, in degrees. True if one listens. */
  hum(at: Place, up: number): boolean {
    const index = this.near(at);
    if (index < 0) return false;
    const note = clamp(Math.round((S.notes - 1) / 2 + (up - S.middleDeg) / S.noteDeg), 0, S.notes - 1);
    if (note !== this.notes[index] && this.wait <= 0) this.set(index, note, 'hum');
    else if (this.full && this.stage === 'rests' && this.time > S.rest) this.begin('ready');
    return true;
  }

  private set(index: number, note: number, why: PipeWhy): void {
    const first = this.notes[index] < 0;
    this.notes[index] = note;
    this.flash[index] = 1;
    this.wait = S.slow;
    this.onNote(index, first, why);
    // Whoever still looks for other notes is given the time for it.
    if (this.full && (this.stage === 'silent' || this.stage === 'ready' || (this.stage === 'rests' && this.time > S.rest))) this.begin('ready');
  }

  private begin(stage: PipeStage): void { this.stage = stage; this.time = 0; }

  /** `wind`: how hard it blows today, about 1 on a usual day. */
  update(dt: number, wind = 1): void {
    const { spots, stage } = this, n = spots.length, before = this.time;
    this.time += dt;
    this.wait -= dt;
    if (stage === 'ready' && this.time > S.after) {
      this.first = this.heard === 0;
      this.begin('plays');
      this.onPlay(this.first);
    } else if (stage === 'plays' && this.time > S.seconds) {
      this.heard++;
      this.begin('rests');
      this.onEnd(this.first);
    }
    const plays = this.stage === 'plays', last = S.seconds - S.chord, t = this.time;
    for (let i = 0; i < n; i++) {
      const s = spots[i], awake = this.notes[i] >= 0, here = this.gust(s.x, s.z);
      let breath = (0.16 + 0.84 * smooth(0.2, 0.75, here)) * clamp(0.45 + 0.55 * wind, 0.3, 1.25);
      if (plays) {
        // One gust after another runs along the edge, there and back. In the end it blows through all of them.
        const front = (time: number) => { const k = Math.floor(time / S.wave), share = (time / S.wave - k) * (n + 2) - 1.5; return k % 2 ? n - 1 - share : share; };
        const wave = Math.exp(-(((i - front(t)) / 1.25) ** 2)), all = smooth(last - 1.5, last + 0.8, t) * smooth(S.seconds, S.seconds - 3.2, t);
        breath = Math.max(t < last ? 0.24 + 0.76 * wave : 0.24, all);
        if (stage === 'plays' && t < last && Math.floor(before / S.wave) === Math.floor(t / S.wave) && (front(before) - i) * (front(t) - i) <= 0 && front(before) !== front(t)) this.onWave(i, this.notes[i]);
      }
      this.breath[i] += (breath - this.breath[i]) * (1 - Math.exp(-dt / (plays ? 0.35 : 0.6)));
      this.flash[i] *= Math.exp(-dt / 1.3);
      this.awake[i] += ((awake ? 1 : 0) - this.awake[i]) * (1 - Math.exp(-dt / 0.8));
      if (awake) this.tone[i] += (this.notes[i] / (S.notes - 1) - this.tone[i]) * (1 - Math.exp(-dt / 0.3));
      // Before anybody has touched one, a breath of light in the gusts shows that there is something in it.
      const own = this.awake[i] * (0.28 + 0.72 * this.breath[i]) + (1 - this.awake[i]) * S.asleep * this.breath[i] ** 2;
      this.light[i] = own + this.flash[i] * 0.9;
    }
  }
}
