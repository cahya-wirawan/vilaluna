import type { PerspectiveCamera } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { CharacterBody, type Physics } from '../world/physics.ts';
import { settings } from '../core/settings.ts';
import { Diving } from './diving.ts';
import { Drifting } from './drifting.ts';
import { Gliding } from './gliding.ts';
import type { Input } from './input.ts';
import { Stillness } from './stillness.ts';

const RAD = Math.PI / 180;

/** First-person view on top of the physics body. The head only bobs if the player asks for it. */
export class Player {
  readonly body: CharacterBody;
  private readonly camera: PerspectiveCamera;
  private yaw = 0;
  private pitch = 0;
  private viewYaw = 0;
  private viewPitch = 0;
  private eye = 0;
  private walked = 0;
  private bob = 0;
  readonly stillness = new Stillness();
  readonly diving: Diving;
  readonly gliding: Gliding;
  /** Asleep, and somewhere else. */
  readonly drifting: Drifting;
  /** They hold the key that lets them rise. The press that took them under does not count. */
  private rises = false;
  /** Speed over the ground in m/s, as animals see it. */
  speed = 0;
  /** Depth of the water around the feet, in metres. Wading is slower. */
  wade = 0;

  /**
   * Where the eyes are while something carries the player, and how far it has turned since the last frame. `up`: height of the eyes
   * above what they sit on. `keys`: how fast the keys for left and right turn the view, in radians per second.
   */
  seat: { x: number; y: number; z: number; turned: number; up?: number; keys?: number } | null = null;

  /** `water`: height of the water at a place, or -Infinity. */
  constructor(physics: Physics, camera: PerspectiveCamera, water: (at: { x: number; y: number; z: number }) => number = () => -Infinity) {
    this.body = new CharacterBody(physics);
    this.diving = new Diving(this.body, physics, water);
    this.gliding = new Gliding(this.body, physics);
    this.drifting = new Drifting(this.body, physics);
    this.camera = camera;
    camera.rotation.order = 'YXZ';
    this.home();
  }

  /** `aloft`: onto the garden or the bridge, where they lie above the land. `from`: onto the first ground below this height, for the cave. */
  place(x: number, z: number, yawDeg: number, pitchDeg: number, aloft = false, from = 80): void {
    this.diving.abort();
    this.gliding.abort();
    this.body.teleport(x, z, aloft, from);
    this.yaw = this.viewYaw = yawDeg * RAD;
    this.pitch = this.viewPitch = pitchDeg * RAD;
    this.eye = this.body.position.y + CONFIG.player.eyeHeight;
    this.apply();
  }

  /** Stands where every visit begins. */
  home(): void {
    const { x, z, yawDeg, pitchDeg } = CONFIG.world.spawn;
    this.place(x, z, yawDeg, pitchDeg);
  }

  /** Stands on the ground again, with the view as it is. */
  stand(x: number, z: number, aloft = false): void {
    this.diving.abort();
    this.gliding.abort();
    this.body.teleport(x, z, aloft);
    this.apply();
  }

  /** Into the water, with the eyes at a place below its surface. */
  plunge(x: number, y: number, z: number, yawDeg: number, pitchDeg: number): void {
    this.diving.abort();
    this.gliding.abort();
    this.diving.plunge({ x, y, z });
    this.yaw = this.viewYaw = yawDeg * RAD;
    this.pitch = this.viewPitch = pitchDeg * RAD;
    this.eye = y;
    this.apply();
  }

  /** Sits there already, with the view as it was. */
  seated(x: number, z: number, look: { yaw: number; pitch: number }): void {
    this.body.teleport(x, z);
    this.face(look.yaw, look.pitch);
    this.eye = this.body.position.y + CONFIG.stillness.eyeHeight;
    this.apply();
  }

  /** The key for sitting down, in water that is deep enough. */
  slip(): boolean {
    this.rises = false;
    return this.diving.slip(this.eye);
  }

  /** Where the view turns to, in radians. */
  get look(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  /** Share of a turn that is left while someone sits still. */
  get gentle(): number {
    return this.drifting.active ? 1 : 1 - (1 - CONFIG.stillness.lookSpeed) * this.stillness.value;
  }

  /** Turns the view at once. Radians. */
  face(yaw: number, pitch: number): void {
    this.yaw = this.viewYaw = yaw;
    this.pitch = this.viewPitch = pitch;
  }

  /** Turns the view a share of the way. */
  lean(yaw: number, pitch: number, share: number): void {
    const k = Math.min(1, Math.max(0, share));
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * k;
    this.pitch += (pitch - this.pitch) * k;
  }

  update(input: Input, dt: number): void {
    const P = CONFIG.player, I = CONFIG.input, limit = I.pitchLimitDeg * RAD;
    const still = this.stillness, { gentle } = this;
    const { drifting } = this;
    if (still.sitting && !drifting.active && Math.hypot(input.x, input.y) > 0.3) still.set(false);
    still.update(dt);
    this.yaw += input.yaw * gentle;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch + input.pitch * gentle));
    const look = I.lookSmoothing > 0 ? 1 - Math.exp(-dt / I.lookSmoothing) : 1;
    this.viewYaw += (this.yaw - this.viewYaw) * look;
    this.viewPitch += (this.pitch - this.viewPitch) * look;

    if (drifting.active) {
      drifting.update(dt, { yaw: this.viewYaw, pitch: this.viewPitch, steps: Math.hypot(input.x, input.y) });
      this.eye = this.body.position.y + drifting.eye;
      this.speed = this.bob = 0;
      return this.apply();
    }
    const { seat: carried } = this;
    if (carried) {
      // The view turns along with whatever carries it, and stays level.
      this.yaw += carried.turned - input.x * (carried.keys ?? 0) * dt;
      this.viewYaw += carried.turned;
      this.body.carry(carried.x, carried.y - (carried.up ?? CONFIG.ride.seat.up), carried.z);
      this.eye = carried.y;
      this.speed = this.bob = 0;
      return this.apply();
    }
    const { diving } = this;
    if (diving.active) {
      if (!input.sit) this.rises = true;
      const lift = Math.max(-1, Math.min(1, input.lift + (input.sit && this.rises ? 1 : 0)));
      if (still.sitting && Math.abs(lift) > 0.3) still.set(false);
      diving.update(dt, { x: input.x, y: input.y, lift, brisk: input.brisk, yaw: this.viewYaw, pitch: this.viewPitch, speed: settings.values.speed });
      if (diving.state === 'under' && diving.idle > CONFIG.diving.settle) still.set(true);
      this.eye = diving.eye;
      this.speed = Math.hypot(this.body.velocity.x, this.body.velocity.y, this.body.velocity.z);
      this.bob = 0;
      return this.apply();
    }
    const { gliding } = this;
    if (gliding.active || gliding.catches(this.viewYaw)) {
      still.set(false);
      // The keys for left and right turn the view, and the leaf follows.
      this.yaw -= input.x * CONFIG.glide.keys * dt;
      const off = this.eye - this.body.position.y - P.eyeHeight;
      gliding.update(dt, { y: input.y, yaw: this.viewYaw, pitch: this.viewPitch, speed: settings.values.speed });
      this.eye = this.body.position.y + P.eyeHeight + off * Math.exp(-dt / 0.22);
      this.speed = this.bob = 0;
      return this.apply();
    }
    const drag = 1 - (1 - CONFIG.water.wadeSpeed) * Math.min(1, this.wade / CONFIG.water.wadeDepth);
    const speed = (input.brisk ? P.briskSpeed : P.walkSpeed) * settings.values.speed * drag * Math.max(0, 1 - still.lowered * 1.6), sin = Math.sin(this.viewYaw), cos = Math.cos(this.viewYaw);
    this.body.move((input.x * cos - input.y * sin) * speed, (-input.x * sin - input.y * cos) * speed, dt);

    this.speed = Math.hypot(this.body.velocity.x, this.body.velocity.z);

    const seat = Math.max(CONFIG.stillness.eyeHeight, this.wade + 0.5);
    const target = this.body.position.y + P.eyeHeight + (Math.min(P.eyeHeight, seat) - P.eyeHeight) * still.lowered;
    this.eye += (target - this.eye) * (1 - Math.exp(-dt / P.heightSmoothing));
    if (Math.abs(target - this.eye) > 1.5) this.eye = target;
    this.walked += this.speed * dt;
    this.bob += ((settings.values.headBob && !settings.values.reducedMotion ? Math.min(1, this.speed / 1.5) : 0) - this.bob) * (1 - Math.exp(-dt / 0.25));
    this.apply();
  }

  /** Height of the eyes above the feet, and the way they face. */
  get eyes(): { height: number; yaw: number } {
    return { height: this.eye - this.body.position.y, yaw: this.viewYaw };
  }

  private apply(): void {
    const p = this.body.position;
    const B = CONFIG.player.headBob, step = this.walked * B.perMetre * Math.PI * 2, side = Math.sin(step) * B.side * this.bob;
    this.camera.position.set(p.x + Math.cos(this.viewYaw) * side, this.eye + Math.sin(step * 2) * B.height * this.bob, p.z - Math.sin(this.viewYaw) * side);
    this.camera.rotation.set(this.viewPitch, this.viewYaw, settings.values.reducedMotion ? 0 : this.gliding.lean * CONFIG.glide.bank.deg * RAD);
  }
}
