// What the player does with a lamp of their own: takes it out, puts it away, and carries it through the canyon.
import type { PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { settings } from '../core/settings.ts';
import type { World } from '../world/world.ts';
import type { Player } from './player.ts';

export class Lantern {
  /** It goes up into the hand, or down. */
  onSwitch: (out: boolean) => void = () => {};
  /** They have no lamp yet. */
  onNone: () => void = () => {};
  private readonly world: World;
  private readonly player: Player;
  private readonly camera: PerspectiveCamera;

  constructor(world: World, player: Player, camera: PerspectiveCamera) {
    this.world = world;
    this.player = player;
    this.camera = camera;
  }

  /** The key for it goes down. */
  toggle(): void {
    const { hand } = this.world.lamps;
    if (!hand.own) return this.onNone();
    hand.out = !hand.out;
    this.onSwitch(hand.out);
  }

  /** How much it shows in the dark, for those who live here. */
  get shows(): number {
    const { hand } = this.world.lamps;
    return hand.own && hand.out ? hand.raised * this.world.dark : 0;
  }

  /** `solid`: metres to the first solid thing ahead. `carried`: something else moves the player. */
  update(dt: number, hums: boolean, solid: number, carried: boolean): void {
    const { hand } = this.world.lamps, { position, rotation } = this.camera;
    hand.voice = hums;
    if (dt > 0) hand.hold(dt, { eye: position, yaw: rotation.y, pitch: rotation.x, speed: carried ? 0 : this.player.speed, solid, calm: settings.values.reducedMotion, wide: Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect });
  }

  /** While somebody takes a picture, it stands in the ground where they are. */
  putDown(): void {
    const { hand } = this.world.lamps, { x, y, z } = this.player.body.position;
    if (hand.own && hand.out) hand.stand({ x, y, z }, this.player.eyes.yaw, CONFIG.lamps.hand.beside);
  }
}
