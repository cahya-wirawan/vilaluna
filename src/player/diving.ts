// Slipping under the water of a deep pool, swimming there, and coming up again. The eyes always move on a smooth line. With
// reduced motion the view fades instead of sinking. Has no browser or Three.js dependency, so tools/test-dive.ts can run it.
import { CONFIG } from '../config.ts';
import type { CharacterBody, Physics } from '../world/physics.ts';

const S = CONFIG.diving, ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
type Place = { x: number; y: number; z: number };
/** dry: on their feet. down: slipping under. under: swimming. up: coming up. */
export type DivingState = 'dry' | 'down' | 'under' | 'up';

/** What the swimmer wants: to the right, ahead and straight up, each -1..1, and where they look, in radians. */
export interface Stroke { x: number; y: number; lift: number; brisk: boolean; yaw: number; pitch: number; /** From the settings. */ speed: number }

export class Diving {
  state: DivingState = 'dry';
  /** Height of the water that they are in. */
  level = -Infinity;
  /** Height of the eyes while they are not dry. */
  eye = 0;
  /** Seconds without a move. */
  idle = 0;
  /** The view fades instead of moving, for those who asked for reduced motion. */
  plain = false;
  onState: (state: DivingState) => void = () => {};
  /** The view has to be covered for a moment. */
  onFade: () => void = () => {};
  /** Something has stirred the surface: strength 0..1. */
  onBreak: (at: Place, strength: number) => void = () => {};
  private readonly body: CharacterBody;
  private readonly physics: Physics;
  private readonly water: (at: Place) => number;
  private readonly wish: Place = { x: 0, y: 0, z: 0 };
  private from = 0;
  private time = 0;

  /** `water`: height of the water at a place, or -Infinity. */
  constructor(body: CharacterBody, physics: Physics, water: (at: Place) => number) {
    this.body = body; this.physics = physics; this.water = water;
  }

  get active(): boolean { return this.state !== 'dry'; }

  /** Metres of water where they stand, down to the bed. What holds them up doesn't count. */
  depth(at: Place = this.body.position): number {
    const level = this.water(at);
    if (level === -Infinity) return 0;
    const bed = this.physics.groundHeight(at.x, at.z, level + 0.02, false, true);
    return bed === null ? 0 : level - bed;
  }

  /** Whether they stand in water that is deep enough. */
  get offers(): boolean {
    const p = this.body.position, level = this.water(p);
    return !this.active && level - p.y > 0.55 && level - p.y < 1.1 && this.depth() > S.least;
  }

  /** Slips under. `eye`: where the eyes are now. */
  slip(eye: number): boolean {
    if (!this.offers) return false;
    this.level = this.water(this.body.position);
    this.from = this.eye = eye;
    this.enter('down');
    if (this.plain) this.onFade();
    return true;
  }

  /** Out of the water at once. Whoever calls this puts the player somewhere. */
  abort(): void {
    if (this.active) this.enter('dry');
  }

  /** Puts them right into the water, for the guide and for tests. */
  plunge(at: Place): void {
    this.level = this.water(at);
    this.eye = at.y;
    this.body.carry(at.x, at.y - S.eye, at.z);
    this.enter('under');
  }

  private enter(state: DivingState): void {
    this.time = this.idle = 0;
    this.state = state;
    this.physics.sunk = state === 'under' || state === 'down';
    this.onState(state);
  }

  /** Moves the body. `eye` says where the eyes are afterwards. */
  update(dt: number, stroke: Stroke): void {
    const { body, level, wish } = this, at = body.position;
    this.time += dt;
    if (this.state === 'down') {
      const k = this.plain ? 1 : ease(this.time / S.down), was = this.eye, bed = level - this.depth(), to = Math.max(level - S.first, bed + S.radius + S.crown + 0.02);
      this.eye = this.from + (to - this.from) * k;
      if (was > level && this.eye <= level) this.onBreak({ x: at.x, y: level, z: at.z }, 0.8);
      body.carry(at.x, this.eye - S.eye, at.z);
      if (k >= 1) this.enter('under');
      return;
    }
    if (this.state === 'up') {
      const k = this.plain ? 1 : ease(this.time / S.up), was = this.eye, to = this.footing() + CONFIG.player.eyeHeight;
      this.eye = this.from + (to - this.from) * k;
      if (was < level && this.eye >= level) this.onBreak({ x: at.x, y: level, z: at.z }, 0.55);
      if (k >= 1) { this.enter('dry'); body.stand(this.footing()); }
      return;
    }
    if (this.state !== 'under') return;
    const speed = (stroke.brisk ? S.briskSpeed : S.speed) * stroke.speed, c = Math.cos(stroke.pitch), sin = Math.sin(stroke.yaw), cos = Math.cos(stroke.yaw);
    // They swim where they look.
    wish.x = (stroke.x * cos - stroke.y * sin * c) * speed;
    wish.z = (-stroke.x * sin - stroke.y * cos * c) * speed;
    wish.y = stroke.y * Math.sin(stroke.pitch) * speed + stroke.lift * S.rise;
    const moves = Math.hypot(stroke.x, stroke.y, stroke.lift) > 0.12;
    this.idle = moves ? 0 : this.idle + dt;
    body.swim(wish, dt, level - S.skin - S.eye);
    this.eye = at.y + S.eye;
    if (this.surfaces(wish.y > 0.25, moves)) { this.from = this.eye; if (this.plain) this.onFade(); this.enter('up'); }
  }

  /** Whether they come up now: at the surface with the wish to rise, or where it gets too shallow to swim. */
  private surfaces(rising: boolean, moves: boolean): boolean {
    const { level, eye } = this, at = this.body.position;
    if (eye < level - 1 || this.time < 0.4) return false;
    const shallow = moves && this.depth() < S.stand, there = rising && eye > level - S.skin - 0.06;
    // Not below something that floats on the water.
    return (shallow || there) && this.footing() < level - 0.2 && (this.physics.distance({ x: at.x, y: level + 0.05, z: at.z }, { x: 0, y: 1, z: 0 }, 1.1) ?? 9) > 1;
  }

  /** What they stand on once they are up. */
  private footing(): number {
    const { x, z } = this.body.position;
    return this.physics.groundHeight(x, z, this.level + 0.6, false, false) ?? this.level - CONFIG.water.wadeDepth;
  }
}
