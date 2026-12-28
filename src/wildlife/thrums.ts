// Thrums: large, round and furry. They come for the time of deep green, hover from flower to flower and hum all the time. Whoever hums
// gets an answer, and is looked at from close by. At night and in the rain they sleep in the moss beneath their flowers.
// No browser code, so tools/test-seasons.ts can run them.
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Eased, soon, wrapAngle } from './easing.ts';
import { clamp, lerp, smooth } from './sculpt.ts';
import type { Post } from './whirlets.ts';

const T = CONFIG.wildlife.migrants.thrums, EULER = new Euler();
type Place = { x: number; y: number; z: number };
export type ThrumSound = 'hum' | 'answer' | 'purr';
export interface ThrumHome { flowers: Place[]; bed: Place }

export class Thrum {
  readonly size: number;
  readonly chance: number;
  readonly turn = new Quaternion();
  readonly look = { yaw: 0, nod: 0 };
  /** 0 the wings are folded, 1 they whirr. */
  beats = 0;
  lids = 0;
  glow = 0;
  /** How far its legs hang down: 0 drawn in for the flight, 1 it sits. */
  sits = 0;
  here = 0;
  state: 'hover' | 'go' | 'visit' | 'sleep' = 'hover';
  onSound: (what: ThrumSound, step: number, seconds: number) => void = () => {};
  readonly home: ThrumHome;
  private readonly at: Eased;
  private readonly aim = new Vector3();
  private readonly from = new Vector3();
  private readonly rnd: () => number;
  private flower = 0;
  private left = 0;
  private clock: number;
  private yaw: number;
  private pitch = 0;
  private bank = 0;
  private pleased = 0;
  private purrs = 0;
  private due = Infinity;
  private bored = 0;

  constructor(home: ThrumHome, index: number, rnd: () => number) {
    this.home = home; this.rnd = rnd; this.chance = (index * 0.61803 + 0.1) % 1; this.size = T.size * lerp(0.86, 1.12, rnd()); this.yaw = rnd() * 6.28; this.clock = rnd() * 30;
    this.flower = Math.floor(rnd() * home.flowers.length);
    const f = home.flowers[this.flower];
    this.aim.set(f.x, f.y, f.z);
    this.at = new Eased(this.aim);
    this.left = 2 + rnd() * 5;
  }

  get x(): number { return this.at.value.x; }
  get y(): number { return this.at.value.y; }
  get z(): number { return this.at.value.z; }

  /** Somebody hums: it answers when its turn comes. */
  hear(delay: number): void { this.due = this.clock + delay; this.bored = 0; }

  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.set('go', 0); return false; }
    if (this.purrs <= 0) this.onSound('purr', 0, 3.4);
    this.purrs = 3.6; this.pleased = 1;
    return true;
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void { ball(this.x, this.y, this.z, 0.5 * this.size); }

  private set(state: Thrum['state'], seconds: number): void {
    this.state = state; this.left = seconds; this.from.copy(this.aim);
    if (state === 'go') {
      const { flowers } = this.home, near = flowers.map((f, i) => ({ i, d: Math.hypot(f.x - this.x, f.z - this.z) })).filter((f) => f.i !== this.flower).sort((a, b) => a.d - b.d).slice(0, 5);
      if (near.length) this.flower = near[Math.floor(this.rnd() * near.length)].i;
    }
  }

  /** Moves the point that it follows toward `to`, in a low arc. True once it is there. */
  private towards(to: Place, dt: number, arc: number): boolean {
    const { aim } = this, dx = to.x - aim.x, dz = to.z - aim.z, flat = Math.hypot(dx, dz), whole = Math.max(0.01, Math.hypot(to.x - this.from.x, to.z - this.from.z)), step = Math.min(flat, T.speed * dt), k = clamp(1 - flat / whole);
    if (flat > 1e-4) { aim.x += (dx / flat) * step; aim.z += (dz / flat) * step; }
    const y = lerp(this.from.y, to.y, smooth(0, 1, k)) + Math.sin(k * Math.PI) * arc * Math.min(1, whole / 5);
    aim.y += (y - aim.y) * soon(dt, 0.25);
    return flat < 0.03 && Math.abs(aim.y - to.y) < 0.05;
  }

  update(dt: number, visitor: Visitor, tired: boolean, share: number, floor: (x: number, z: number) => number, posts: readonly Post[]): void {
    this.clock += dt; this.left -= dt; this.purrs -= dt; this.bored -= dt;
    this.here = clamp(this.here + (share > 0.5 ? dt : -dt) / T.comes);
    const dx = visitor.x - this.x, dz = visitor.z - this.z, away = visitor.level === 'land' ? Math.hypot(dx, dz) : Infinity, f = this.home.flowers[this.flower], { aim } = this;
    if (this.clock >= this.due) {
      this.due = Infinity; this.pleased = 1;
      this.onSound('answer', 0, 2.8);
      if (this.state !== 'sleep' && away < T.curious * 2) this.set('visit', lerp(6, 10, this.rnd()));
    }
    if (tired && this.state !== 'sleep' && this.state !== 'visit') this.set('sleep', 0);
    let looks: number | null = null;
    switch (this.state) {
      case 'hover': {
        // It goes around the blossom, and looks into it from every side.
        const a = this.clock * 0.55 * (this.chance > 0.5 ? 1 : -1), r = 0.24;
        this.towards({ x: f.x + Math.cos(a) * r, y: f.y + 0.05 * Math.sin(this.clock * 1.7), z: f.z + Math.sin(a) * r }, dt, 0);
        looks = Math.atan2(this.x - f.x, this.z - f.z);
        if (away < T.curious && visitor.calm > 0.45 && visitor.alarm < 0.2 && this.bored <= 0) this.set('visit', lerp(5, 9, this.rnd()));
        else if (this.left < 0) { this.set('go', 0); this.onSound('hum', Math.floor(this.rnd() * 3), 2.4); }
        break;
      }
      case 'go': if (this.towards(f, dt, 1)) this.set('hover', lerp(T.stays[0], T.stays[1], this.rnd())); break;
      case 'visit': {
        // An arm's length in front of their face, never closer.
        const side = (this.chance - 0.5) * 1.1, yaw = visitor.yaw + side, x = visitor.x - Math.sin(yaw) * T.before, z = visitor.z - Math.cos(yaw) * T.before;
        this.towards({ x, y: Math.max(floor(x, z) + 0.5, visitor.y + visitor.eye - 0.12 + 0.07 * Math.sin(this.clock * 1.3)), z }, dt, 0.3);
        looks = Math.atan2(-dx, -dz);
        if (this.left < 0 || away > T.curious * 2.4 || visitor.alarm > 0.4 || visitor.level !== 'land') { this.bored = lerp(14, 30, this.rnd()); this.set('go', 0); }
        break;
      }
      case 'sleep': {
        const there = this.towards(this.home.bed, dt, 0.7);
        this.sits += ((there ? 1 : 0) - this.sits) * soon(dt, 0.5);
        if (!tired) { this.set('go', 0); this.onSound('hum', 1, 2.4); }
      }
    }
    if (this.state !== 'sleep') this.sits += (0 - this.sits) * soon(dt, 0.4);
    // Around trunks, and never into the ground.
    const away2 = { x: aim.x - this.from.x, z: aim.z - this.from.z }, gone = Math.hypot(away2.x, away2.z) || 1, flies = this.state === 'go' || this.state === 'visit' || (this.state === 'sleep' && this.sits < 0.1);
    let low = this.state === 'sleep' && Math.hypot(aim.x - this.home.bed.x, aim.z - this.home.bed.z) < 0.8 ? -Infinity : floor(aim.x, aim.z) + 0.45;
    // It rises before it gets to a step in the ground.
    if (flies && low > -1e3) for (const d of [0.7, 1.4]) low = Math.max(low, floor(aim.x + (away2.x / gone) * d, aim.z + (away2.z / gone) * d) + 0.45 - d * 0.1);
    for (const p of posts) {
      const px = aim.x - p.x, pz = aim.z - p.z, d = Math.hypot(px, pz), r = p.r + 0.85;
      if (d > r || d < 1e-3) continue;
      // Over a stone, but around a trunk.
      if (p.top !== undefined && p.top < aim.y + 1.2) { low = Math.max(low, p.top + 0.45); continue; }
      const push = (r - d) * soon(dt, 0.12);
      aim.x += (px / d) * push - (pz / d) * push * 0.9; aim.z += (pz / d) * push + (px / d) * push * 0.9;
    }
    if (aim.y < low) aim.y += (low - aim.y) * soon(dt, 0.12);
    // Nobody wants wings in their face.
    if (visitor.level === 'land') { const ex = aim.x - visitor.x, ez = aim.z - visitor.z, d = Math.hypot(ex, ez), r = T.before * 0.92; if (d < r && d > 1e-3 && Math.abs(aim.y - visitor.y - visitor.eye) < 1.2) { const push = (r - d) * soon(dt, 0.1); aim.x += (ex / d) * push - (ez / d) * push * 0.8; aim.z += (ez / d) * push + (ex / d) * push * 0.8; } }
    const was = { x: this.x, z: this.z }, goal = this.here < 1 ? new Vector3(aim.x, aim.y + (1 - smooth(0, 1, this.here)) * 12, aim.z) : aim;
    this.at.follow(goal, this.sits > 0.5 ? 0.5 : 0.42, dt);
    const vx = dt > 0 ? (this.x - was.x) / dt : 0, vz = dt > 0 ? (this.z - was.z) / dt : 0, flat = Math.hypot(vx, vz), yaw = looks ?? (flat > 0.25 ? Math.atan2(-vx, -vz) : this.yaw), turn = wrapAngle(yaw - this.yaw);
    this.yaw += turn * soon(dt, 0.45);
    // Its nose dips as it sets out, and its body swings below its wings.
    this.pitch += ((-flat * 0.13 + 0.05 * Math.sin(this.clock * 2.1)) * (1 - this.sits) - this.pitch) * soon(dt, 0.3);
    this.bank += ((clamp(turn, -1, 1) * 0.3 + 0.05 * Math.sin(this.clock * 1.6 + 2)) * (1 - this.sits) - this.bank) * soon(dt, 0.3);
    this.turn.setFromEuler(EULER.set(this.pitch, this.yaw, this.bank, 'YXZ'));
    this.beats += ((this.sits > 0.55 ? 0 : 1) - this.beats) * soon(dt, 0.35);
    const sees = this.state === 'visit' && looks !== null, eye = visitor.y + visitor.eye - this.y;
    this.look.yaw += ((sees ? clamp(wrapAngle(looks! - this.yaw), -0.5, 0.5) : 0.2 * Math.sin(this.clock * 0.9)) - this.look.yaw) * soon(dt, 0.25);
    this.look.nod += ((sees ? clamp(Math.atan2(eye, Math.max(0.5, away)), -0.4, 0.4) : this.state === 'hover' ? -0.3 : 0) - this.look.nod) * soon(dt, 0.3);
    this.lids += ((this.sits > 0.6 || this.purrs > 0.4 ? 1 : this.clock % (2.6 + this.chance * 3) < 0.14 ? 1 : 0) - this.lids) * soon(dt, this.sits > 0.6 ? 0.8 : 0.06);
    this.pleased = Math.max(0, this.pleased - dt / 4.5);
    this.glow += (this.pleased - this.glow) * soon(dt, 0.6);
  }
}

export class Thrums {
  readonly all: Thrum[];
  onSound: (who: Thrum, what: ThrumSound, step: number, seconds: number) => void = () => {};
  private readonly floor: (x: number, z: number) => number;
  private readonly posts: Map<Thrum, Post[]>;

  /** `flowers`: places above blossoms, and the ground below them. */
  constructor(flowers: readonly (Place & { foot: number })[], floor: (x: number, z: number) => number, posts: readonly Post[]) {
    const rnd = random(CONFIG.world.seed + 223), far = (a: { x: number; z: number; y?: number }, b: readonly [number, number]) => Math.hypot(a.x - b[0], a.z - b[1]), beds: Place[] = [];
    this.floor = floor;
    this.all = T.homes.flatMap((home) => {
      const level = floor(...home), near = flowers.filter((f) => far(f, home) < T.roams && Math.abs(f.foot - level) < 1.8 && posts.every((o) => Math.hypot(o.x - f.x, o.z - f.z) > o.r + 1.1)).sort((a, b) => far(a, home) - far(b, home)).slice(0, 14), mine: Place[] = [];
      // A bed is a level place in the moss beside one of their flowers.
      for (const f of near) for (let a = 0; a < 6.2 && mine.length < T.each; a += 0.5) {
        const x = f.x + Math.cos(a) * 0.85, z = f.z + Math.sin(a) * 0.85, y = floor(x, z), rough = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(floor(x + Math.cos(k * 1.571) * 0.3, z + Math.sin(k * 1.571) * 0.3) - y)));
        if (rough > 0.12 || y > f.foot + 0.3 || beds.some((b) => Math.hypot(b.x - x, b.z - z) < 1.6) || flowers.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6)) continue;
        const bed = { x, y: y + 0.27 * T.size, z };
        mine.push(bed); beds.push(bed);
        break;
      }
      return near.length < 3 ? [] : mine.map((bed) => ({ flowers: near, bed }));
    }).map((home, i) => new Thrum(home, i, rnd));
    this.posts = new Map(this.all.map((t) => [t, posts.filter((p) => far({ x: p.x, y: 0, z: p.z }, [t.home.bed.x, t.home.bed.z]) < T.roams * 2)]));
    for (const t of this.all) t.onSound = (what, step, seconds) => this.onSound(t, what, step, seconds);
  }

  hear(visitor: Visitor): void {
    if (visitor.level !== 'land') return;
    this.all.filter((t) => t.here > 0.9).map((t) => ({ t, d: Math.hypot(t.x - visitor.x, t.z - visitor.z) })).filter(({ d }) => d < T.hears).sort((a, b) => a.d - b.d).forEach(({ t }, i) => t.hear(0.9 + i * 0.55));
  }

  update(dt: number, visitor: Visitor, night: number, rain: number, share: number): void {
    for (const t of this.all) if (share > 0.5 || t.here > 0) t.update(dt, visitor, night > 0.6 || rain > 0.45, share, this.floor, this.posts.get(t)!);
  }
}
