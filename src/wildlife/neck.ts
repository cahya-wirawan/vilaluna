// The neck of a grazer. It is one soft arch from the shoulders to the head: always as long as it is, with
// every joint taking its share of the bend and of the twist. And it knows how far a head can go.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { JOINTS, joint } from './grazerBody.ts';

const N = CONFIG.wildlife.grazers.neck, rest = ['neck0', 'neck1', 'neck2', 'neck3', 'neck4', 'head'].map((n) => new Vector3(...JOINTS[joint(n)])), COUNT = rest.length - 1;
const bones = rest.slice(1).map((p, i) => p.clone().sub(rest[i])), lengths = bones.map((b) => b.length()), along = bones.map((b) => b.clone().normalize());
/** Length of the neck, and its root between the shoulders. In body units, like everything about the head. */
export const NECK = lengths.reduce((a, b) => a + b, 0);
export const ROOT = rest[0];
const shares = lengths.map((l) => l / NECK), middle = shares.map((s, i) => shares.slice(0, i).reduce((a, b) => a + b, 0) + s / 2);
/** Which way the shoulders send the neck off, and which way it goes on into the skull. */
const OUT = new Vector3(0, 0.32, -0.95).normalize(), NAPE = new Vector3(0, 0.6, -0.8), UP = new Vector3(0, 1, 0);

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const yawOf = (v: Vector3) => Math.atan2(-v.x, -v.z), pitchOf = (v: Vector3) => Math.atan2(v.y, Math.hypot(v.x, v.z));
const point = (yaw: number, pitch: number, far: number, out: Vector3) => out.set(-Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, -Math.cos(yaw) * Math.cos(pitch) * far);
const near = (angle: number, to: number) => to + Math.atan2(Math.sin(angle - to), Math.cos(angle - to));

/** Moves a head to the nearest place where the neck is neither folded nor torn off, and turns its eyes no further than the skull can turn on it. Both in the frame of the body. */
export const within = (head: Vector3, gaze: Vector3): void => {
  head.sub(ROOT);
  const yaw = clamp(yawOf(head), -N.aside, N.aside), pitch = clamp(pitchOf(head), N.pitch[0], N.pitch[1]);
  point(yaw, pitch, clamp(head.length(), NECK * N.span[0], NECK * N.span[1]), head).add(ROOT);
  point(clamp(near(yawOf(gaze), yaw), yaw - N.look, yaw + N.look), clamp(pitchOf(gaze), pitch - N.nod[0], pitch + N.nod[1]), 1, gaze);
};

/** Follows a goal on a sphere: by angles and distance, never straight through the middle. Starts and stops softly. */
export class Swing {
  readonly value = new Vector3();
  private readonly at = [0, 0, 1];
  private readonly pace = [0, 0, 0];
  private readonly middle: Vector3;
  private readonly to = new Vector3();

  constructor(value: Vector3, middle = new Vector3()) {
    this.middle = middle;
    this.value.copy(value);
    this.to.copy(value).sub(middle);
    this.at = [yawOf(this.to), pitchOf(this.to), this.to.length()];
  }

  follow(goal: Vector3, seconds: number, dt: number): void {
    const { at, pace, to } = this, w = 2 / seconds, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    to.copy(goal).sub(this.middle);
    [yawOf(to), pitchOf(to), to.length()].forEach((want, i) => {
      const off = at[i] - want, t = (pace[i] + w * off) * dt;
      pace[i] = (pace[i] - w * t) * e;
      at[i] = want + (off + t) * e;
    });
    point(at[0], at[1], at[2], this.value).add(this.middle);
  }
}

const ahead = new Vector3(), over = new Vector3(), out = new Vector3(), now = new Vector3(), want = new Vector3(), q = new Quaternion(), f = new Quaternion(), bows = new Float64Array(COUNT);

const lean = (v: Vector3) => clamp(Math.atan2(v.dot(over), v.dot(ahead)), -1.3, 1.3);

/**
 * Lays the neck from `at[0]` to `at[COUNT]`, in world space.
 * `chest` and `head` are the turns of what it connects, `turn` receives those of the joints in between, `k` is the size of the animal.
 */
export const layNeck = (at: readonly Vector3[], turn: readonly Quaternion[], chest: Quaternion, head: Quaternion, k: number): void => {
  const base = at[0], end = at[COUNT];
  ahead.copy(end).sub(base);
  // Nearly stretched out, it gives way softly. Otherwise every bob of the shoulders would whip through it.
  const far = Math.max(N.span[0] * 0.94, ahead.length() / (NECK * k)), soft = N.span[1] - 0.03, span = far < soft ? far : soft + 0.04 * (1 - Math.exp((soft - far) / 0.04));
  ahead.normalize();
  // The arch rises above the straight line to the head. Where the head is at the side, it swings out to the front.
  out.copy(OUT).applyQuaternion(chest);
  // (`over` must never point the same way as the neck, or the arch would flip. A head never gets as high as this.)
  const front = Math.max(0, (ahead.x * out.x + ahead.z * out.z) / Math.max(0.2, Math.hypot(ahead.x, ahead.z) * Math.hypot(out.x, out.z)));
  over.copy(out).addScaledVector(UP, 0.25 + 5 * front * front);
  over.addScaledVector(ahead, -over.dot(ahead)).normalize();
  // How the bend is spread. Evenly it would be an arc. It leans to one end or becomes a slight S, so that it leaves the shoulders and meets the skull the way they point.
  const arc = Math.sqrt(6 * (1 - span)), leaves = lean(out), meets = lean(now.copy(NAPE).applyQuaternion(head));
  const s = clamp((arc * N.ease * (0.8 * arc - leaves - 0.6 * (0.8 * arc + meets))) / (1.05 * arc * arc + 0.12), -N.uneven, N.uneven);
  // The more it bends the shorter it gets. Find the bend that just reaches the head.
  let low = 0, high = 2.4, x = 0, y = 0;
  const bow = (much: number) => {
    x = y = 0;
    for (let i = 0; i < COUNT; i++) { const a = (bows[i] = much * (1 - 2 * middle[i] - s * Math.cos(2 * Math.PI * middle[i]))); x += Math.cos(a) * shares[i]; y += Math.sin(a) * shares[i]; }
    return Math.hypot(x, y);
  };
  for (let n = 0; n < 14; n++) { const mid = (low + high) / 2; if (bow(mid) > span) low = mid; else high = mid; }
  bow(low);
  const level = Math.atan2(y, x);
  f.copy(chest);
  for (let i = 0; i < COUNT; i++) {
    const a = bows[i] - level;
    want.copy(ahead).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
    // Each joint goes on from the one before, without any twist of its own.
    now.copy(along[i]).applyQuaternion(f);
    f.premultiply(q.setFromUnitVectors(now, want));
    turn[i].copy(f);
    at[i + 1].copy(at[i]).addScaledVector(want, lengths[i] * k);
  }
  // What is left between the last joint and the skull is a twist. All of them share it.
  q.copy(head).multiply(f.invert());
  let twist = 2 * Math.atan2(q.x * want.x + q.y * want.y + q.z * want.z, q.w);
  if (twist > Math.PI) twist -= 2 * Math.PI; else if (twist < -Math.PI) twist += 2 * Math.PI;
  for (let i = 0; i < COUNT; i++) turn[i].premultiply(q.setFromAxisAngle(want.copy(at[i + 1]).sub(at[i]).normalize(), (twist * (i + 1)) / (COUNT + 1)));
};
