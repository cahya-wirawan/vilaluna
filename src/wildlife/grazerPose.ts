// Bends the grazer's skeleton: legs that reach for the ground, a neck that reaches for whatever the
// animal is interested in. Works in world space and writes plain matrix rows for the shader.
import { Matrix4, Quaternion, Vector3, type Vector4 } from 'three/webgpu';
import { FEET, JOINT_COUNT, JOINTS, joint, LIPS } from './grazerBody.ts';

/** Rows per animal: three per joint, and one with the state of its face. */
export const ROWS = JOINT_COUNT * 3 + 1;

export interface Foot { x: number; y: number; z: number; yaw: number; /** Toes down (negative) or up while the foot swings. */ tip: number; /** Slope of the ground. */ ahead: number; aside: number; /** While it swings: 0 as it leaves the ground, 1 as it lands. */ air?: number }

/** Everything that shapes a body in one instant. Head and gaze are in the frame of the body: x right, y up, z back. */
export interface Stance {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number;
  /** Shift of the trunk over the legs that carry it. */
  sway: number;
  /** Sideways bend of the spine while turning. */
  bend: number;
  feet: Foot[];
  /** How far ahead of the ankle a foot rolls over its toes, in body units. 0: it tips where it stands. */
  toes: number;
  head: Vector3; gaze: Vector3; tilt: number;
  jaw: number; fans: number; breath: number; tail: number; lids: number; glow: number;
}

const rest = JOINTS.map((p) => new Vector3(...p)), J = {
  hips: joint('hips'), chest: joint('chest'), neck: [0, 1, 2, 3, 4].map((i) => joint(`neck${i}`)), head: joint('head'), jaw: joint('jaw'), fans: [joint('fanL'), joint('fanR')], tail: [0, 1, 2].map((i) => joint(`tail${i}`)),
  legs: ['foreL', 'foreR', 'hindL', 'hindR'].map((n) => [0, 1, 2].map((i) => joint(n + i))),
};
const chain = [...J.neck, J.head], neckLengths = chain.slice(1).map((j, i) => rest[j].distanceTo(rest[chain[i]]));
const NECK = neckLengths.reduce((a, b) => a + b, 0), PIVOT = new Vector3(0, 1.25, 0), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** From the head joint to the lips, in the head's own frame. */
export const LIP_OFFSET = new Vector3(...LIPS).sub(rest[J.head]);
const upperRest = J.legs.map(([a, b]) => rest[b].clone().sub(rest[a])), lowerRest = J.legs.map(([, b, c]) => rest[c].clone().sub(rest[b])), ankleRest = J.legs.map(([, , c], i) => rest[c].clone().sub(new Vector3(...FEET[i])));

const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), q = new Quaternion(), r = new Quaternion(), m = new Matrix4();

/** Looks along `towards` with the crown up. */
export const facing = (towards: Vector3, tilt: number, out: Quaternion): Quaternion => {
  const back = a.copy(towards).negate().normalize(), right = b.crossVectors(Y, back);
  if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
  right.normalize();
  return out.setFromRotationMatrix(m.makeBasis(right, c.crossVectors(back, right), back)).multiply(r.setFromAxisAngle(Z, tilt));
};

export class GrazerPose {
  /** World positions and turns of all joints. */
  readonly at = JOINTS.map(() => new Vector3());
  readonly turn = JOINTS.map(() => new Quaternion());
  /** How far any leg had to be stretched in the last frame, for tests. */
  strain = 0;
  /** How far the trunk of a light animal rides lower so that its legs can reach, and how far it soon should. In metres. */
  private sag = 0;
  private need = 0;
  private readonly size = JOINTS.map(() => new Vector3(1, 1, 1));
  private readonly points = chain.map(() => new Vector3());
  private readonly body = new Quaternion();
  private readonly target = new Vector3();
  private readonly gaze = new Vector3();
  private readonly scale: number;
  /** How much larger the head is than on a grown animal of this size. */
  private readonly skull: number;
  /** From the head joint to the lips, in body units. */
  readonly lip: Vector3;

  constructor(scale: number, skull = 1) {
    this.scale = scale;
    this.skull = skull;
    this.lip = LIP_OFFSET.clone().multiplyScalar(skull);
    for (const j of [J.head, J.jaw, ...J.fans]) this.size[j].setScalar(skull);
  }

  /** The lips in world space. */
  lips(out: Vector3): Vector3 {
    return out.copy(this.lip).multiplyScalar(this.scale).applyQuaternion(this.turn[J.head]).add(this.at[J.head]);
  }

  /** `dt`: seconds since the last time. */
  bend(s: Stance, dt = 1): void {
    const { at, turn, size, scale: k } = this, body = this.body.setFromAxisAngle(Y, s.yaw).multiply(q.setFromAxisAngle(X, s.pitch)).multiply(r.setFromAxisAngle(Z, s.roll));
    // Lower the trunk when a leg would have to stretch.
    let drop = 0;
    const ankles = s.feet.map((f, i) => {
      const n = q.setFromAxisAngle(Y, f.yaw).multiply(r.setFromAxisAngle(X, Math.atan(f.ahead) + f.tip)).multiply(new Quaternion().setFromAxisAngle(Z, Math.atan(f.aside) * 0.7));
      turn[J.legs[i][2]].copy(n);
      const ankle = new Vector3(f.x, f.y, f.z).add(d.copy(ankleRest[i]).multiplyScalar(k).applyQuaternion(n));
      // Toes stay on the ground while the heel comes up, and the heel while the toes do.
      if (s.toes && f.tip) { const p = (f.tip < 0 ? -1 : 0.8) * s.toes * k; ankle.sub(d.set(0, 0, p).applyQuaternion(n)).add(d.set(0, 0, p).applyAxisAngle(X, Math.atan(f.ahead)).applyAxisAngle(Y, f.yaw)); }
      return ankle;
    });
    const place = () => {
      const mid = c.copy(PIVOT).multiplyScalar(k), put = (j: number) => at[j].copy(rest[j]).sub(PIVOT).multiplyScalar(k).applyQuaternion(body);
      put(J.hips).add(mid);
      at[J.hips].x += s.x + Math.cos(s.yaw) * s.sway; at[J.hips].y += s.y - drop; at[J.hips].z += s.z - Math.sin(s.yaw) * s.sway;
      turn[J.hips].copy(body);
      turn[J.chest].copy(body).multiply(q.setFromAxisAngle(Y, s.bend));
      at[J.chest].copy(rest[J.chest]).sub(rest[J.hips]).multiplyScalar(k).applyQuaternion(q.copy(body).multiply(r.setFromAxisAngle(Y, s.bend * 0.5))).add(at[J.hips]);
      J.legs.forEach(([hip], i) => this.hang(hip, i < 2 ? J.chest : J.hips));
    };
    place();
    this.strain = 0;
    if (s.toes) {
      // A light animal sinks before a leg has to reach far, and rises again slowly. A foot in the air is not worth a jolt: it is only drawn in.
      let need = 0;
      const longest = (i: number) => (upperRest[i].length() + lowerRest[i].length()) * k * 0.985;
      J.legs.forEach(([hip], i) => {
        const h = at[hip], g = ankles[i], flat = Math.hypot(h.x - g.x, h.z - g.z), l = longest(i), t = s.feet[i].air ?? 1, near = Math.min(1, Math.max(0, (t - 0.45) / 0.45));
        need = Math.max(need, (h.y - g.y - Math.sqrt(Math.max(l * l * 0.12, l * l - flat * flat))) * near * near * (3 - 2 * near));
      });
      this.need = Math.max(need, this.need * Math.exp(-dt / 0.6));
      this.sag += (Math.min(this.need, 0.5 * k) - this.sag) * (1 - Math.exp(-dt / 0.045));
      drop = this.sag;
      place();
      J.legs.forEach(([hip], i) => {
        const t = s.feet[i].air, g = ankles[i], far = g.distanceTo(at[hip]), l = longest(i);
        if (t !== undefined && far > l) g.lerp(d.copy(g).sub(at[hip]).multiplyScalar(l / far).add(at[hip]), 1 - Math.max(0, t - 0.8) / 0.2);
      });
    } else for (let pass = 0; pass < 5 && drop < 0.5 * k; pass++) {
      let over = 0;
      J.legs.forEach(([hip], i) => { over = Math.max(over, at[hip].distanceTo(ankles[i]) - (upperRest[i].length() + lowerRest[i].length()) * k * 0.985); });
      if (over <= 0) break;
      drop = Math.min(0.5 * k, drop + over * 1.1);
      place();
    }

    J.legs.forEach(([hip, knee, ankle], i) => {
      const l1 = upperRest[i].length() * k, l2 = lowerRest[i].length() * k, reach = a.copy(ankles[i]).sub(at[hip]), far = reach.length(), l = Math.min(far, (l1 + l2) * 0.998), parent = turn[i < 2 ? J.chest : J.hips];
      this.strain = Math.max(this.strain, far - (l1 + l2));
      reach.normalize();
      // Elbows bend back, knees bend forward and a little outward.
      const pole = b.set((i % 2 ? 1 : -1) * 0.12, 0, i < 2 ? 1 : -1).applyQuaternion(parent);
      pole.addScaledVector(reach, -pole.dot(reach)).normalize();
      const angle = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l * l - l2 * l2) / (2 * l1 * l))));
      at[knee].copy(at[hip]).addScaledVector(reach, Math.cos(angle) * l1).addScaledVector(pole, Math.sin(angle) * l1);
      at[ankle].copy(ankles[i]);
      this.aim(hip, parent, upperRest[i], at[knee]);
      this.aim(knee, turn[hip], lowerRest[i], at[ankle], parent);
    });

    // Head first, then the neck finds its way to it.
    this.gaze.copy(s.gaze).applyAxisAngle(Y, s.yaw);
    facing(this.gaze, s.tilt, turn[J.head]);
    this.hang(J.neck[0], J.chest);
    const base = at[J.neck[0]], full = NECK * k, target = this.target.copy(s.head).multiplyScalar(k).applyAxisAngle(Y, s.yaw);
    target.x += s.x; target.y += s.y; target.z += s.z;
    const away = d.copy(target).sub(base), length = away.length();
    if (length > full * 0.965) target.copy(base).addScaledVector(away, (full * 0.965) / length);
    else if (length < full * 0.5) target.copy(base).addScaledVector(away, (full * 0.5) / Math.max(1e-3, length));
    const P = this.points, out = a.set(0, 0.32, -0.95).applyQuaternion(turn[J.chest]), back = b.set(0, 0.05, 1).applyQuaternion(turn[J.head]), span = target.distanceTo(base);
    const p1 = c.copy(base).addScaledVector(out, span * 0.42), p2 = d.copy(target).addScaledVector(back, span * 0.36);
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, u = 1 - t;
      P[i].copy(base).multiplyScalar(u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(target, t * t * t);
    }
    for (let n = 0; n < 16; n++) {
      if (n && P[5].distanceToSquared(target) < 1e-6) break;
      P[5].copy(target);
      for (let i = 4; i >= 0; i--) P[i].sub(P[i + 1]).setLength(neckLengths[i] * k).add(P[i + 1]);
      P[0].copy(base);
      for (let i = 1; i <= 5; i++) P[i].sub(P[i - 1]).setLength(neckLengths[i - 1] * k).add(P[i - 1]);
    }
    chain.forEach((j, i) => at[j].copy(P[i]));
    for (let i = 0; i < 5; i++) {
      const from = new Quaternion().slerpQuaternions(turn[J.chest], turn[J.head], (i + 0.5) / 6.5);
      this.aim(chain[i], from, d.copy(rest[chain[i + 1]]).sub(rest[chain[i]]), P[i + 1]);
    }

    this.hang(J.jaw, J.head, this.skull);
    turn[J.jaw].copy(turn[J.head]).multiply(q.setFromAxisAngle(X, -s.jaw));
    J.fans.forEach((f, i) => {
      const side = i ? 1 : -1, open = s.fans;
      this.hang(f, J.head, this.skull);
      turn[f].copy(turn[J.head]).multiply(q.setFromAxisAngle(Y, side * (0.36 + open * 0.75))).multiply(q.setFromAxisAngle(X, 0.34 - open * 0.75)).multiply(q.setFromAxisAngle(Z, side * (0.5 - open * 0.25)));
      size[f].set(1, 0.3 + 0.7 * open, 0.86 + 0.14 * open).multiplyScalar(this.skull);
    });
    let above = J.hips;
    J.tail.forEach((t, i) => {
      this.hang(t, above);
      turn[t].copy(turn[above]).multiply(q.setFromAxisAngle(Y, s.tail * (0.5 + i * 0.35))).multiply(q.setFromAxisAngle(X, 0.05 * i));
      above = t;
    });
    size[J.chest].set(1 + s.breath * 0.022, 1 + s.breath * 0.014, 1);
    size[J.hips].set(1 + s.breath * 0.016, 1 + s.breath * 0.01, 1);
  }

  /** Puts a joint where its parent carries it. */
  private hang(j: number, parent: number, larger = 1): void {
    this.at[j].copy(rest[j]).sub(rest[parent]).multiplyScalar(this.scale * larger).applyQuaternion(this.turn[parent]).add(this.at[parent]);
  }

  /** Turns a bone from its resting direction to point at `to`, without twisting it. */
  private aim(j: number, from: Quaternion, along: Vector3, to: Vector3, twist = from): void {
    const now = new Vector3().copy(along).applyQuaternion(twist).normalize(), want = new Vector3().copy(to).sub(this.at[j]).normalize();
    this.turn[j].setFromUnitVectors(now, want).multiply(twist);
  }

  /** Writes three rows per joint, then the face: glow, lids, own shade, size. */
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
