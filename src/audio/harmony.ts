// The notes of the place. Music, flowers, grazers and the player's own voice all take theirs from here, so nothing ever clashes.

/** Steps of a scale in semitones, and chords built on it. The first number of a chord is its bass. `grounds`: what a garden stands on while it plays, one for each round. */
interface Mode { until: number; name: string; steps: number[]; chords: number[][]; grounds: number[] }

/** From just before dawn to deep night: open and bright, warm and still, then darker and further away. */
const MODES: Mode[] = [
  { until: 4.6, name: 'night', steps: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 4, 7, 9], [5, 9, 11, 14], [2, 6, 9, 11], [3, 7, 9, 12]], grounds: [0, -2, -5, -1] },
  { until: 8, name: 'dawn', steps: [0, 2, 4, 6, 7, 9, 11], chords: [[0, 4, 8, 11], [1, 5, 8, 10], [4, 8, 9, 13], [2, 6, 9, 11]], grounds: [0, -2, 1, -3] },
  { until: 16.8, name: 'day', steps: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 8, 9], [3, 7, 9, 11], [5, 9, 11, 14], [4, 8, 10, 12]], grounds: [0, -2, -4, -3] },
  { until: 20.2, name: 'dusk', steps: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 4, 8, 9], [3, 7, 9, 12], [6, 8, 10, 13], [1, 5, 7, 10]], grounds: [0, -4, -1, -5] },
  { until: 24, name: 'night', steps: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 4, 7, 9], [5, 9, 11, 14], [2, 6, 9, 11], [3, 7, 9, 12]], grounds: [0, -2, -5, -1] },
];

/** For each of the eight notes of the stones, the crystals and the song of the forest: a step of the scale, from the triad on its root. */
const TRIAD = Array.from({ length: 8 }, (_, i) => [0, 2, 4][i % 3] + 7 * Math.floor(i / 3) - 7);

/** The five notes of each octave that a garden plays with, in bright and in dark modes. None of them is a semitone away from another. */
const LADDER = { bright: [0, 1, 2, 4, 5], dark: [0, 2, 3, 4, 6] };

export class Harmony {
  /** D3. */
  readonly root = 146.83;
  mode = MODES[2];
  chord = MODES[2].chords[0];
  private at = 0;
  private still = false;

  /** Somebody sings a song of this place. As long as that lasts, everything stays on the chord of the key. */
  get settled(): boolean { return this.still; }
  set settled(on: boolean) {
    this.still = on;
    if (on) { this.at = 0; this.chord = this.mode.chords[0]; }
  }

  /** Moves on to the next chord. A new time of day brings its own scale with it. */
  advance(hour: number): void {
    const mode = MODES.find((m) => hour < m.until)!;
    if (mode.name !== this.mode.name || this.settled) { this.mode = mode; this.at = 0; }
    else this.at = Math.random() < 0.3 ? 0 : (this.at + 1 + Math.floor(Math.random() * 2)) % mode.chords.length;
    this.chord = mode.chords[this.at];
  }

  /** Frequency of a step of the scale. 7 is an octave up. */
  pitch(step: number): number {
    const { steps } = this.mode, octave = Math.floor(step / 7);
    return this.root * 2 ** (octave + steps[step - octave * 7] / 12);
  }

  /** One of the eight notes of songs. They keep to the triad of the key, so that a melody is the same whenever it is heard. */
  note(rank: number): number {
    return this.pitch(TRIAD[rank % TRIAD.length]);
  }

  /** The step of the scale for a note of a garden that plays, from 0 upwards. */
  rung(rank: number): number {
    const five = this.mode.steps[2] === 4 ? LADDER.bright : LADDER.dark;
    return five[((rank % 5) + 5) % 5] + 7 * Math.floor(rank / 5);
  }

  /** The chord of the key sounds at the moment, so songs fit in. */
  get home(): boolean {
    return this.at === 0;
  }

  /** The step of the current chord that lies nearest. */
  settle(step: number): number {
    let best = step, off = 99;
    for (const c of this.chord) for (const o of [-14, -7, 0, 7, 14]) { const d = Math.abs(c + o - step); if (d < off) { off = d; best = c + o; } }
    return best;
  }
}
