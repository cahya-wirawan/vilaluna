// Seedkeepers: slender animals that live in the moss and are only seen in the time of seeds. They stand up out of the ground, sway with
// the wind and catch what flies by. Whoever runs sees nothing of them. They give one of their seeds to those they trust.
// No browser code, so tools/test-seasons.ts can run them.
import { Quaternion, Vector3 } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { random } from '../world/noise.ts';
import type { Visitor } from './calm.ts';
import { Glide, soon, wrapAngle } from './easing.ts';
import { clamp, lerp } from './sculpt.ts';

const K = CONFIG.wildlife.migrants.keepers, Y = new Vector3(0, 1, 0);
type Place = { x: number; y: number; z: number };
export type KeeperSound = 'peep' | 'duck' | 'catch' | 'note' | 'purr';

export class Seedkeeper {
  readonly x: number; readonly y: number; readonly z: number;
  readonly size: number;
  readonly chance: number;
  readonly colony: number;
  readonly turn = new Quaternion();
  /** 0 below the moss, 1 standing up, a little more when it stretches. */
  rise = 0;
  /** How far it leans to its right and forward. */
  readonly lean = { x: 0, z: 0 };
  readonly look = { yaw: 0, nod: 0 };
  /** 0 the crest lies on its back, 1 it is spread. */
  crest = 0;
  lids = 0;
  glow = 0;
  /** 0 there is no hole in the moss, 1 there is one. */
  here = 0;
  onSound: (what: KeeperSound, step: number) => void = () => {};
  /** It has something for whoever touches it. */
  onGive: () => void = () => {};
  private readonly yaw: number;
  private readonly up = new Glide(0);
  private readonly rnd: () => number;
  private clock: number;
  private hides = 0;
  private catches = 0;
  private aim = 0;
  private next: number;
  private due = Infinity;
  private step = 0;
  private sings = 0;
  private pleased = 0;
  private wantYaw = 0;
  private lookNext = 0;

  constructor(at: Place, yaw: number, colony: number, index: number, rnd: () => number) {
    this.x = at.x; this.y = at.y; this.z = at.z; this.yaw = yaw; this.colony = colony; this.rnd = rnd;
    this.chance = (index * 0.61803 + 0.3) % 1; this.size = K.size * lerp(0.74, 1.12, rnd()); this.clock = rnd() * 30; this.next = 3 + rnd() * 12;
    this.turn.setFromAxisAngle(Y, yaw);
  }

  /** Down it goes. The boldest of them are the first to look out again. */
  duck(seconds: number): void {
    if (this.hides <= 0 && this.rise > 0.4) this.onSound('duck', 0);
    this.hides = Math.max(this.hides, seconds * lerp(0.7, 1.7, this.chance));
  }

  /** Its turn in a wave that goes through the colony. */
  sing(delay: number, step: number): void { this.due = this.clock + delay; this.step = step; }

  touched(visitor: Visitor): boolean {
    if (visitor.calm < CONFIG.touch.calm || visitor.alarm > 0.3) { this.duck(K.hides); return false; }
    this.pleased = 1;
    this.onSound('purr', 0);
    this.onGive();
    return true;
  }

  balls(ball: (x: number, y: number, z: number, r: number) => void): void {
    if (this.rise < 0.4) return;
    const s = this.size, h = this.rise;
    ball(this.x + this.head.x, this.y + s * 0.95 * h, this.z + this.head.z, 0.24 * s);
    ball(this.x, this.y + s * 0.5 * h, this.z, 0.16 * s);
  }

  /** Where its head is, seen from where it stands. */
  get head(): { x: number; z: number } {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = this.lean.x * this.size, z = -this.lean.z * this.size;
    return { x: x * c + z * s, z: z * c - x * s };
  }

  update(dt: number, visitor: Visitor, night: number, share: number, wind: { x: number; z: number; gust: number }): void {
    this.clock += dt; this.hides -= dt; this.catches -= dt; this.sings -= dt; this.next -= dt;
    const dx = visitor.x - this.x, dz = visitor.z - this.z, near = visitor.level === 'land' ? Math.hypot(dx, dz) : Infinity, here = share > 0.5;
    this.here = clamp(this.here + (here || this.rise > 0 ? dt : -dt) / 5);
    if ((visitor.alarm > 0.3 && near < K.fears) || (visitor.speed > K.fast && near < K.fears * 0.5) || (visitor.speed > 0.4 && near < 1)) this.duck(K.hides);
    if (this.clock >= this.due) { this.due = Infinity; this.sings = 1.5; this.pleased = Math.max(this.pleased, 0.8); this.hides = 0; this.onSound('note', this.step); }
    const sleeps = night > 0.6 && this.sings <= 0 && this.pleased < 0.3, up = here && this.here > 0.9 && this.hides <= 0;
    // Something flies by: it stretches, snaps, and is very pleased with itself.
    if (this.next < 0) { this.next = lerp(K.catches[0], K.catches[1], this.rnd()); if (up && !sleeps && this.rise > 0.8) { this.catches = 1.1; this.aim = Math.atan2(wind.x, wind.z) + (this.rnd() - 0.5) * 1.2; } }
    const was = this.catches + dt;
    if (was > 0.45 && this.catches <= 0.45) this.onSound('catch', 0);
    const snap = this.catches > 0 ? Math.sin(clamp((1.1 - this.catches) / 1.1) * Math.PI) : 0;
    const goal = !up ? -0.12 : sleeps ? 0.5 : 0.92 + 0.16 * snap + (near < 6 ? 0.08 * visitor.calm : 0) + (this.sings > 0 ? 0.1 : 0) + 0.03 * Math.sin(this.clock * 0.8 + this.chance * 9);
    this.rise = this.up.follow(goal, !up ? 0.22 : sleeps ? 2.5 : this.rise < 0.5 ? 1.5 : 0.4, dt);
    // It bends with the wind like a reed, and toward whatever it wants to have.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), sway = K.sway * (0.4 + wind.gust), a = this.clock * 1.1 + this.x * 0.5, wx = wind.x * sway * (0.7 + 0.5 * Math.sin(a)) + 0.05 * Math.sin(this.clock * 0.63 + this.chance * 20) + Math.sin(this.aim) * snap * 0.3 + (this.sings > 0 ? 0.13 * Math.sin(this.clock * 4) : 0), wz = wind.z * sway * (0.7 + 0.5 * Math.sin(a)) + 0.05 * Math.cos(this.clock * 0.71 + this.chance * 14) + Math.cos(this.aim) * snap * 0.3;
    this.lean.x += (wx * c - wz * s - this.lean.x) * soon(dt, 0.3);
    this.lean.z += (-(wx * s + wz * c) - this.lean.z) * soon(dt, 0.3);
    const sees = near < K.sees && !sleeps && this.catches <= 0, eye = visitor.y + visitor.eye - this.y - this.size;
    if (sees && visitor.calm > 0.15) this.wantYaw = clamp(wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -1.5, 1.5);
    else if (this.catches > 0) this.wantYaw = clamp(wrapAngle(this.aim + Math.PI - this.yaw), -1.5, 1.5);
    else if (this.clock > this.lookNext) { this.lookNext = this.clock + 1 + this.rnd() * 3.5; this.wantYaw = (this.rnd() - 0.5) * 2.4; }
    this.look.yaw += (this.wantYaw - this.look.yaw) * soon(dt, this.catches > 0 ? 0.08 : 0.16);
    this.look.nod += ((sleeps ? -0.7 : sees ? clamp(Math.atan2(eye, Math.max(0.6, near)), -0.3, 0.6) : snap * 0.5) - this.look.nod) * soon(dt, sleeps ? 1.2 : 0.2);
    this.crest += ((this.sings > 0 ? 1 : clamp(0.16 + snap * 0.7 + this.pleased * 0.9 + (sees ? 0.2 : 0)) * (sleeps ? 0.3 : 1)) - this.crest) * soon(dt, 0.22);
    this.lids += ((sleeps || this.pleased > 0.75 ? 1 : this.clock % (2.4 + this.chance * 3) < 0.14 ? 1 : 0) - this.lids) * soon(dt, sleeps ? 0.8 : 0.06);
    this.pleased = Math.max(0, this.pleased - dt / 5);
    this.glow += (Math.max(this.pleased, this.sings > 0 ? 1 : 0) - this.glow) * soon(dt, 0.5);
  }
}

export class Seedkeepers {
  readonly all: Seedkeeper[];
  onSound: (who: Seedkeeper, what: KeeperSound, step: number) => void = () => {};
  /** One of them holds out a seed. False if the hand is full. */
  onGive: (who: Seedkeeper) => boolean = () => false;
  private readonly given: number[] = [];
  private clock = 0;

  constructor(floor: (x: number, z: number) => number, room: (x: number, z: number) => number) {
    const rnd = random(CONFIG.world.seed + 227);
    this.all = [];
    K.colonies.forEach(([cx, cz], colony) => {
      const mine: Seedkeeper[] = [];
      for (let i = 0; mine.length < K.each && i < 600; i++) {
        const a = rnd() * 6.283, r = Math.sqrt(rnd()) * K.wide, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (mine.every((k) => Math.hypot(k.x - x, k.z - z) > K.apart) && room(x, z) > 0.5) mine.push(new Seedkeeper({ x, y: floor(x, z), z }, rnd() * 6.283, colony, this.all.length + mine.length, rnd));
      }
      this.all.push(...mine);
      this.given.push(-1e3);
    });
    for (const k of this.all) {
      k.onSound = (what, step) => this.onSound(k, what, step);
      k.onGive = () => { if (this.clock - this.given[k.colony] > K.gives && this.onGive(k)) this.given[k.colony] = this.clock; };
    }
  }

  hear(visitor: Visitor): void {
    if (visitor.level !== 'land') return;
    const near = this.all.filter((k) => Math.hypot(k.x - visitor.x, k.z - visitor.z) < K.hears);
    // The wave begins at whoever hums.
    near.sort((a, b) => Math.hypot(a.x - visitor.x, a.z - visitor.z) - Math.hypot(b.x - visitor.x, b.z - visitor.z)).forEach((k, i) => k.sing(0.5 + i * 0.28, i));
  }

  update(dt: number, visitor: Visitor, night: number, share: number, wind: { x: number; z: number; gust: number }): void {
    this.clock += dt;
    for (const k of this.all) if (share > 0.5 || k.here > 0) k.update(dt, visitor, night, share, wind);
  }
}
