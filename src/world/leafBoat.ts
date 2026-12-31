// The wandering leaf: one of the great leaves of the Lowfen has come loose. It comes when somebody hums at the shore, carries them
// over the lake to where they look, and finds its own way while they are still. No browser code, so tools/test-boat.ts can run it.
import { CONFIG } from '../config.ts';
import { clamp, smooth } from '../wildlife/sculpt.ts';
import type { Course, Lake } from './lake.ts';

const B = CONFIG.boat, WATER = CONFIG.world.fen.water, RAD = Math.PI / 180;
type Spot = { x: number; z: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), towards = (from: Spot, to: Spot) => Math.atan2(from.x - to.x, from.z - to.z);

/** rests: it floats and waits. comes: somebody has called it. carries: somebody sits on it. */
export type Sailing = 'rests' | 'comes' | 'carries';
/** What the one who sits on it wants: ahead or back (-1..1), where they look, whether they are still, and how fast things go in their settings. */
export interface Helm { y: number; yaw: number; still: boolean; speed: number }

export class LeafBoat {
  state: Sailing = 'rests';
  x = B.home.x;
  z = B.home.z;
  /** Which way its tip points, in radians. 0 is towards -Z, like the view of the player. */
  yaw = B.home.yawDeg * RAD;
  /** Metres per second ahead, and radians per second. */
  pace = 0;
  spin = 0;
  /** How far it lies above or below its place, and how much it tips forwards, in metres and radians. */
  lift = 0;
  tip = 0;
  /** Nobody has ever stood on it. */
  moored = true;
  /** It knows every lily, and so it knows whoever has woken them: it comes to them by itself. */
  faithful = false;
  /** The one on it hums. */
  voice = false;
  /** For those who asked for reduced motion. */
  plain = false;
  /** Whether a place can be seen at the moment. */
  seen: (x: number, z: number) => boolean = () => true;
  /** Where there is still something to see. It goes there by itself, the nearest one first. */
  wanted: () => readonly Spot[] = () => [];
  /** Round things in the water that move about, such as animals that wade. */
  others: () => Iterable<{ x: number; z: number; r: number }> = () => [];
  onState: (state: Sailing, before: Sailing) => void = () => {};
  /** It touches a shore. `hard`: 0..1. */
  onShore: (hard: number) => void = () => {};
  readonly lake: Lake;
  private course: Course | null = null;
  /** Where it has been by itself a while ago. */
  private readonly been: Spot[] = [];
  private stage = -1;
  private hum = 0;
  private clock = 0;
  private look = 0;
  private aim: Spot | null = null;
  private pause = 0;
  private wait = 0;
  private stuck = 0;
  private lost = 0;
  private shore = 0;
  private dip = 0;
  private follow = 0;

  constructor(lake: Lake) { this.lake = lake; }

  /** A place on it: metres ahead of its middle and to the right. */
  at(ahead: number, side = 0): Spot {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    return { x: this.x - sin * ahead + cos * side, z: this.z - cos * ahead - sin * side };
  }

  /** Height of its floor. */
  get floor(): number { return WATER + B.size.floor + this.lift; }

  /** Where the way leads that it has taken by itself. */
  get heading(): Spot | null { return this.course?.to ?? null; }

  /** Round shapes that keep people from walking through it. */
  *bodies(): Iterable<{ x: number; z: number; r: number }> {
    if (this.state !== 'carries') for (const a of [-0.8, 0, 0.8]) yield { ...this.at(a), r: 0.8 };
  }

  private enter(state: Sailing): void {
    const before = this.state;
    if (state === before) return;
    this.state = state;
    this.course = this.aim = null;
    this.look = this.pause = this.stuck = this.lost = 0;
    this.onState(state, before);
  }

  /** Lies where it lay at first. */
  reset(moored = this.moored): void {
    this.enter('rests');
    Object.assign(this, { x: B.home.x, z: B.home.z, yaw: B.home.yawDeg * RAD, pace: 0, spin: 0, wait: 0 });
    this.been.length = 0;
    this.moored = moored;
  }

  /** Somebody steps onto it. */
  board(): boolean {
    if (this.state === 'carries') return false;
    this.moored = false;
    this.dip = 1;
    this.enter('carries');
    return true;
  }

  leave(): void {
    if (this.state !== 'carries') return;
    this.dip = 0.7;
    this.wait = B.call.rest;
    this.enter('rests');
  }

  /**
   * Somebody at the shore calls it. here: it is within their reach already. comes: it is on its way. none: there is no water beside
   * them that it could come to.
   */
  call(from: Spot): 'here' | 'comes' | 'none' {
    if (this.state === 'carries') return 'none';
    const C = B.call, to = this.lake.nearest(from.x, from.z, C.hears);
    if (!to) return 'none';
    if (Math.hypot(this.x - from.x, this.z - from.z) < B.reach || Math.hypot(this.x - to.x, this.z - to.z) < 1.2) return 'here';
    if (this.state === 'comes' && this.course && Math.hypot(this.course.to.x - to.x, this.course.to.z - to.z) < 3) return 'comes';
    const course = this.lake.course(to), far = course.far(this.x, this.z);
    // From far away it would take minutes. So it comes around the next bend, if nobody sees that.
    if (far > C.unseen && !this.seen(this.x, this.z)) {
      let best: Spot | null = null, least = Infinity;
      for (let dz = -C.from[1]; dz <= C.from[1]; dz += 2) for (let dx = -C.from[1]; dx <= C.from[1]; dx += 2) {
        const x = to.x + dx, z = to.z + dz, d = course.far(x, z);
        if (d < C.from[0] || d > C.from[1] || d >= least || this.lake.clearance(x, z) < 1.3 || this.seen(x, z)) continue;
        least = d; best = { x, z };
      }
      if (best) {
        Object.assign(this, best);
        const next = this.lake.ahead(course, this.x, this.z, 5) ?? to;
        this.yaw = towards(this, next);
        this.pace = 0.6;
        this.spin = 0;
      } else if (far === Infinity) return 'none';
    }
    this.enter('comes');
    this.course = course;
    return 'comes';
  }

  /** `who`: where the player is, or null while they are not on the land. */
  update(dt: number, helm: Helm | null, who: Spot | null): void {
    if (dt <= 0) return;
    this.clock += dt;
    this.wait -= dt;
    this.hum += ((this.voice && this.state === 'carries' ? 1 : 0) - this.hum) * (1 - Math.exp(-dt / 0.5));
    let want = 0, turn = 0;
    if (this.state === 'carries' && helm) [want, turn] = helm.still ? this.wander(dt) : this.steer(helm);
    else if (this.state === 'comes') [want, turn] = this.approach(dt);
    else if (this.state === 'rests') this.idle(dt, who);
    const S = B.speed;
    this.pace += (want - this.pace) * (1 - Math.exp(-dt / (Math.abs(want) > Math.abs(this.pace) ? S.gains : S.rests) * (this.state === 'comes' ? 2.2 : 1)));
    if (Math.abs(this.pace) < 0.002 && !want) this.pace = 0;
    this.spin += (turn - this.spin) * (1 - Math.exp(-dt / (this.state === 'comes' ? 0.35 : B.turn.eases)));
    if (Math.abs(this.spin) < 1e-4 && !turn) this.spin = 0;
    if (this.pace || this.spin) this.move(dt);
    this.dip *= Math.exp(-dt / 0.55);
    const t = (this.clock / B.bobs.seconds) * Math.PI * 2, calm = this.plain ? 0 : 1;
    this.lift = calm * (Math.sin(t) * B.bobs.up - this.dip * Math.cos((1 - this.dip) * 5) * B.bobs.step);
    this.tip = calm * (Math.sin(t * 0.71 + 1) * B.bobs.tips - clamp(want - this.pace, -1, 1) * 0.012);
  }

  /** To where they look. Whoever only looks around a little, or back, keeps their way. */
  private steer({ y, yaw, speed }: Helm): [number, number] {
    // While it lies at a shore, a look back means that they want to leave.
    const T = B.turn, S = B.speed, off = wrap(yaw - this.yaw), a = Math.abs(off), back = smooth(T.behind[0], T.behind[1], a) * smooth(0.2, 0.45, this.pace), k = Math.max(0, a - T.dead) * T.follows * (1 - back);
    const want = y >= 0 ? S.drifts + (S.quick - S.drifts) * y : S.drifts + (S.back - S.drifts) * Math.min(1, -y);
    this.course = null;
    // Someone who has turned around wants to get there first, and only then on.
    return [(want + (want > 0 ? this.hum * S.hum : 0)) * Math.sqrt(speed) * (want > 0 ? 1 - 0.8 * smooth(0.9, 1.9, a) * (1 - back) : 1), clamp(Math.sign(off) * k, -T.most, T.most)];
  }

  /** By itself: to the nearest corner where something still sleeps, or around the lake. */
  private wander(dt: number): [number, number] {
    const A = B.alone;
    if ((this.pause -= dt) > 0) return [0.1, 0];
    if (!this.course) {
      this.stuck = 0;
      const ways = this.lake.course(this), fresh = this.wanted().filter((s) => !this.been.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 2)), tour = B.tour.map(([x, z]) => ({ x, z }));
      let goal: Spot | undefined = [...fresh].filter((s) => ways.far(s.x, s.z) < Infinity).sort((a, b) => ways.far(a.x, a.z) - ways.far(b.x, b.z))[0];
      if (!goal) {
        this.been.length = 0;
        if (this.stage < 0) this.stage = tour.reduce((best, s, i) => (ways.far(s.x, s.z) < ways.far(tour[best].x, tour[best].z) ? i : best), 0);
        else this.stage = (this.stage + 1) % tour.length;
        goal = tour[this.stage];
      }
      this.course = this.lake.course(goal);
    }
    const { to } = this.course, d = Math.hypot(to.x - this.x, to.z - this.z);
    this.stuck = Math.abs(this.pace) < 0.08 ? this.stuck + dt : 0;
    if (d < A.arrives || this.stuck > 14) { this.been.push(to); if (this.been.length > 9) this.been.shift(); this.course = null; this.pause = A.rests; return [0.1, 0]; }
    const off = this.bearing(dt, this.course, A.ahead);
    return [(A.speed + this.hum * B.speed.hum) * (1 - 0.7 * smooth(0.5, 1.6, Math.abs(off))), clamp(off * 0.55, -A.turn, A.turn)];
  }

  /** How far it has to turn to follow a way. */
  private bearing(dt: number, course: Course, metres: number): number {
    if ((this.look -= dt) <= 0 || !this.aim) { this.look = B.alone.every; this.aim = this.lake.ahead(course, this.x, this.z, metres); }
    return this.aim ? wrap(towards(this, this.aim) - this.yaw) : 0;
  }

  private approach(dt: number): [number, number] {
    const C = B.call, { course } = this;
    if (!course) { this.enter('rests'); return [0, 0]; }
    const d = Math.hypot(course.to.x - this.x, course.to.z - this.z), far = Math.max(d, Math.min(200, course.far(this.x, this.z)));
    this.stuck = Math.abs(this.pace) < 0.1 ? this.stuck + dt : 0;
    if (d < C.stops || this.stuck > (d < 3 ? 1.2 : 9)) { this.enter('rests'); return [0, 0]; }
    const off = this.bearing(dt, course, far > 12 ? 4 : 2.5), hidden = far > C.from[1] && !this.seen(this.x, this.z) ? 2.4 : 1;
    return [C.speed * hidden * clamp(d / C.slows, 0.2, 1) * (1 - 0.85 * smooth(0.4, 1.5, Math.abs(off))) * (this.follow > 0 ? 0.6 : 1), clamp(off * 1.6, -C.turn, C.turn)];
  }

  /** Nobody needs it. Far from everybody it drifts back to where it belongs, and a faithful one looks for its friend. */
  private idle(dt: number, who: Spot | null): void {
    const F = B.forgets;
    this.follow -= dt;
    if (!who) return;
    const d = Math.hypot(who.x - this.x, who.z - this.z);
    if (this.faithful && this.wait <= 0 && (this.look -= dt) <= 0) {
      this.look = 1.6;
      const to = d > 9 && !this.moored ? this.lake.nearest(who.x, who.z, B.call.hears * 0.75) : null;
      if (to && Math.hypot(this.x - to.x, this.z - to.z) > 7) { this.follow = 40; if (this.call(who) === 'comes') return; }
    }
    this.lost = d > F.far && !this.seen(this.x, this.z) ? this.lost + dt : 0;
    if (this.lost > F.seconds && Math.hypot(this.x - B.home.x, this.z - B.home.z) > 1 && !this.seen(B.home.x, B.home.z)) this.reset();
  }

  /** Along its way, and around whatever is in it. */
  private move(dt: number): void {
    const { lake } = this, limit = 2.6 * dt;
    let hit = 0;
    this.yaw = wrap(this.yaw + this.spin * dt);
    this.x -= Math.sin(this.yaw) * this.pace * dt;
    this.z -= Math.cos(this.yaw) * this.pace * dt;
    const give = (ahead: number, nx: number, nz: number, deep: number) => {
      const push = Math.min(deep, limit), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), into = (nx * sin + nz * cos) * Math.sign(this.pace), side = nx * cos - nz * sin;
      this.x += nx * push;
      this.z += nz * push;
      if (ahead) this.yaw = wrap(this.yaw - (side * push * 0.6) / ahead);
      if (into > 0) { hit = Math.max(hit, into * Math.abs(this.pace)); this.pace *= 1 - into * Math.min(1, dt * 5); }
    };
    for (const [ahead, r] of B.hull) {
      const p = this.at(ahead), room = lake.clearance(p.x, p.z);
      if (room < r) { const n = lake.away(p.x, p.z); give(ahead, n.x, n.z, r - room); }
    }
    for (const o of this.others()) {
      if (Math.abs(o.x - this.x) > 5 || Math.abs(o.z - this.z) > 5) continue;
      for (const [ahead, r] of B.hull) {
        const p = this.at(ahead), dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 1e-3;
        if (d < o.r + r) give(ahead, dx / d, dz / d, o.r + r - d);
      }
    }
    // Only the first touch can be heard, not every step along the shore.
    if (hit > 0.3 && this.shore <= 0) this.onShore(clamp(hit / B.speed.quick, 0, 1));
    this.shore = hit > 0.05 ? 1.5 : this.shore - dt;
  }
}
