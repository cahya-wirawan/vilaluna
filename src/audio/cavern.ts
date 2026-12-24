import { CONFIG } from '../config.ts';
import type { Cave } from '../world/cave.ts';
import { STEPS } from '../world/stoneCircle.ts';
import type { Engine, Place } from './engine.ts';
import type { Harmony } from './harmony.ts';
import { crystal } from './instruments.ts';

const A = CONFIG.audio.cave;

/** What there is to hear in the hidden cave: still air, falling drops, and crystals that sing. */
export class Cavern {
  /** A drop has reached the pool. */
  onDrip: (at: Place) => void = () => {};
  private readonly e: Engine;
  private readonly harmony: Harmony;
  private readonly cave: Cave;
  private readonly air: GainNode;
  private wait = 1;
  private readonly falling: { at: Place; after: number; pool: boolean }[] = [];

  constructor(e: Engine, harmony: Harmony, cave: Cave) {
    this.e = e; this.harmony = harmony; this.cave = cave;
    this.air = e.gain(0);
    // The breath of a large room: next to nothing, but one notices when it is gone.
    e.hiss('brown', 0.7).connect(e.filter('bandpass', 92, 0.8)).connect(this.air).connect(e.bus.cave);
  }

  /** A note of the scale. Songs keep to the triad of the key, so that a melody is the same whenever it is heard. */
  sing(at: Place, voice: number, strength: number): void {
    const { e, harmony } = this, out = e.place(at, 5, 0.8);
    out.connect(e.bus.voice);
    crystal(e, out, songPitch(harmony, voice) * 2, e.now + 0.02, A.crystal * (0.35 + 0.65 * strength), 4.6 - voice * 0.22, strength);
  }

  /** Everything wakes: a slow chord out of all crystals. */
  swell(): void {
    const { e, harmony, cave } = this;
    cave.plan.voices.forEach((v, i) => {
      const out = e.place({ x: v.x, y: v.y + 1, z: v.z }, 7, 0.7);
      out.connect(e.bus.voice);
      crystal(e, out, songPitch(harmony, i) * (i > 4 ? 1 : 2), e.now + 0.1 + i * 0.13, A.crystal * 0.42, 7, 0.2);
    });
  }

  /** Runs ten times per second. `share`: how far in the listener is, 0..1. */
  tick(share: number): void {
    const { e, cave } = this;
    e.to(this.air.gain, A.air * share, 0.8);
    for (let i = this.falling.length - 1; i >= 0; i--) if ((this.falling[i].after -= 0.1) <= 0) this.land(this.falling.splice(i, 1)[0]);
    if (share < 0.05 || (this.wait -= 0.1) > 0) return;
    this.wait = 0.5 + Math.random() ** 2 * 3.4;
    const [x, y, z, foot] = cave.plan.tips[Math.floor(Math.random() * cave.plan.tips.length)];
    this.falling.push({ at: { x, y: foot, z }, after: Math.sqrt((2 * (y - foot)) / 9.81), pool: Math.abs(foot - CONFIG.world.cave.pool.level) < 0.02 });
  }

  private land({ at, pool }: { at: Place; pool: boolean }): void {
    const { e } = this, t = e.now + 0.01, out = e.place(at, 2.2, 1, true), f = pool ? 620 + 700 * Math.random() : 1500 + 1300 * Math.random(), level = A.drop * (0.5 + 0.5 * Math.random());
    // Into water a drop rings upward, on stone it only ticks.
    const amp = e.envelope(t, level, 0.002, pool ? 0.16 : 0.05), tone = e.tone('sine', f, t, 0.5, [amp, out]);
    tone.frequency.setValueAtTime(f * (pool ? 0.72 : 1), t);
    tone.frequency.exponentialRampToValueAtTime(f * (pool ? 1.55 : 0.8), t + 0.07);
    tone.connect(amp).connect(out).connect(e.bus.cave);
    if (pool) this.onDrip(at);
  }
}

/** The pitch of a stone or a crystal in a song. */
export const songPitch = (harmony: Harmony, rank: number): number => harmony.pitch(TRIAD[rank % TRIAD.length]);
/** For each note, from the lowest to the highest: a step of the scale, from the triad on its root. */
const TRIAD = STEPS.map((_, i) => [0, 2, 4][i % 3] + 7 * Math.floor(i / 3) - 7);
