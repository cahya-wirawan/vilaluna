// How somebody moves in a dream: they drift where they look, without doing anything for it. The first real step wakes them. Has no
// browser or Three.js dependency, so tools/test-dreams.ts can run it.
import { CONFIG } from '../config.ts';
import type { Dream } from '../world/dreams.ts';
import type { CharacterBody, Physics } from '../world/physics.ts';

const M = CONFIG.dreams.moves;
type Place = { x: number; y: number; z: number };
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Drifting {
  dream: Dream | null = null;
  /** Seconds since the dream began. */
  time = 0;
  /** For those who asked for reduced motion: much slower, and without swaying. */
  plain = false;
  /** They read or choose something, and the dream waits for them. */
  waits = false;
  /** They hum. It lifts them a little. */
  voice = false;
  /** How near the planet is, 0..1. It comes to those who look at it. */
  near = 0;
  /** Where it stands: a direction of length 1. */
  toward: Place = { x: 0, y: 0, z: -1 };
  /** Height of the water at a place, or -Infinity. */
  water: (at: Place) => number = () => -Infinity;
  /** They have taken a step. */
  onStep: () => void = () => {};
  private readonly body: CharacterBody;
  private readonly physics: Physics;
  private readonly wish: Place = { x: 0, y: 0, z: 0 };
  private hum = 0;

  constructor(body: CharacterBody, physics: Physics) { this.body = body; this.physics = physics; }

  get active(): boolean { return this.dream !== null; }
  /** Metres from the feet to the eyes. */
  get eye(): number { return this.dream === 'small' ? M.small.eye : CONFIG.player.eyeHeight; }
  /** Metres per second. */
  get speed(): number { const v = this.body.velocity; return this.active ? Math.hypot(v.x, v.y, v.z) : 0; }

  /** `at`: where the feet are. */
  begin(dream: Dream, at: Place): void {
    this.dream = dream;
    this.time = this.near = this.hum = 0;
    this.body.carry(at.x, at.y, at.z);
  }

  end(): void { this.dream = null; }

  /** `yaw`, `pitch`: where they look, in radians. `steps`: how much they want to walk. */
  update(dt: number, o: { yaw: number; pitch: number; steps: number }): void {
    const { dream, body, wish } = this;
    if (!dream) return;
    if (this.waits) { wish.x = wish.y = wish.z = 0; return void body.soar(wish, dt, M.settle * 0.5); }
    this.time += dt;
    // A key that was still down when they fell asleep does not count, nor does one that is only brushed.
    if (o.steps > 0.3 && this.time > M.deaf) return this.onStep();
    this.hum += ((this.voice ? 1 : 0) - this.hum) * (1 - Math.exp(-dt / 0.6));
    const { pace } = CONFIG.dreams[dream], calm = this.plain ? M.plain : 1, slow = pace * calm * smooth(0, M.begins, this.time), c = Math.cos(o.pitch), way = { x: -Math.sin(o.yaw) * c, y: Math.sin(o.pitch), z: -Math.cos(o.yaw) * c };
    const { x, y, z } = body.position, ground = Math.max(this.physics.groundHeight(x, z, y + 0.5, true, false) ?? -20, this.water(body.position)), sway = this.plain ? 0 : Math.sin(this.time * 0.42) * M.sway;
    wish.x = way.x * slow; wish.z = way.z * slow;
    if (dream === 'small') {
      // The petal keeps just above the ground, and higher for those who look up. It rises over whatever lies ahead.
      const next = Math.max(ground, this.physics.groundHeight(x + way.x * 0.7, z + way.z * 0.7, y + 0.9, true, false) ?? ground), high = next + M.small.above + smooth(0.02, 0.9, o.pitch) * M.small.up + this.hum * 0.6;
      wish.y = clamp((high - y) * 1.5, -0.5, 0.7) + sway * 0.22;
      return void body.soar(wish, dt, M.settle * 0.7);
    }
    wish.y = way.y * slow * (way.y < 0 ? smooth(0.4, M.low * 1.6, y - ground) : 1) + sway + this.hum * M.lifts * calm;
    // Never down to the ground, never out of the canyon, and never higher than the rocks.
    wish.y += Math.max(0, M.low - (y - ground)) * 0.8;
    wish.y -= Math.max(0, y - M.high) * 0.5;
    const { middle, half } = M.room, dx = x - middle[0], dz = z - middle[1], out = Math.hypot(dx / half[0], dz / half[1]);
    if (out > 1) { const k = Math.min(1, (out - 1) * 6) * (slow + 0.5), l = Math.hypot(dx, dz); wish.x -= (dx / l) * k * 1.6; wish.z -= (dz / l) * k * 1.6; }
    body.soar(wish, dt, M.settle);
    const { toward: t } = this, ahead = way.x * t.x + way.y * t.y + way.z * t.z;
    if (dream === 'planet') this.near = clamp(this.near + (dt / M.comes) * calm * smooth(0.35, 0.9, ahead));
  }
}
