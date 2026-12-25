// Room for a head. Bodies keep to free ground, but a long neck reaches far beyond them: this keeps head
// and neck out of terrace walls, trunks and boulders. It turns, lifts or draws in the head, as little as will do.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import type { Land } from '../world/land.ts';
import { JOINTS, joint } from './grazerBody.ts';
import { facing, NECK } from './grazerPose.ts';
import type { Obstacle, Paths } from './paths.ts';
import { wrapAngle, type Walker } from './walker.ts';

const R = CONFIG.wildlife.grazers.headroom, Y = new Vector3(0, 1, 0), BASE = new Vector3(...JOINTS[joint('neck0')]), AHEAD = new Vector3(0, -0.16, -1);

/** What to do with the head: turn it to the left about the root of the neck, lift it, draw it in, and turn the eyes along with it. */
interface Way { turn: number; lift: number; long: number; eyes: boolean; cost: number }
const AS_WANTED: Way = { turn: 0, lift: 0, long: 1, eyes: false, cost: 0 };
const WAYS: Way[] = [];
for (const lift of R.lifts) for (const long of R.lengths) for (let n = 0; n <= R.turns; n++) for (const side of n ? [1, -1] : [1]) for (const eyes of n ? [false, true] : [false]) {
  const turn = (side * n * R.widest) / R.turns;
  WAYS.push({ turn, lift, long, eyes, cost: Math.abs(turn) * R.cost.turn + lift * R.cost.lift + (1 - long) * R.cost.shorten + (eyes ? R.cost.eyes : 0) });
}
WAYS.sort((a, b) => a.cost - b.cost);

export class Headroom {
  /** Where head and eyes can go, in body units like the wishes. */
  readonly head = new Vector3();
  readonly gaze = new Vector3();
  private way = AS_WANTED;
  private next = 0;
  private free = 0;
  private tight = false;
  /** The head, where it is now, will soon run into something. */
  bumps = false;
  /** Where there is room when there is none in front: 1 to the left, -1 to the right, 0 when the front is free. */
  side = 0;
  /** How deep the head is in the ground, or how far above it, in metres. */
  private above = Infinity;
  private rise = 0;
  private around: Obstacle[] = [];
  private readonly here = { x: Infinity, z: Infinity, until: 0 };
  private readonly at = new Vector3();
  private readonly lips = new Vector3();
  private readonly eyes = new Vector3();
  private readonly p = new Vector3();
  private readonly front = new Vector3();
  private readonly q = new Quaternion();
  private readonly land: Land;
  private readonly paths: Paths;
  private readonly size: number;
  private readonly lip: Vector3;

  /** `lip`: from the head joint to the lips, in body units. */
  constructor(land: Land, paths: Paths, size: number, lip: Vector3) {
    this.land = land; this.paths = paths; this.size = size; this.lip = lip;
  }

  /** Finds the place nearest to the one it wants where the head has room, now and a little further on its way.
   * `y`: height of the body, `now`: where the head is, and `sees`: where it looks. True while the head is too close to something. */
  seek(dt: number, body: Walker, y: number, head: Vector3, gaze: Vector3, now: Vector3, sees: Vector3): boolean {
    this.next -= dt;
    this.free += dt;
    if (this.next < 0) {
      this.next = R.every;
      this.look(body, dt);
      if (this.way !== AS_WANTED || this.margin(AS_WANTED, body, y, head, gaze) < 0) this.choose(body, y, head, gaze, now, sees);
      else this.side = 0;
      this.bend(AS_WANTED, now, sees);
      this.tight = this.gap(body.x, y, body.z, body.yaw, 0.03) < 0;
      this.rise = Math.max(0, 0.03 - this.above);
      this.bumps = this.margin(AS_WANTED, body, y, now, sees) < -0.03;
    }
    this.bend(this.way, head, gaze);
    this.gaze.copy(this.eyes);
    // From one side to the other the head goes round the front, not straight through the shoulders.
    const to = this.at.sub(BASE), was = this.p.copy(now).sub(BASE), over = wrapAngle(Math.atan2(-to.x, -to.z) - Math.atan2(-was.x, -was.z));
    if (Math.abs(over) > R.swing) to.applyAxisAngle(Y, Math.sign(over) * R.swing - over);
    this.head.copy(to).add(BASE);
    // Up first, where the ground is in the way. In front of a high wall it draws back instead.
    if (this.rise > R.climbs * this.size) this.head.sub(BASE).setLength(NECK * 0.55).add(BASE);
    else if (this.rise) this.head.y = Math.max(this.head.y, now.y + this.rise / this.size + 0.15);
    return this.tight;
  }

  /** Whether head and neck fit as they are wanted, while the body stands like this. */
  fits(body: { x: number; z: number; yaw: number }, y: number, head: Vector3, gaze: Vector3): boolean {
    this.look(body, 0);
    this.bend(AS_WANTED, head, gaze);
    return this.gap(body.x, y, body.z, body.yaw, 0) >= 0;
  }

  private choose(body: Walker, y: number, head: Vector3, gaze: Vector3, now: Vector3, sees: Vector3): void {
    // With a wall in front, the head stays on the side where it is: it can't get past.
    const is = Math.atan2(BASE.x - now.x, BASE.z - now.z), wants = Math.atan2(BASE.x - head.x, BASE.z - head.z);
    this.bend(AS_WANTED, this.front.set(0, 1.95, BASE.z - NECK * 0.62), AHEAD);
    const shut = Math.abs(is) > 0.25 && this.gap(body.x, y, body.z, body.yaw, 0) < 0;
    let best = AS_WANTED, least = Infinity, widest = -Infinity;
    for (const w of WAYS) {
      // It likes to stay with what it does already.
      let cost = w.cost + (Math.abs(w.turn - this.way.turn) + Math.abs(w.lift - this.way.lift) * 0.5) * R.cost.change + (shut && (wants + w.turn) * is < 0 ? R.cost.across : 0);
      if (cost >= least) continue;
      const gap = this.margin(w, body, y, head, gaze);
      if (gap >= 0) {
        // Is there room on the way to it, too?
        this.bend(w, head, gaze);
        this.at.lerp(now, 0.5); this.eyes.lerp(sees, 0.5);
        if (this.gap(body.x, y, body.z, body.yaw, 0.03) < 0) cost += R.cost.through;
        if (cost < least) { best = w; least = cost; }
      }
      else if (least === Infinity && gap > widest) { best = w; widest = gap; }
    }
    // Back to what it wanted only after there has been room for a while.
    if (best !== AS_WANTED) this.free = 0;
    if (best !== AS_WANTED || this.free > R.patience) this.way = best;
    this.side = shut ? Math.sign(is) : 0;
  }

  /** The least room around head and neck, now and soon. Below 0 something is in the way. */
  private margin(w: Way, body: Walker, y: number, head: Vector3, gaze: Vector3): number {
    this.bend(w, head, gaze);
    let least = this.gap(body.x, y, body.z, body.yaw, 0);
    if (body.speed < 0.05 && Math.abs(body.turning) < 0.03) return least;
    const above = y - this.land.height(body.x, body.z);
    let { x, z, yaw } = body, t = 0;
    for (const soon of R.ahead) {
      yaw += body.turning * (soon - t);
      x -= Math.sin(yaw) * body.speed * (soon - t);
      z -= Math.cos(yaw) * body.speed * (soon - t);
      t = soon;
      least = Math.min(least, this.gap(x, this.land.height(x, z) + above, z, yaw, 0.08));
    }
    return least;
  }

  /** Works out where head and eyes would be. */
  private bend(w: Way, head: Vector3, gaze: Vector3): void {
    const at = this.at.copy(head).sub(BASE);
    if (w !== AS_WANTED) { at.applyAxisAngle(Y, w.turn).multiplyScalar(w.long); at.y += w.lift; }
    // A neck is only so long, and folds only so far.
    at.setLength(Math.min(NECK * 0.96, Math.max(NECK * 0.5, at.length()))).add(BASE);
    if (w === AS_WANTED) at.copy(head);
    this.eyes.copy(gaze);
    if (w.eyes) this.eyes.applyAxisAngle(Y, w.turn);
  }

  /** Room around lips, head and neck for a body that stands there. `slack` metres in the ground don't count. */
  private gap(x: number, y: number, z: number, yaw: number, slack: number): number {
    const k = this.size, c = Math.cos(yaw), s = Math.sin(yaw), { at, p } = this, lips = this.lips.copy(this.lip).applyQuaternion(facing(p.copy(this.eyes), 0, this.q)).add(at);
    let least = Infinity;
    this.above = Infinity;
    // Lips may touch the ground. Everything else keeps away from it.
    for (const [from, to, share, room] of [[at, lips, 1, 0], [at, lips, 0.5, 0.06], [at, lips, 0, 0.1], [BASE, at, 0.72, 0.1], [BASE, at, 0.42, 0.06]] as const) {
      p.lerpVectors(from, to, share);
      const px = x + (p.x * c + p.z * s) * k, pz = z + (p.z * c - p.x * s) * k, py = y + p.y * k;
      this.above = Math.min(this.above, py - this.land.height(px, pz) - room * k);
      least = Math.min(least, this.above + slack);
      for (const o of this.around) if (py < (o.top ?? Infinity) + room * k) least = Math.min(least, Math.hypot(px - o.x, pz - o.z) - o.r - 0.12 * k);
    }
    return least;
  }

  /** Remembers what stands close by. */
  private look(body: { x: number; z: number }, dt: number): void {
    const { here } = this;
    here.until -= dt ? R.every : 0;
    if (here.until > 0 && Math.hypot(body.x - here.x, body.z - here.z) < 0.6) return;
    Object.assign(here, { x: body.x, z: body.z, until: 1 });
    this.around = this.paths.around(body, (NECK + 1.9) * this.size + 1);
  }
}
