// The warm wind of some afternoons: seeds from all over the canyon sail past the visitor, and any of them can be caught.
import type { Color } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Seeds } from '../rendering/seeds.ts';

const S = CONFIG.weather.wind.seeds;
type Place = { x: number; y: number; z: number };
/** What a gust can bring from further away: a kind of plant, and a place where it grows, for the colour of its light. */
export interface Foreign { kind: string; from: Place }
export interface Windward {
  seeds: Pick<Seeds, 'release'>;
  /** What would grow from a seed of the plants around a place. */
  seedAt(at: Place): string;
  colourAt(at: { x: number; y: number }, shade: number): Color;
  /** Height of the ground, on the level of the place. */
  ground(at: Place): number;
}

export class SeedWind {
  private readonly around: Windward;
  private readonly foreign: readonly Foreign[];
  private readonly rnd: () => number;
  private wait = 0;
  /** Seeds that it has brought so far. */
  total = 0;

  constructor(around: Windward, foreign: readonly Foreign[], rnd: () => number = Math.random) {
    this.around = around; this.foreign = foreign; this.rnd = rnd;
  }

  /** `direction`: where the wind blows to. */
  update(dt: number, amount: number, feet: Place & { yaw: number }, direction: { x: number; y: number }, inside: boolean): void {
    if (amount < 0.15 || inside || dt <= 0) return;
    if ((this.wait -= dt * amount) > 0) return;
    const { rnd, around } = this;
    this.wait = (0.5 + rnd()) / S.rate;
    // They set out upwind, a little toward the side to which one looks, and are blown past.
    const far = S.ahead[0] + (S.ahead[1] - S.ahead[0]) * rnd(), side = (rnd() + rnd() - 1) * S.aside * (rnd() < 0.5 ? 0.35 : 1), look = 1.9, x = feet.x - direction.x * far - direction.y * side - Math.sin(feet.yaw) * look, z = feet.z - direction.y * far + direction.x * side - Math.cos(feet.yaw) * look;
    const ground = Math.max(around.ground({ x, y: feet.y, z }), feet.y - 4), y = Math.min(ground, feet.y + 2) + S.high[0] + (S.high[1] - S.high[0]) * rnd(), at = { x, y, z };
    const guest = rnd() < S.foreign && this.foreign.length ? this.foreign[Math.floor(rnd() * this.foreign.length)] : null;
    around.seeds.release(at, 1, { kind: guest?.kind ?? around.seedAt(at), colour: around.colourAt(guest?.from ?? at, rnd()), adrift: true });
    this.total++;
  }
}
