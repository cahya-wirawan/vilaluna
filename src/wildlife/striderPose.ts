// Bends the skeleton of a reedstrider. Works in world space and writes plain matrix rows for the shader.
import { Matrix4, Quaternion, Vector3, type Vector4 } from 'three/webgpu';
import { facing, type Foot } from './grazerPose.ts';
import { clamp } from './sculpt.ts';
import { BILL, joint, JOINTS, JOINT_COUNT, LEGS, NECK, NECK_LENGTH } from './striderBody.ts';

/** Everything that shapes the body in one instant. Head and gaze are in the frame of the body: x right, y up, z back, at size 1. */
export interface Stance {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; sway: number; bend: number;
  /** 0 standing tall, 1 bowed down to the ground. */
  bow: number;
  feet: Foot[];
  head: Vector3; gaze: Vector3; tilt: number;
  crest: number; throat: number; tail: number; breath: number; lids: number; glow: number;
}

const rest = JOINTS.map((p) => new Vector3(...p)), HIPS = joint('hips'), CHEST = joint('chest'), HEAD = joint('head'), THROAT = joint('throat'), CREST = joint('crest'), TAIL = [joint('tail0'), joint('tail1')];
const chain = [...Array.from({ length: NECK }, (_, i) => joint(`neck${i}`)), HEAD], legs = ['foreL', 'foreR', 'hindL', 'hindR'].map((n) => [0, 1, 2, 3].map((i) => joint(n + i)));
const PIVOT = new Vector3(0, 1.88, 0), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const BILL_TIP = new Vector3(...BILL);
const bones = legs.map((l) => l.slice(0, 3).map((j, i) => rest[l[i + 1]].clone().sub(rest[j])));
const FINE = 20, curve = Array.from({ length: FINE + 1 }, () => new Vector3()), ways = new Float32Array(FINE + 1), p1 = new Vector3(), p2 = new Vector3();
const a = new Vector3(), b = new Vector3(), d = new Vector3(), q = new Quaternion(), r = new Quaternion(), from = new Quaternion(), m = new Matrix4(), now = new Vector3(), want = new Vector3();

export class StriderPose {
  readonly at = JOINTS.map(() => new Vector3());
  readonly turn = JOINTS.map(() => new Quaternion());
  /** How far any leg had to be stretched in the last frame, for tests. */
  strain = 0;
  private readonly size = JOINTS.map(() => new Vector3(1, 1, 1));
  private readonly points = chain.map(() => new Vector3());
  private readonly ankles = legs.map(() => new Vector3());
  private readonly body = new Quaternion();
  private readonly target = new Vector3();
  private readonly gaze = new Vector3();
  private readonly scale: number;

  constructor(scale: number) { this.scale = scale; }

  get head(): Vector3 { return this.at[HEAD]; }
  bill(out: Vector3): Vector3 { return out.copy(BILL_TIP).multiplyScalar(this.scale).applyQuaternion(this.turn[HEAD]).add(this.at[HEAD]); }

  bend(s: Stance): void {
    const { at, turn, size, scale: k, ankles } = this, body = this.body.setFromAxisAngle(Y, s.yaw).multiply(q.setFromAxisAngle(X, s.pitch - s.bow * 0.42)).multiply(r.setFromAxisAngle(Z, s.roll));
    const co = Math.cos(s.yaw), si = Math.sin(s.yaw);
    let drop = s.bow * 0.2 * k;
    const place = () => {
      for (const j of [HIPS, CHEST]) {
        at[j].copy(rest[j]).sub(PIVOT).multiplyScalar(k).applyQuaternion(body);
        at[j].x += s.x + co * s.sway; at[j].y += s.y + PIVOT.y * k - drop; at[j].z += s.z - si * s.sway;
      }
      turn[HIPS].copy(body);
      turn[CHEST].copy(body).multiply(q.setFromAxisAngle(Y, s.bend));
      legs.forEach(([hip], i) => this.hang(hip, i < 2 ? CHEST : HIPS));
    };
    place();
    // The long bone of each foot leans with the leg, and folds back while the foot swings.
    const lean = () => {
      let over = 0;
      LEGS.forEach((l, i) => {
        const f = s.feet[i], hip = at[legs[i][0]], back = (f.x - hip.x) * -si + (f.z - hip.z) * -co, angle = l.lean + 0.75 * Math.atan2(back, hip.y - f.y) + f.tip * (i < 2 ? 0.75 : 0.5) + s.bow * (i < 2 ? 0.12 : 0.05);
        const turned = turn[legs[i][2]].setFromAxisAngle(Y, f.yaw).multiply(q.setFromAxisAngle(X, angle - l.lean));
        ankles[i].copy(bones[i][2]).multiplyScalar(-k).applyQuaternion(turned);
        ankles[i].x += f.x; ankles[i].y += f.y; ankles[i].z += f.z;
        over = Math.max(over, hip.distanceTo(ankles[i]) - (l.thigh + l.shin) * k * 0.992);
      });
      return over;
    };
    // Lower the trunk when a leg would have to stretch.
    let over = lean();
    for (let pass = 0; pass < 6 && over > 0 && drop < 0.8 * k; pass++) { drop += over * 1.12 + 0.002; place(); over = lean(); }
    this.strain = Math.max(0, over - (LEGS[0].thigh + LEGS[0].shin) * k * 0.008);

    LEGS.forEach((l, i) => {
      const [hip, knee, ankle, toes] = legs[i], l1 = l.thigh * k, l2 = l.shin * k, parent = turn[i < 2 ? CHEST : HIPS], reach = a.copy(ankles[i]).sub(at[hip]), far = Math.min(reach.length(), (l1 + l2) * 0.999), f = s.feet[i];
      reach.normalize();
      const pole = b.set(l.side * 0.1, 0, l.bend).applyQuaternion(parent);
      pole.addScaledVector(reach, -pole.dot(reach)).normalize();
      const angle = Math.acos(clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1));
      at[knee].copy(at[hip]).addScaledVector(reach, Math.cos(angle) * l1).addScaledVector(pole, Math.sin(angle) * l1);
      at[ankle].copy(ankles[i]);
      at[toes].set(f.x, f.y, f.z);
      this.aim(hip, parent, bones[i][0], at[knee]);
      this.aim(knee, turn[hip], bones[i][1], at[ankle], parent);
      turn[toes].setFromAxisAngle(Y, f.yaw).multiply(q.setFromAxisAngle(X, Math.atan(f.ahead) * (1 - f.tip) - f.tip * 1.05)).multiply(r.setFromAxisAngle(Z, Math.atan(f.aside) * (1 - f.tip)));
      size[toes].set(1 - 0.55 * f.tip, 1, 1);
    });

    // Head first, then the neck finds its way to it in one soft S.
    this.gaze.copy(s.gaze).applyAxisAngle(Y, s.yaw);
    facing(this.gaze, s.tilt, turn[HEAD]);
    this.hang(chain[0], CHEST);
    const P = this.points, base = at[chain[0]], full = NECK_LENGTH * k, target = this.target.copy(s.head).multiplyScalar(k).applyAxisAngle(Y, s.yaw);
    target.x += s.x + co * s.sway; target.y += s.y; target.z += s.z - si * s.sway;
    const away = d.copy(target).sub(base), length = away.length();
    if (length > full * 0.985) target.copy(base).addScaledVector(away, (full * 0.985) / length);
    else if (length < full * 0.66) target.copy(base).addScaledVector(away, (full * (0.6 + 0.06 * (length / (full * 0.66)) ** 8)) / Math.max(1e-3, length)); // folding it any tighter would look broken
    const out = a.set(0, 0.5, -0.86).applyQuaternion(turn[CHEST]), back = b.set(0, -0.74, 0.67).applyQuaternion(turn[HEAD]);
    // A curve that leaves the chest and meets the head in the right directions. The wider its swing the longer it is, so look for the swing that uses up the whole neck.
    const along = (swing: number): number => {
      p1.copy(base).addScaledVector(out, swing); p2.copy(target).addScaledVector(back, swing * 0.85);
      let sum = 0;
      for (let i = 0; i <= FINE; i++) {
        const t = i / FINE, u = 1 - t, p = curve[i].copy(base).multiplyScalar(u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(target, t * t * t);
        ways[i] = i ? (sum += p.distanceTo(curve[i - 1])) : 0;
      }
      return sum;
    };
    let low = 0, high = full * 1.6;
    for (let n = 0; n < 9; n++) { const mid = (low + high) / 2; if (along(mid) < full) low = mid; else high = mid; }
    const whole = along(low);
    for (let i = 0, k = 1; i <= NECK; i++) {
      const want = (whole * i) / NECK;
      while (k < FINE && ways[k] < want) k++;
      P[i].lerpVectors(curve[k - 1], curve[k], clamp((want - ways[k - 1]) / Math.max(1e-5, ways[k] - ways[k - 1])));
    }
    chain.forEach((j, i) => at[j].copy(P[i]));
    for (let i = 0; i < NECK; i++) this.aim(chain[i], from.slerpQuaternions(turn[CHEST], turn[HEAD], (i + 0.5) / (NECK + 1)), d.copy(rest[chain[i + 1]]).sub(rest[chain[i]]), P[i + 1]);

    this.hang(THROAT, HEAD);
    turn[THROAT].copy(turn[HEAD]);
    size[THROAT].setScalar(0.8 + s.throat * 0.75);
    this.hang(CREST, HEAD);
    turn[CREST].copy(turn[HEAD]).multiply(q.setFromAxisAngle(X, 0.5 * s.crest - 0.42));
    size[CREST].set(0.3 + 0.7 * s.crest, 0.42 + 0.58 * s.crest, 0.92 + 0.08 * s.crest);
    TAIL.forEach((t, i) => {
      this.hang(t, i ? TAIL[0] : HIPS);
      turn[t].copy(turn[i ? TAIL[0] : HIPS]).multiply(q.setFromAxisAngle(Y, s.tail * (0.5 + i * 0.5))).multiply(q.setFromAxisAngle(X, (i ? 0.1 : 0.06) + s.bow * 0.2));
    });
    size[CHEST].set(1 + s.breath * 0.016, 1 + s.breath * 0.01, 1);
    size[HIPS].set(1 + s.breath * 0.01, 1 + s.breath * 0.007, 1);
  }

  /** Puts a joint where its parent carries it. */
  private hang(j: number, parent: number): void {
    this.at[j].copy(rest[j]).sub(rest[parent]).multiplyScalar(this.scale).applyQuaternion(this.turn[parent]).add(this.at[parent]);
  }

  /** Turns a bone from its resting direction to point at `to`, without twisting it. */
  private aim(j: number, start: Quaternion, along: Vector3, to: Vector3, twist = start): void {
    now.copy(along).applyQuaternion(twist).normalize();
    want.copy(to).sub(this.at[j]).normalize();
    const t = this.turn[j].copy(twist);
    t.premultiply(q.setFromUnitVectors(now, want));
  }

  write(rows: Vector4[], offset: number, s: Stance, shade: number): void {
    const k = this.scale;
    for (let j = 0; j < JOINT_COUNT; j++) {
      const e = m.makeRotationFromQuaternion(this.turn[j]).elements, { x, y, z } = this.size[j], p = this.at[j], o = rest[j], n = offset + j * 3;
      for (let row = 0; row < 3; row++) {
        const ex = e[row] * x * k, ey = e[4 + row] * y * k, ez = e[8 + row] * z * k;
        rows[n + row].set(ex, ey, ez, p.getComponent(row) - ex * o.x - ey * o.y - ez * o.z);
      }
    }
    rows[offset + JOINT_COUNT * 3].set(s.glow, s.lids, shade, k);
  }
}
