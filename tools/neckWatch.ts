// Watches the neck of a grazer for the tests: how far it bends and twists at any joint, and how fast any part of it turns.
import { Quaternion, Vector3 } from 'three/webgpu';
import { joint } from '../src/wildlife/grazerBody.ts';
import type { GrazerPose } from '../src/wildlife/grazerPose.ts';

const CHAIN = ['neck0', 'neck1', 'neck2', 'neck3', 'neck4', 'head'].map(joint), DEGREES = 180 / Math.PI;

export class NeckWatch {
  /** Degrees, degrees, and degrees per second. */
  readonly worst = { bend: 0, twist: 0, speed: 0 };
  private readonly was = CHAIN.slice(1).map(() => new Vector3());
  private readonly now = CHAIN.slice(1).map(() => new Vector3());
  private readonly q = new Quaternion();
  private yaw: number | null = null;

  /** `yaw`: heading of the body. Its own turning doesn't count. `placed`: it has just been put somewhere else. */
  look(pose: GrazerPose, yaw: number, dt: number, placed = false): void {
    const { was, now, worst } = this;
    now.forEach((v, i) => v.copy(pose.at[CHAIN[i + 1]]).sub(pose.at[CHAIN[i]]).normalize());
    for (let i = 1; i < now.length; i++) {
      worst.bend = Math.max(worst.bend, now[i].angleTo(now[i - 1]) * DEGREES);
      const turn = this.q.copy(pose.turn[CHAIN[i - 1]]).invert().multiply(pose.turn[CHAIN[i]]), twist = Math.abs(Math.atan2(turn.z, turn.w)) * 2 * DEGREES;
      worst.twist = Math.max(worst.twist, Math.min(twist, 360 - twist));
    }
    if (this.yaw !== null && !placed) now.forEach((v, i) => { worst.speed = Math.max(worst.speed, (v.angleTo(was[i].applyAxisAngle(UP, yaw - this.yaw!)) * DEGREES) / dt); });
    this.yaw = yaw;
    now.forEach((v, i) => was[i].copy(v));
  }

  get fine(): boolean { return this.worst.bend < 60 && this.worst.twist < 25 && this.worst.speed < 300; }
  get text(): string { const { bend, twist, speed } = this.worst; return `no joint bends more than ${bend.toFixed(0)} or twists more than ${twist.toFixed(0)} degrees, no part turns faster than ${speed.toFixed(0)} degrees a second`; }
}
const UP = new Vector3(0, 1, 0);
