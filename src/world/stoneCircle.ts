// A circle of singing stones on the Windmoor. A light goes round it without end, and every stone that is awake sings as it
// passes, so whoever wakes a few of them has made a small tune. There is no right one.
import { CONFIG } from '../config.ts';
import type { Physics } from './physics.ts';

const S = CONFIG.world.stones, A = CONFIG.answers.stones, SUNK = 0.45;
type Place = { x: number; y: number; z: number };

/** `step`: its note, counted in steps of the scale. */
export interface StoneSpot extends Place { yaw: number; height: number; wide: number; thick: number; lean: number; step: number }

/** Tall stones sing low. They stand mixed, so that the circle has no beginning. For each stone, which of the notes it has: 0 is the lowest. */
export const RANKS: readonly number[] = [0, 4, 2, 6, 1, 5, 3, 7];
/** The notes, counted in steps of the scale. The crystals of the hidden cave have the same ones. */
export const STEPS: readonly number[] = [0, 2, 4, 7, 9, 11, 14, 16];
/** A melody: for each beat which note is sung, or null for a rest. */
export type Tune = readonly (number | null)[];

export const stoneSpots = (ground: (x: number, z: number) => number): StoneSpot[] => {
  return Array.from({ length: S.count }, (_, i) => {
    const a = (i / S.count) * Math.PI * 2 + 0.2, rank = RANKS[i % RANKS.length], share = rank / (S.count - 1), x = S.x + Math.cos(a) * S.radius, z = S.z + Math.sin(a) * S.radius;
    return { x, y: ground(x, z), z, yaw: Math.PI / 2 - a, height: S.height[0] + (S.height[1] - S.height[0]) * share, wide: 0.42 - 0.1 * share, thick: 0.27 - 0.05 * share, lean: 0.05 * Math.sin(i * 2.7), step: STEPS[rank % STEPS.length] };
  });
};

export const STONE_SIDES = 22, STONE_ROWS = 18;
/** A point on a stone: `u` runs around it, `v` from its foot below the ground to its top. */
export const stonePoint = (s: StoneSpot, index: number, u: number, v: number): [number, number, number] => {
  const a = u * Math.PI * 2, rise = Math.min(1, v / 0.86), cap = v < 0.86 ? 0 : (v - 0.86) / 0.14, seed = index * 1.7;
  const taper = (1.12 - 0.4 * rise ** 1.4 + 0.07 * Math.sin(rise * 5 + seed)) * Math.sqrt(Math.max(0, 1 - cap * cap)), round = (c: number) => Math.sign(c) * Math.abs(c) ** 0.72;
  const bump = 1 + 0.05 * Math.sin(a * 2 + rise * 4 + seed) + 0.03 * Math.sin(a * 5 - rise * 7 + seed * 2) + 0.018 * Math.sin(a * 9 + rise * 17);
  const px = round(Math.cos(a)) * s.wide * taper * bump, pz = round(Math.sin(a)) * s.thick * taper * bump, full = s.height + SUNK;
  const y = -SUNK + full * (0.93 * rise + 0.07 * Math.sin((cap * Math.PI) / 2)) + 0.16 * px * rise * Math.cos(seed), out = pz + s.lean * y, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [s.x + px * c + out * n, s.y + y, s.z + out * c - px * n];
};

export const addStones = (physics: Physics, spots: readonly StoneSpot[]): void => spots.forEach((s, i) => {
  const points: number[] = [];
  for (let r = 0; r <= 6; r++) for (let k = 0; k < 10; k++) points.push(...stonePoint(s, i, k / 10, r / 6));
  physics.addConvex(new Float32Array(points));
});

/** Circles that animals walk around. */
export const stoneBodies = (spots: readonly StoneSpot[]): { x: number; z: number; r: number }[] => spots.map(({ x, z, wide }) => ({ x, z, r: wide + 0.12 }));

/** Who is awake, and where the light is. Knows nothing of graphics or sound, so that it can be tested by itself. */
export class StoneRound {
  /** A stone sings. `first`: because it has just been touched. */
  onSing: (index: number, first: boolean) => void = () => {};
  /** The light has reached a stone, asleep or not. */
  onPass: (index: number) => void = () => {};
  /** The circle has sung a melody from beginning to end. */
  onTune: (tune: Tune) => void = () => {};
  readonly awake: number[];
  /** The stone that the light reached last. */
  at = 0;
  private wait = A.beat;
  /** Beats since a hand last changed the melody. */
  private same = 0;
  private song: { tune: Tune; beat: number } | null = null;

  constructor(count = S.count) {
    this.awake = Array.from({ length: count }, () => 0);
  }

  /** Wakes a stone, or lets it sleep. True if it is awake now. */
  touch(index: number): boolean {
    this.awake[index] = this.awake[index] > 0 ? 0 : A.rounds;
    this.same = 0;
    this.song = null;
    if (this.awake[index]) this.onSing(index, true);
    return this.awake[index] > 0;
  }

  /** Someone hums. If no stone is awake, they sing an old song once. */
  hum(tune: Tune): void {
    if (this.singing) return;
    this.song = { tune, beat: 0 };
    this.wait = A.beat * 1.6;
  }

  /** True while they sing the old song. */
  get recital(): boolean {
    return this.song !== null;
  }

  /** True while any stone is awake, or while they sing the old song. */
  get singing(): boolean {
    return this.song !== null || this.awake.some((n) => n > 0);
  }

  update(dt: number): void {
    if (!this.singing) { this.wait = A.beat; return; }
    for (this.wait -= dt; this.wait <= 0; this.wait += A.beat) {
      if (this.song) {
        const { tune, beat } = this.song, rank = tune[beat], index = rank === null ? -1 : RANKS.indexOf(rank);
        if (index >= 0) { this.onPass(index); this.onSing(index, false); }
        if (++this.song.beat < tune.length) continue;
        this.song = null;
        this.onTune(tune);
        return;
      }
      this.at = (this.at + 1) % this.awake.length;
      this.onPass(this.at);
      if (this.awake[this.at] > 0) {
        this.awake[this.at]--;
        this.onSing(this.at, false);
      }
      // Once around without a change, with at least two notes in it: that is a melody.
      if (++this.same === this.awake.length && this.awake.filter((n) => n > 0).length > 1) this.onTune(this.awake.map((n, i) => (n > 0 ? RANKS[i] : null)));
    }
  }
}
